import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Queue, Worker, type Job, type JobsOptions } from 'bullmq';
import { RedisService } from '../../../infrastructure/redis/redis.service';
import { WorkerRoleService } from '../../../common/queue/worker-role.service';
import { SystemIssueService } from '../../system-issues/services/system-issue.service';
import { VoidedWaybillCancelService } from '../services/voided-waybill-cancel.service';

export const VOIDED_WAYBILL_CANCEL_QUEUE = 'voided-waybill-cancel';
export const JOB_VOIDED_WAYBILL_CANCEL = 'cancel-voided-waybills';

/**
 * Every ten minutes: a cancelled order's waybill is closed with the courier
 * within about twenty minutes of the cancel (ten of grace, then the next
 * run). With nothing waiting the run is one indexed query and no courier
 * call (VoidedWaybillCancelService).
 */
export const VOIDED_WAYBILL_CANCEL_CRON = '*/10 * * * *';

const DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 60_000 },
  removeOnComplete: { age: 24 * 60 * 60, count: 50 },
  removeOnFail: { age: 7 * 24 * 60 * 60, count: 200 },
};

/** Cancels a cancelled order's waybill with the courier. See `VoidedWaybillCancelService`. */
@Injectable()
export class VoidedWaybillCancelWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(VoidedWaybillCancelWorker.name);
  private queue!: Queue;
  private worker!: Worker;

  constructor(
    private readonly redis: RedisService,
    private readonly cancels: VoidedWaybillCancelService,
    private readonly workerRole: WorkerRoleService,
    private readonly issues: SystemIssueService,
  ) {}

  async onModuleInit(): Promise<void> {
    // SCALE-1 — only the queue-owning instance starts workers. (The cancel
    // itself is claimed per shipment, so two would not double-cancel.)
    if (!this.workerRole.shouldStart(VoidedWaybillCancelWorker.name)) return;

    this.queue = new Queue(VOIDED_WAYBILL_CANCEL_QUEUE, {
      connection: this.redis.createConnection(),
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    });
    await this.queue.add(
      JOB_VOIDED_WAYBILL_CANCEL,
      {},
      {
        repeat: { pattern: VOIDED_WAYBILL_CANCEL_CRON },
        // Stable jobId ⇒ re-registering on every boot is idempotent.
        jobId: 'voided-waybill-cancel',
        attempts: 1,
        removeOnComplete: true,
        removeOnFail: { age: 7 * 24 * 60 * 60 },
      },
    );

    this.worker = new Worker(
      VOIDED_WAYBILL_CANCEL_QUEUE,
      async (job: Job): Promise<void> => {
        if (job.name === JOB_VOIDED_WAYBILL_CANCEL) {
          await this.cancels.sweep();
          return;
        }
        this.logger.warn({ name: job.name }, 'Unknown voided-waybill job; ignoring');
      },
      { connection: this.redis.createConnection(), concurrency: 1 },
    );
    this.worker.on('failed', (job, err) => {
      void this.issues.reportJobFailure(VoidedWaybillCancelWorker.name, job, err);
    });
    this.worker.on('error', (err) => {
      // A sweep that stopped breaks no screen: the live-waybill issue
      // still names every waybill, so a person can cancel them by hand.
      void this.issues.reportWorkerError(VoidedWaybillCancelWorker.name, err);
      this.logger.error({ err: err.message }, 'voided-waybill cancel worker error');
    });
    this.logger.log(`Voided-waybill cancel ready; cron=${VOIDED_WAYBILL_CANCEL_CRON}`);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) await this.worker.close();
    if (this.queue) await this.queue.close();
  }
}

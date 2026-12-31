import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Queue, Worker, type Job, type JobsOptions } from 'bullmq';
import { RedisService } from '../../../infrastructure/redis/redis.service';
import { WorkerRoleService } from '../../../common/queue/worker-role.service';
import { SystemIssueService } from '../../system-issues/services/system-issue.service';
import { AwbWalletRedriveService } from '../services/awb-wallet-redrive.service';

export const AWB_WALLET_REDRIVE_QUEUE = 'awb-wallet-redrive';
export const JOB_AWB_WALLET_REDRIVE = 'redrive-awb-after-top-up';

/**
 * Every minute (ten until 2026-12-31): a failed label is asked for again
 * at once, and a top-up shows as labels within minutes, not the next day.
 * With nothing waiting the run is one indexed query and no courier call
 * (AwbWalletRedriveService).
 */
export const AWB_WALLET_REDRIVE_CRON = '* * * * *';

const DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 60_000 },
  removeOnComplete: { age: 24 * 60 * 60, count: 50 },
  removeOnFail: { age: 7 * 24 * 60 * 60, count: 200 },
};

/** Books the parcels that waited on an empty courier wallet. See `AwbWalletRedriveService`. */
@Injectable()
export class AwbWalletRedriveWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AwbWalletRedriveWorker.name);
  private queue!: Queue;
  private worker!: Worker;

  constructor(
    private readonly redis: RedisService,
    private readonly redrive: AwbWalletRedriveService,
    private readonly workerRole: WorkerRoleService,
    private readonly issues: SystemIssueService,
  ) {}

  async onModuleInit(): Promise<void> {
    // SCALE-1 — only the queue-owning instance starts workers. Two
    // instances re-driving would both ask for the same waybill.
    if (!this.workerRole.shouldStart(AwbWalletRedriveWorker.name)) return;

    this.queue = new Queue(AWB_WALLET_REDRIVE_QUEUE, {
      connection: this.redis.createConnection(),
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    });
    // A repeat is stored under its pattern, so changing the pattern leaves
    // the old one running beside the new. Clear first, then register one.
    for (const r of await this.queue.getRepeatableJobs()) {
      await this.queue.removeRepeatableByKey(r.key);
    }
    await this.queue.add(
      JOB_AWB_WALLET_REDRIVE,
      {},
      {
        repeat: { pattern: AWB_WALLET_REDRIVE_CRON },
        // Stable jobId ⇒ re-registering on every boot is idempotent.
        jobId: 'awb-wallet-redrive',
        attempts: 1,
        removeOnComplete: true,
        removeOnFail: { age: 7 * 24 * 60 * 60 },
      },
    );

    this.worker = new Worker(
      AWB_WALLET_REDRIVE_QUEUE,
      async (job: Job): Promise<void> => {
        if (job.name === JOB_AWB_WALLET_REDRIVE) {
          await this.redrive.sweep();
          return;
        }
        this.logger.warn({ name: job.name }, 'Unknown wallet re-drive job; ignoring');
      },
      { connection: this.redis.createConnection(), concurrency: 1 },
    );
    this.worker.on('failed', (job, err) => {
      void this.issues.reportJobFailure(AwbWalletRedriveWorker.name, job, err);
    });
    this.worker.on('error', (err) => {
      // A re-drive that stopped running breaks no screen: labels just
      // arrive a day late again, which is the failure it exists to end.
      void this.issues.reportWorkerError(AwbWalletRedriveWorker.name, err);
      this.logger.error({ err: err.message }, 'wallet re-drive worker error');
    });
    this.logger.log(`AWB wallet re-drive ready; cron=${AWB_WALLET_REDRIVE_CRON}`);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) await this.worker.close();
    if (this.queue) await this.queue.close();
  }
}

import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Queue, Worker, type Job, type JobsOptions } from 'bullmq';
import { RedisService } from '../../../infrastructure/redis/redis.service';
import { WorkerRoleService } from '../../../common/queue/worker-role.service';
import { SystemIssueService } from '../../system-issues/services/system-issue.service';
import { CourierWalletLiveService } from '../services/courier-wallet-live.service';

export const COURIER_WALLET_LIVE_QUEUE = 'courier-wallet-live';
export const JOB_COURIER_WALLET_LIVE = 'read-courier-wallets';

/**
 * Every twenty minutes (owner, 2026-12-18). One balance call per account
 * that has a balance API; nothing for one that does not.
 */
export const COURIER_WALLET_LIVE_CRON = '*/20 * * * *';

const DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 60_000 },
  removeOnComplete: { age: 24 * 60 * 60, count: 50 },
  removeOnFail: { age: 7 * 24 * 60 * 60, count: 200 },
};

/** Reads every courier wallet that has a balance API. See `CourierWalletLiveService`. */
@Injectable()
export class CourierWalletLiveWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CourierWalletLiveWorker.name);
  private queue!: Queue;
  private worker!: Worker;

  constructor(
    private readonly redis: RedisService,
    private readonly live: CourierWalletLiveService,
    private readonly workerRole: WorkerRoleService,
    private readonly issues: SystemIssueService,
  ) {}

  async onModuleInit(): Promise<void> {
    // SCALE-1 — only the queue-owning instance starts workers. Two
    // instances would read every wallet twice.
    if (!this.workerRole.shouldStart(CourierWalletLiveWorker.name)) return;

    this.queue = new Queue(COURIER_WALLET_LIVE_QUEUE, {
      connection: this.redis.createConnection(),
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    });
    await this.queue.add(
      JOB_COURIER_WALLET_LIVE,
      {},
      {
        repeat: { pattern: COURIER_WALLET_LIVE_CRON },
        // Stable jobId ⇒ re-registering on every boot is idempotent.
        jobId: 'courier-wallet-live',
        attempts: 1,
        removeOnComplete: true,
        removeOnFail: { age: 7 * 24 * 60 * 60 },
      },
    );

    this.worker = new Worker(
      COURIER_WALLET_LIVE_QUEUE,
      async (job: Job): Promise<void> => {
        if (job.name === JOB_COURIER_WALLET_LIVE) {
          await this.live.poll();
          return;
        }
        this.logger.warn({ name: job.name }, 'Unknown courier wallet job; ignoring');
      },
      { connection: this.redis.createConnection(), concurrency: 1 },
    );
    this.worker.on('failed', (job, err) => {
      void this.issues.reportJobFailure(CourierWalletLiveWorker.name, job, err);
    });
    this.worker.on('error', (err) => {
      // A read that stopped running breaks no screen: the page quietly
      // falls back to the nightly figure, which is the blind spot this
      // exists to close.
      void this.issues.reportWorkerError(CourierWalletLiveWorker.name, err);
      this.logger.error({ err: err.message }, 'courier wallet live worker error');
    });
    this.logger.log(`Courier wallet live read ready; cron=${COURIER_WALLET_LIVE_CRON}`);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) await this.worker.close();
    if (this.queue) await this.queue.close();
  }
}

import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Queue, Worker, type Job } from 'bullmq';
import { RedisService } from '../../../infrastructure/redis/redis.service';
import { WorkerRoleService } from '../../../common/queue/worker-role.service';
import { SystemIssueService } from '../../system-issues/services/system-issue.service';
import { IssueAutoCloseService } from '../services/issue-auto-close.service';

export const ISSUE_AUTO_CLOSE_QUEUE = 'issue-auto-close';
export const JOB_ISSUE_AUTO_CLOSE = 'close-solved-issues';
/** Every ten minutes, off the marks the couriers' own polls use. */
export const ISSUE_AUTO_CLOSE_CRON = '4-59/10 * * * *';

/** Takes solved issues off the boards. See `IssueAutoCloseService`. */
@Injectable()
export class IssueAutoCloseWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IssueAutoCloseWorker.name);
  private queue!: Queue;
  private worker!: Worker;

  constructor(
    private readonly redis: RedisService,
    private readonly autoClose: IssueAutoCloseService,
    private readonly workerRole: WorkerRoleService,
    private readonly issues: SystemIssueService,
  ) {}

  async onModuleInit(): Promise<void> {
    // SCALE-1 — only the queue-owning instance starts workers.
    if (!this.workerRole.shouldStart(IssueAutoCloseWorker.name)) return;

    this.queue = new Queue(ISSUE_AUTO_CLOSE_QUEUE, { connection: this.redis.createConnection() });
    // A repeat is stored under its pattern: clear first, so a changed
    // pattern never leaves the old one running beside the new.
    for (const r of await this.queue.getRepeatableJobs()) {
      await this.queue.removeRepeatableByKey(r.key);
    }
    await this.queue.add(
      JOB_ISSUE_AUTO_CLOSE,
      {},
      {
        repeat: { pattern: ISSUE_AUTO_CLOSE_CRON },
        jobId: 'issue-auto-close',
        attempts: 1,
        removeOnComplete: true,
        removeOnFail: { age: 7 * 24 * 60 * 60 },
      },
    );

    this.worker = new Worker(
      ISSUE_AUTO_CLOSE_QUEUE,
      async (job: Job): Promise<void> => {
        if (job.name === JOB_ISSUE_AUTO_CLOSE) await this.autoClose.sweep();
      },
      { connection: this.redis.createConnection(), concurrency: 1 },
    );
    this.worker.on('failed', (job, err) => {
      void this.issues.reportJobFailure(IssueAutoCloseWorker.name, job, err);
    });
    this.worker.on('error', (err) => {
      void this.issues.reportWorkerError(IssueAutoCloseWorker.name, err);
      this.logger.error({ err: err.message }, 'issue auto-close worker error');
    });
    this.logger.log(`Issue auto-close ready; cron=${ISSUE_AUTO_CLOSE_CRON}`);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) await this.worker.close();
    if (this.queue) await this.queue.close();
  }
}

import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Worker, type Job } from 'bullmq';
import { RedisService } from '../../../infrastructure/redis/redis.service';
import { WorkerRoleService } from '../../../common/queue/worker-role.service';
import { SystemIssueService } from '../../system-issues/services/system-issue.service';
import { CourierPickupService } from '../services/courier-pickup.service';
import { JOB_PARCEL_PICKUP_CHECK, PARCEL_PICKUP_CHECK_QUEUE } from './parcel-pickup-check.queue';

@Injectable()
export class ParcelPickupCheckWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ParcelPickupCheckWorker.name);
  private worker!: Worker;

  constructor(
    private readonly redis: RedisService,
    private readonly pickups: CourierPickupService,
    private readonly workerRole: WorkerRoleService,
    private readonly issues: SystemIssueService,
  ) {}

  onModuleInit(): void {
    // Only the queue-owning instance runs workers (SCALE-1): a second one
    // would read every parcel twice and could book a pickup twice.
    if (!this.workerRole.shouldStart(ParcelPickupCheckWorker.name)) return;
    this.worker = new Worker(
      PARCEL_PICKUP_CHECK_QUEUE,
      async (job: Job): Promise<void> => {
        if (job.name !== JOB_PARCEL_PICKUP_CHECK) {
          this.logger.warn({ name: job.name }, 'Unknown parcel-pickup-check job; ignoring');
          return;
        }
        const r = await this.pickups.checkWaitingParcels();
        this.logger.log(r, 'Parcel pickup check done');
        // The rider is booked at label time: say which boxes are not ready.
        await this.pickups.checkUnpackedParcels();
        // The wallet rides on the same schedule: an empty prepaid wallet
        // is the other way a parcel ends up with nobody coming for it.
        const wallets = await this.pickups.checkWallets();
        this.logger.log(
          { wallets: wallets.length, low: wallets.filter((w) => w.low).length },
          'Courier wallet check done',
        );
      },
      { connection: this.redis.createConnection(), concurrency: 1 },
    );
    this.worker.on('failed', (job, err) => {
      void this.issues.reportJobFailure(ParcelPickupCheckWorker.name, job, err);
      this.logger.warn({ jobId: job?.id, err: err?.message }, 'parcel-pickup-check job failed');
    });
    this.worker.on('error', (err) => {
      void this.issues.reportWorkerError(ParcelPickupCheckWorker.name, err);
      this.logger.error({ err: err.message }, 'parcel-pickup-check worker error');
    });
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) await this.worker.close();
  }
}

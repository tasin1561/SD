import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import { RedisService } from '../../../infrastructure/redis/redis.service';

export const PARCEL_PICKUP_CHECK_QUEUE = 'parcel-pickup-check';
export const JOB_PARCEL_PICKUP_CHECK = 'check-waiting-parcels';
/**
 * 10:20 and 16:20 IST: the morning run catches overnight cancellations
 * and stale "out for pickup" before the day's van; the afternoon run
 * catches a van that did not come.
 */
export const PARCEL_PICKUP_CHECK_CRON = '20 10,16 * * *';
export const PARCEL_PICKUP_CHECK_TZ = 'Asia/Kolkata';

/**
 * Schedules `CourierPickupService.checkWaitingParcels`. One attempt per
 * run: the next run re-reads everything, and a retry loop against a
 * courier's API is how an account gets rate-limited.
 */
@Injectable()
export class ParcelPickupCheckQueue implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ParcelPickupCheckQueue.name);
  private queue!: Queue;

  constructor(private readonly redis: RedisService) {}

  async onModuleInit(): Promise<void> {
    this.queue = new Queue(PARCEL_PICKUP_CHECK_QUEUE, {
      connection: this.redis.createConnection(),
      defaultJobOptions: {
        removeOnComplete: { age: 14 * 24 * 60 * 60, count: 60 },
        removeOnFail: { age: 30 * 24 * 60 * 60, count: 60 },
      },
    });
    await this.queue.add(
      JOB_PARCEL_PICKUP_CHECK,
      {},
      {
        repeat: { pattern: PARCEL_PICKUP_CHECK_CRON, tz: PARCEL_PICKUP_CHECK_TZ },
        jobId: 'parcel-pickup-check-cron',
        attempts: 1,
      },
    );
    this.logger.log(
      `parcel-pickup-check queue ready (cron=${PARCEL_PICKUP_CHECK_CRON} ${PARCEL_PICKUP_CHECK_TZ})`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    if (this.queue) await this.queue.close();
  }

  /** Queued, not finished. */
  async requestRun(): Promise<{ readonly queued: boolean; readonly jobId: string | null }> {
    const job = await this.queue.add(JOB_PARCEL_PICKUP_CHECK, {}, { attempts: 1 });
    return { queued: true, jobId: job.id ?? null };
  }
}

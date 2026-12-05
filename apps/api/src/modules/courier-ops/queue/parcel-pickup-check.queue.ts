import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import { RedisService } from '../../../infrastructure/redis/redis.service';

export const PARCEL_PICKUP_CHECK_QUEUE = 'parcel-pickup-check';
export const JOB_PARCEL_PICKUP_CHECK = 'check-waiting-parcels';
/**
 * EVERY HOUR, 08:20–20:20 IST (owner, 2026-12-05: "increase the checks
 * so that we are not too late"). Twice a day left up to six hours
 * between a cancellation and anybody knowing.
 */
export const PARCEL_PICKUP_CHECK_CRON = '20 8-20 * * *';
/**
 * THE LAST CHANCE BEFORE SHIPROCKET'S CUTOFF, 12:40 IST. A pickup
 * scheduled by 1 PM is usually collected the same afternoon (2–7 PM);
 * one asked for after 1 PM may wait until tomorrow. So one run sits just
 * before the cutoff, to re-ask for every parcel still waiting while the
 * same-day van can still take it.
 */
export const PARCEL_PICKUP_LAST_CHANCE_CRON = '40 12 * * *';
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
    // A changed pattern would otherwise ADD a schedule beside the old one
    // (BullMQ keys a repeatable on its pattern), so clear and re-add.
    for (const r of await this.queue.getRepeatableJobs()) {
      await this.queue.removeRepeatableByKey(r.key);
    }
    for (const [pattern, jobId] of [
      [PARCEL_PICKUP_CHECK_CRON, 'parcel-pickup-check-hourly'],
      [PARCEL_PICKUP_LAST_CHANCE_CRON, 'parcel-pickup-check-last-chance'],
    ] as const) {
      await this.queue.add(
        JOB_PARCEL_PICKUP_CHECK,
        {},
        { repeat: { pattern, tz: PARCEL_PICKUP_CHECK_TZ }, jobId, attempts: 1 },
      );
    }
    this.logger.log(
      `parcel-pickup-check queue ready (cron=${PARCEL_PICKUP_CHECK_CRON} and ${PARCEL_PICKUP_LAST_CHANCE_CRON} ${PARCEL_PICKUP_CHECK_TZ})`,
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

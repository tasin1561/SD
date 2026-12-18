import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../../infrastructure/redis/redis.service';
import { CourierOpsDispatchService } from '../../courier-ops/services/courier-ops-dispatch.service';

/**
 * Every courier wallet's balance, read every 20 minutes where the courier
 * answers for it (owner, 2026-12-18).
 *
 * The page used to show the last NIGHTLY snapshot: Shiprocket's at 03:50,
 * Delhivery's at 02:40. A wallet that ran dry at noon read as healthy
 * until the next morning, and parcels waited on it unseen. Where the
 * courier has a balance API (`readWalletBalance` answers — Shiprocket),
 * this reads it every 20 minutes. A courier with none (Delhivery shows
 * its balance only on its panel) keeps its nightly read, and the page
 * says which is which rather than calling both "live".
 *
 * KEPT IN REDIS, NOT `courier_wallet_balances`. That table is the
 * nightly syncs' record: the Shiprocket cost sync explains each balance
 * movement against the parcel charges since ITS previous snapshot, and a
 * 20-minute row between two of its runs would make every night's
 * movement "unexplained". A live figure only matters while it is fresh,
 * so it expires after two hours: a poll that stops leaves the page
 * falling back to the nightly figure, with its own time, never a stale
 * number presented as current.
 */
export const LIVE_KEY_PREFIX = 'courier-wallet:live:';
export const LIVE_TTL_SECONDS = 2 * 60 * 60;

export interface LiveWalletReading {
  readonly balanceInr: string;
  readonly capturedAt: string;
}

@Injectable()
export class CourierWalletLiveService {
  private readonly logger = new Logger(CourierWalletLiveService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly opsDispatch: CourierOpsDispatchService,
  ) {}

  /** One read of every active account that has a balance API. */
  async poll(now: Date = new Date()): Promise<{ read: number; failed: number }> {
    const accounts = await this.prisma.client.courierAccount.findMany({
      where: { deletedAt: null, isActive: true },
      select: { id: true, courier: { select: { code: true } } },
    });
    let read = 0;
    let failed = 0;
    for (const a of accounts) {
      let balance: number | null;
      try {
        balance = await this.opsDispatch.readWalletBalance(a.courier.code, a.id);
      } catch (err) {
        failed++;
        this.logger.warn(
          { courierAccountId: a.id, err: err instanceof Error ? err.message : String(err) },
          'live wallet read failed',
        );
        continue;
      }
      // No balance API for this courier: its nightly read stands.
      if (balance === null || !Number.isFinite(balance)) continue;
      const reading: LiveWalletReading = {
        balanceInr: balance.toFixed(2),
        capturedAt: now.toISOString(),
      };
      await this.redis.client.set(
        `${LIVE_KEY_PREFIX}${a.id}`,
        JSON.stringify(reading),
        'EX',
        LIVE_TTL_SECONDS,
      );
      read++;
    }
    return { read, failed };
  }

  /** The live readings that exist, by account. A missing or unreadable one is absent. */
  async readings(accountIds: readonly string[]): Promise<ReadonlyMap<string, LiveWalletReading>> {
    const out = new Map<string, LiveWalletReading>();
    if (accountIds.length === 0) return out;
    let raw: (string | null)[];
    try {
      raw = await this.redis.client.mget(...accountIds.map((id) => `${LIVE_KEY_PREFIX}${id}`));
    } catch {
      return out;
    }
    accountIds.forEach((id, i) => {
      const v = raw[i];
      if (v === null || v === undefined) return;
      try {
        const r = JSON.parse(v) as Partial<LiveWalletReading>;
        if (typeof r.balanceInr === 'string' && typeof r.capturedAt === 'string') {
          out.set(id, { balanceInr: r.balanceInr, capturedAt: r.capturedAt });
        }
      } catch {
        // A value that is not ours: ignored, the nightly figure stands.
      }
    });
    return out;
  }
}

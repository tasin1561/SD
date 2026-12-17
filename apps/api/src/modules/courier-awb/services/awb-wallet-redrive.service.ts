import { Injectable, Logger } from '@nestjs/common';
import { OrderStatus, ShipmentStatus } from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { CourierOpsDispatchService } from '../../courier-ops/services/courier-ops-dispatch.service';
import { AwbGenerationJobService } from './awb-generation-job.service';

/**
 * A topped-up courier wallet books the parcels that waited on it
 * (owner, 2026-12-17).
 *
 * A prepaid courier with an empty wallet refuses every booking. That
 * refusal is TRANSIENT (couriers.md, SHIPROCKET WALLET): the order stays
 * CONFIRMED with a shipment and no waybill, and nothing asks again until
 * the stalled-order sweep's hours have passed. So after a top-up the
 * warehouse still had no labels until the next day.
 *
 * Every ten minutes this looks for live shipments with no waybill on a
 * courier that HAS a wallet (`readWalletBalance` answers only for those;
 * every other courier is left to the stall sweep), reads that account's
 * balance once, and when it can pay for a booking asks for each waybill
 * again through the same job the confirmation used. No waiting parcel:
 * one indexed query and no courier call. A wallet still too low: one
 * balance read and nothing booked.
 *
 * Bounded on purpose. Only parcels at least ten minutes old (the
 * confirmation-time job has had its turn) and at most a week old (older
 * is the stall sweep's and a person's), at most MAX_PER_ACCOUNT a run, and
 * a run stops booking on an account the moment a booking fails, so a
 * courier that is down or a wallet that ran dry mid-run costs one call,
 * not forty. A refusal is handled inside the job exactly as at
 * confirmation (fail over, or a person places it); this never retries a
 * parcel the job has retired.
 */
export const REDRIVE_MIN_AGE_MS = 10 * 60_000;
export const REDRIVE_MAX_AGE_MS = 7 * 24 * 3_600_000;
/** Enough for a booking at the highest rate seen; below it nothing is tried. */
export const REDRIVE_MIN_BALANCE_INR = 150;
export const REDRIVE_MAX_PER_ACCOUNT = 40;

const AWB_EXPECTED_STATUSES: readonly OrderStatus[] = [
  OrderStatus.CONFIRMED,
  OrderStatus.PENDING_PICK,
  OrderStatus.PICKED,
  OrderStatus.PACKED,
  OrderStatus.PENDING_DISPATCH,
];

export interface WalletRedriveResult {
  readonly waiting: number;
  readonly accountsTooLow: number;
  readonly tried: number;
  readonly booked: number;
}

@Injectable()
export class AwbWalletRedriveService {
  private readonly logger = new Logger(AwbWalletRedriveService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly opsDispatch: CourierOpsDispatchService,
    private readonly awbJob: AwbGenerationJobService,
  ) {}

  async sweep(now: Date = new Date()): Promise<WalletRedriveResult> {
    const links = await this.prisma.client.orderShipment.findMany({
      where: {
        order: { status: { in: [...AWB_EXPECTED_STATUSES] }, deletedAt: null },
        shipment: {
          status: ShipmentStatus.CREATED,
          awbNumber: null,
          supersededAt: null,
          deletedAt: null,
          courierCode: { in: [...this.opsDispatch.pickupCourierCodes()] },
          courierAccountId: { not: null },
          createdAt: {
            lt: new Date(now.getTime() - REDRIVE_MIN_AGE_MS),
            gte: new Date(now.getTime() - REDRIVE_MAX_AGE_MS),
          },
        },
      },
      select: {
        orderId: true,
        shipment: { select: { courierCode: true, courierAccountId: true, createdAt: true } },
      },
      orderBy: { shipment: { createdAt: 'asc' } },
      take: 500,
    });
    if (links.length === 0) return { waiting: 0, accountsTooLow: 0, tried: 0, booked: 0 };

    // One balance read per account, oldest parcels first within it.
    const byAccount = new Map<
      string,
      { courierCode: string; accountId: string; orders: string[] }
    >();
    for (const l of links) {
      const code = l.shipment?.courierCode;
      const account = l.shipment?.courierAccountId;
      if (code === undefined || code === null || account === undefined || account === null)
        continue;
      const key = `${code}:${account}`;
      const group = byAccount.get(key) ?? { courierCode: code, accountId: account, orders: [] };
      if (!group.orders.includes(l.orderId)) group.orders.push(l.orderId);
      byAccount.set(key, group);
    }

    let accountsTooLow = 0;
    let tried = 0;
    let booked = 0;
    for (const g of byAccount.values()) {
      const balance = await this.opsDispatch
        .readWalletBalance(g.courierCode, g.accountId)
        .catch(() => null);
      // No wallet (a courier billed by invoice) or an unreadable one:
      // not this sweep's parcel.
      if (balance === null) continue;
      if (balance < REDRIVE_MIN_BALANCE_INR) {
        accountsTooLow++;
        continue;
      }
      for (const orderId of g.orders.slice(0, REDRIVE_MAX_PER_ACCOUNT)) {
        tried++;
        const r = await this.awbJob.processOrder(orderId).catch((err: unknown) => {
          this.logger.warn(
            { orderId, err: err instanceof Error ? err.message : String(err) },
            'wallet re-drive: AWB job threw',
          );
          return null;
        });
        if (r !== null && (r.result === 'GENERATED' || r.result === 'ALREADY_HAS_AWB')) {
          booked++;
          continue;
        }
        // Refused-and-routed (SUPERSEDED) or paused for a person's
        // choice is the job doing its work; carry on with the next.
        if (r !== null && r.result !== 'ERROR') continue;
        // A failure: the courier is down or the wallet ran dry mid-run.
        // Stop on this account; the next run asks again.
        break;
      }
    }
    const result = { waiting: links.length, accountsTooLow, tried, booked };
    if (tried > 0) this.logger.log(result, 'wallet re-drive');
    return result;
  }
}

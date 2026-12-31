import { Injectable } from '@nestjs/common';
import type { NdrRequestStatus } from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  NDR_FINAL_STATUSES,
  ndrAlertConditions,
  type NdrAlertCondition,
} from '../../courier-shared/util/ndr-conditions';

/** One parcel that is running out on Delhivery's NDR panel. */
export interface NdrWatchRow {
  readonly shipmentId: string;
  readonly shipmentNumber: string;
  readonly awbNumber: string | null;
  readonly orderId: string | null;
  readonly orderNumber: string | null;
  readonly recipientName: string | null;
  /** To ring from the row. The order page shows it to the same readers. */
  readonly recipientPhone: string | null;
  /** The newest re-attempt asked of the courier for this parcel, if any. */
  readonly retryAskedAt: Date | null;
  readonly retryStatus: NdrRequestStatus | null;
  readonly conditions: readonly NdrAlertCondition[];
  readonly attemptsFailed: number | null;
  readonly attemptsMax: number | null;
  readonly deadlineDays: number | null;
  /** Delhivery's "NDR Remark is (not) verified" chip; null = unread. */
  readonly remarkVerified: boolean | null;
  readonly reasonText: string | null;
  /** When the portal worker last read the panel for this parcel. */
  readonly readAt: Date;
}

/** Snapshots older than this are not a current picture of the panel. */
const FRESH_DAYS = 14;

/**
 * The parcels running out on Delhivery's NDR panel — last attempt left, or
 * the NDR deadline within a day — for the Failed deliveries screen
 * (2026-12-01, owner: "delivery NDR should be shown on Failed deliveries").
 *
 * READ ONLY. The portal worker stores the panel facts
 * (`courier_ndr_panel_snapshots`); this reads each parcel's newest one and
 * applies the SAME rule the worker used for its old board alert
 * (`ndrAlertConditions`), so the screen and the worker can never disagree.
 * It decides nothing and moves no status (CUR-11: the courier's own scans
 * stay the only authority on where a parcel is).
 *
 * Lives here, not in `courier-portal`: that module is unreachable from the
 * API by design (`portal-worker-isolation.spec.ts`), and a controller
 * there would answer 404.
 */
@Injectable()
export class NdrWatchService {
  constructor(private readonly prisma: PrismaService) {}

  async list(now: Date = new Date()): Promise<NdrWatchRow[]> {
    const since = new Date(now.getTime() - FRESH_DAYS * 86_400_000);
    // Newest snapshot per parcel: DISTINCT ON via Prisma's `distinct`, with
    // the order by readAt DESC choosing which row each parcel keeps.
    const snaps = await this.prisma.client.courierNdrPanelSnapshot.findMany({
      where: { readAt: { gte: since } },
      orderBy: [{ shipmentId: 'asc' }, { readAt: 'desc' }, { id: 'desc' }],
      distinct: ['shipmentId'],
      select: {
        shipmentId: true,
        open: true,
        attemptsFailed: true,
        attemptsMax: true,
        deadlineDays: true,
        remarkVerified: true,
        reasonText: true,
        readAt: true,
      },
    });
    // A closed NDR (open=false) is not running out of anything.
    const running = snaps
      .filter((s) => s.open !== false)
      .map((s) => ({ s, conditions: ndrAlertConditions(s) }))
      .filter((x) => x.conditions.length > 0);
    if (running.length === 0) return [];

    const ships = await this.prisma.client.shipment.findMany({
      where: {
        id: { in: running.map((x) => x.s.shipmentId) },
        status: { notIn: [...NDR_FINAL_STATUSES] },
        supersededAt: null,
        deletedAt: null,
      },
      select: {
        id: true,
        shipmentNumber: true,
        awbNumber: true,
        orderShipments: {
          select: {
            order: {
              select: {
                id: true,
                orderNumber: true,
                recipientName: true,
                recipientPhoneE164: true,
              },
            },
          },
          orderBy: { shipmentSequence: 'asc' },
          take: 1,
        },
      },
    });
    const byId = new Map(ships.map((s) => [s.id, s]));
    const askedOf = await this.lastRetry(
      ships.map((s) => s.id),
      since,
    );

    const out: NdrWatchRow[] = [];
    for (const { s, conditions } of running) {
      const ship = byId.get(s.shipmentId);
      if (ship === undefined) continue; // finished, superseded or gone
      const order = ship.orderShipments[0]?.order ?? null;
      out.push({
        shipmentId: ship.id,
        shipmentNumber: ship.shipmentNumber,
        awbNumber: ship.awbNumber,
        orderId: order?.id ?? null,
        orderNumber: order?.orderNumber ?? null,
        recipientName: order?.recipientName ?? null,
        recipientPhone: order?.recipientPhoneE164 ?? null,
        retryAskedAt: askedOf.get(ship.id)?.submittedAt ?? null,
        retryStatus: askedOf.get(ship.id)?.status ?? null,
        conditions,
        attemptsFailed: s.attemptsFailed,
        attemptsMax: s.attemptsMax,
        deadlineDays: s.deadlineDays,
        remarkVerified: s.remarkVerified,
        reasonText: s.reasonText,
        readAt: s.readAt,
      });
    }
    // Most urgent first: the fewest days left, then the most attempts spent.
    return out.sort(
      (a, b) =>
        (a.deadlineDays ?? 99) - (b.deadlineDays ?? 99) ||
        (b.attemptsFailed ?? 0) - (a.attemptsFailed ?? 0),
    );
  }

  /**
   * The newest re-attempt per parcel, whoever asked. The nightly runner
   * keeps a request row; a person's press is on the audit trail only, so
   * both are read, and a press the courier did not accept does not count.
   */
  private async lastRetry(
    shipmentIds: string[],
    since: Date,
  ): Promise<Map<string, { submittedAt: Date; status: NdrRequestStatus | null }>> {
    const [auto, byHand] = await Promise.all([
      this.prisma.client.ndrActionRequest.findMany({
        where: { shipmentId: { in: shipmentIds }, action: 'RE-ATTEMPT' },
        orderBy: { submittedAt: 'asc' },
        select: { shipmentId: true, submittedAt: true, status: true },
      }),
      this.prisma.client.auditLog.findMany({
        where: {
          action: 'courier.shipment.ndr_action',
          entityType: 'shipment',
          entityId: { in: shipmentIds },
          createdAt: { gte: since },
        },
        orderBy: { createdAt: 'asc' },
        select: { entityId: true, createdAt: true, metadata: true },
      }),
    ]);
    const out = new Map<string, { submittedAt: Date; status: NdrRequestStatus | null }>();
    for (const a of auto) out.set(a.shipmentId, { submittedAt: a.submittedAt, status: a.status });
    for (const h of byHand) {
      const m = h.metadata as { success?: unknown; ndrAction?: unknown } | null;
      if (h.entityId === null || m?.success !== true || m.ndrAction !== 'RE-ATTEMPT') continue;
      const known = out.get(h.entityId);
      if (known === undefined || known.submittedAt < h.createdAt)
        out.set(h.entityId, { submittedAt: h.createdAt, status: null });
    }
    return out;
  }
}

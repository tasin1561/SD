import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { ActorType, OrderStatus, Prisma, ShipmentStatus, SystemIssueKind } from '@skydrop/db';
import { SystemIssueService } from '../../system-issues/services/system-issue.service';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { OrderWriteService } from '../../order/services/order-write.service';
import {
  TrackingStatusMappingService,
  type ScanMappingDecision,
} from '../../tracking-events/services/tracking-status-mapping.service';
import { BEFORE_HANDOVER, CATCH_UP_FROM, catchUpSteps, courierIsAhead } from '../catch-up-steps';
import { CourierCatchUpService } from './courier-catch-up.service';

/**
 * Scans that say where a parcel IS. RTO_DELIVERED reads as "on its way
 * back" — the warehouse's own receive takes it from there (TRK-6).
 */
const MOVING_SCANS: readonly ShipmentStatus[] = [
  ShipmentStatus.IN_TRANSIT,
  ShipmentStatus.OUT_FOR_DELIVERY,
  ShipmentStatus.DELIVERY_ATTEMPTED,
  ShipmentStatus.DELIVERED,
  ShipmentStatus.RTO_INITIATED,
  ShipmentStatus.RTO_IN_TRANSIT,
  ShipmentStatus.RTO_DELIVERED,
  ShipmentStatus.LOST,
];

/** Orders whose parcel a courier scanned, but which the catch-up does not move. */
const NOT_YET_PICKED: readonly OrderStatus[] = [
  OrderStatus.CONFIRMED,
  OrderStatus.AWAITING_COURIER,
  OrderStatus.PENDING_PICK,
  OrderStatus.PACK_FAILED,
];

/** How many orders one run call handles — kept under the proxy's 100 s. */
export const RUN_CHUNK_MAX = 25;

/** How many behind orders one poll cycle levels. */
export const LEVEL_PER_CYCLE = 50;
const BEHIND_KEY_PREFIX = 'courier-ahead:';

type Where = 'in_transit' | 'delivered' | 'returning' | 'lost';

export interface CatchUpCandidate {
  readonly orderId: string;
  readonly orderNumber: string;
  readonly shipmentId: string;
  readonly courierCode: string;
  readonly current: OrderStatus;
  readonly scanStatus: ShipmentStatus;
  readonly scanAt: Date;
  readonly target: OrderStatus;
  readonly steps: readonly OrderStatus[];
}

export interface CatchUpPreview {
  readonly total: number;
  readonly byCourier: Record<string, number>;
  readonly byFrom: Record<string, number>;
  readonly byWhere: Record<Where, number>;
  /** Orders whose stock comes off the shelf (they pass PICKED → PACKED). */
  readonly toPack: number;
  /** Units leaving the shelf with them. */
  readonly unitsOffShelf: number;
  /** Orders that will reach DELIVERED, and the charges then billed. */
  readonly toDeliver: number;
  readonly chargesToBillInr: string;
  readonly codOnDeliveredInr: string;
  /** Scanned by the courier but never picked here — left for a person. */
  readonly notPickedYet: number;
  readonly notPickedYetSample: readonly string[];
  readonly enabled: boolean;
  readonly sample: ReadonlyArray<{
    orderNumber: string;
    courier: string;
    from: string;
    to: string;
    scanAt: string;
  }>;
}

export interface CatchUpRunResult {
  readonly processed: number;
  readonly moved: number;
  readonly stopped: ReadonlyArray<{ orderNumber: string; at: string; wanted: string }>;
  readonly remaining: number;
}

/**
 * The one-off for orders already behind, and the totals shown first.
 *
 * The live paths (webhook, poll) catch an order up as each NEW scan
 * arrives. Parcels whose scans were recorded before that existed — every
 * Shiprocket parcel at Picked whose delivery is already in — will never
 * get another scan, so this replays each one's LATEST recorded movement.
 */
@Injectable()
export class CourierCatchUpBackfillService {
  private readonly logger = new Logger(CourierCatchUpBackfillService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mapping: TrackingStatusMappingService,
    private readonly catchUp: CourierCatchUpService,
    private readonly orderWrite: OrderWriteService,
    private readonly issues: SystemIssueService,
  ) {}

  async preview(): Promise<CatchUpPreview> {
    const candidates = await this.candidates();
    const byCourier: Record<string, number> = {};
    const byFrom: Record<string, number> = {};
    const byWhere: Record<Where, number> = { in_transit: 0, delivered: 0, returning: 0, lost: 0 };
    const packIds: string[] = [];
    const deliverIds: string[] = [];
    for (const c of candidates) {
      byCourier[c.courierCode] = (byCourier[c.courierCode] ?? 0) + 1;
      byFrom[c.current] = (byFrom[c.current] ?? 0) + 1;
      byWhere[whereOf(c.target)] += 1;
      if (c.steps.includes(OrderStatus.PACKED)) packIds.push(c.orderId);
      if (c.target === OrderStatus.DELIVERED) deliverIds.push(c.orderId);
    }

    const [units, charges, cod] = await Promise.all([
      packIds.length === 0
        ? Promise.resolve(0)
        : this.prisma.client.orderItem
            .aggregate({ where: { orderId: { in: packIds } }, _sum: { quantity: true } })
            .then((r) => r._sum.quantity ?? 0),
      deliverIds.length === 0
        ? Promise.resolve(new Prisma.Decimal(0))
        : this.prisma.client.orderCharge
            .aggregate({
              where: { orderId: { in: deliverIds }, deletedAt: null },
              _sum: { totalAmountInr: true },
            })
            .then((r) => r._sum.totalAmountInr ?? new Prisma.Decimal(0)),
      deliverIds.length === 0
        ? Promise.resolve(new Prisma.Decimal(0))
        : this.prisma.client.order
            .aggregate({ where: { id: { in: deliverIds } }, _sum: { codAmountInr: true } })
            .then((r) => r._sum.codAmountInr ?? new Prisma.Decimal(0)),
    ]);

    const notPicked = await this.latestMovingScans(NOT_YET_PICKED);

    return {
      total: candidates.length,
      byCourier,
      byFrom,
      byWhere,
      toPack: packIds.length,
      unitsOffShelf: units,
      toDeliver: deliverIds.length,
      chargesToBillInr: charges.toFixed(2),
      codOnDeliveredInr: cod.toFixed(2),
      notPickedYet: notPicked.length,
      notPickedYetSample: notPicked.slice(0, 20).map((r) => r.order_number),
      enabled: await this.catchUp.isEnabled(),
      sample: candidates.slice(0, 30).map((c) => ({
        orderNumber: c.orderNumber,
        courier: c.courierCode,
        from: c.current,
        to: c.target,
        scanAt: c.scanAt.toISOString(),
      })),
    };
  }

  /**
   * Move the next `limit` orders, oldest scan first, and turn the live
   * catch-up on so new scans keep orders level from here.
   */
  async run(staffId: string, limit: number): Promise<CatchUpRunResult> {
    if (!(await this.catchUp.isEnabled())) await this.catchUp.enable(staffId);
    const all = await this.candidates();
    const batch = all.slice(0, Math.max(1, Math.min(limit, RUN_CHUNK_MAX)));
    let moved = 0;
    const stopped: Array<{ orderNumber: string; at: string; wanted: string }> = [];
    for (const c of batch) {
      const at = await this.applyLatest(c);
      if (at === c.target) moved += 1;
      else stopped.push({ orderNumber: c.orderNumber, at, wanted: c.target });
    }
    return {
      processed: batch.length,
      moved,
      stopped,
      remaining: Math.max(0, all.length - batch.length),
    };
  }

  /**
   * After every poll cycle: is any order still behind its courier?
   *
   * A scan is applied once, when it arrives; the watermark then says
   * "seen", so a single failed step left an order wrong for good. This
   * asks from the other side — the latest scan against the order as it
   * stands — so whatever went wrong is put right within one cycle, by the
   * same steps and the same matrix edges as a live scan. One that still
   * will not move is named on the Needs a person board. Never throws.
   */
  async levelBehind(limit: number = LEVEL_PER_CYCLE): Promise<{ moved: number; stuck: number }> {
    let moved = 0;
    const stuck = new Set<string>();
    try {
      if (!(await this.catchUp.isEnabled())) return { moved, stuck: 0 };
      const behind = await this.candidates();
      for (const c of behind.slice(0, limit)) {
        const at = await this.applyLatest(c);
        if (at === c.target) {
          moved += 1;
          continue;
        }
        const key = `${BEHIND_KEY_PREFIX}${c.orderId}`;
        stuck.add(key);
        await this.issues.raise({
          kind: SystemIssueKind.TRACKING_STALLED,
          severity: 'HIGH',
          source: 'CourierCatchUpBackfillService',
          dedupeKey: key,
          title: `${c.orderNumber}: the courier says ${words(c.target)}, Skydrop says ${words(at)}`,
          detail:
            `${c.courierCode} scanned this parcel as ${words(c.target)} on ${c.scanAt.toISOString()}, ` +
            `and the order would not move there. It is tried again every tracking cycle; if this ` +
            `stays open, move the order on from its page.`,
        });
      }
      if (behind.length <= limit) {
        for (const key of await this.issues.openDedupeKeys(BEHIND_KEY_PREFIX)) {
          if (!stuck.has(key)) {
            await this.issues.resolveByKey(key, 'The order and the courier agree again.');
          }
        }
      }
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Levelling behind orders failed; the next cycle tries again',
      );
    }
    return { moved, stuck: stuck.size };
  }

  /** Catch up, then land the scan's own transition — as a live scan would. */
  private async applyLatest(c: CatchUpCandidate): Promise<OrderStatus> {
    const decision = this.mapping.mapScan(c.scanStatus);
    const via = `one-off catch-up of the ${c.courierCode} scan`;
    const at = await this.catchUp.bringForward(
      {
        orderId: c.orderId,
        shipmentId: c.shipmentId,
        current: c.current,
        decision,
        scanAt: c.scanAt,
        via,
      },
      { force: true },
    );
    if (!isMove(decision) || at === decision.targetOrderStatus) return at;
    if (!decision.allowedFromOrderStatuses.includes(at)) return at;
    try {
      await this.orderWrite.transitionStatus({
        orderId: c.orderId,
        to: decision.targetOrderStatus,
        expectedFrom: at,
        actor: { type: ActorType.SYSTEM },
        reason: `Courier scan ${c.scanStatus} via ${c.courierCode} (${via})`,
      });
    } catch (err) {
      if (!(err instanceof ConflictException)) {
        this.logger.warn(
          { orderId: c.orderId, err: err instanceof Error ? err.message : String(err) },
          'One-off catch-up: the final transition failed',
        );
      }
      const real = await this.prisma.client.order.findUnique({
        where: { id: c.orderId },
        select: { status: true },
      });
      return real?.status ?? at;
    }
    try {
      await this.prisma.client.shipment.update({
        where: { id: c.shipmentId },
        data: { status: c.scanStatus },
      });
    } catch {
      // The order and the scan are the record; the next scan re-syncs it.
    }
    return decision.targetOrderStatus;
  }

  /** Every order behind its courier, with the steps that would level it. */
  async candidates(): Promise<CatchUpCandidate[]> {
    const rows = await this.latestMovingScans(CATCH_UP_FROM);
    const out: CatchUpCandidate[] = [];
    for (const r of rows) {
      const current = r.order_status.toUpperCase() as OrderStatus;
      const scanStatus = r.scan_status.toUpperCase() as ShipmentStatus;
      // A parcel back at our door is still "on its way back" for the
      // order; the warehouse receive does the rest (TRK-6).
      const decision = this.mapping.mapScan(
        scanStatus === ShipmentStatus.RTO_DELIVERED ? ShipmentStatus.RTO_IN_TRANSIT : scanStatus,
      );
      if (!isMove(decision)) continue;
      const target = decision.targetOrderStatus;
      if (current === target) continue;
      const steps = catchUpSteps(current, target, decision.allowedFromOrderStatuses);
      if (steps === null) continue;
      // Already allowed from here: the live path tried this scan ONCE and
      // the order did not follow (2026-12-31: six delivered parcels stuck
      // at Out for delivery). Behind only if the courier is further along,
      // and never where a person has placed the order by hand (ORD-2).
      if (
        steps.length === 0 &&
        BEFORE_HANDOVER[current] === undefined &&
        (r.has_admin_override || !courierIsAhead(current, target))
      ) {
        continue;
      }
      // A return that reaches us can be scanned "delivered" — to us.
      if (target === OrderStatus.DELIVERED && r.came_back) continue;
      out.push({
        orderId: r.order_id,
        orderNumber: r.order_number,
        shipmentId: r.shipment_id,
        courierCode: r.courier_code,
        current,
        scanStatus:
          scanStatus === ShipmentStatus.RTO_DELIVERED ? ShipmentStatus.RTO_IN_TRANSIT : scanStatus,
        scanAt: r.event_at,
        target,
        steps,
      });
    }
    return out;
  }

  /** Each order's latest customer-visible movement scan on its live parcel. */
  private async latestMovingScans(statuses: readonly OrderStatus[]): Promise<
    Array<{
      order_id: string;
      order_number: string;
      order_status: string;
      has_admin_override: boolean;
      came_back: boolean;
      shipment_id: string;
      courier_code: string;
      scan_status: string;
      event_at: Date;
    }>
  > {
    const orderStatuses = statuses.map((s) => s.toLowerCase());
    const scanStatuses = MOVING_SCANS.map((s) => s.toLowerCase());
    // `is_visible_to_customer` excludes the processors' REJECT and
    // UNMAPPABLE rows, which carry the shipment's status, not a scan's.
    // The 1-day bound excludes the day/month-swapped Shiprocket rows of
    // 12 Sep 2026 (see AddressFeedbackService).
    return this.prisma.client.$queryRaw`
      SELECT * FROM (
        SELECT DISTINCT ON (o.id)
               o.id            AS order_id,
               o.order_number  AS order_number,
               o.status::text  AS order_status,
               o.has_admin_override AS has_admin_override,
               back.came_back  AS came_back,
               s.id            AS shipment_id,
               s.courier_code  AS courier_code,
               te.status::text AS scan_status,
               te.event_at     AS event_at
          FROM orders o
          JOIN order_shipments os ON os.order_id = o.id
          JOIN shipments s        ON s.id = os.shipment_id
          JOIN tracking_events te ON te.shipment_id = s.id
         CROSS JOIN LATERAL (
                 SELECT EXISTS (
                   SELECT 1 FROM tracking_events r
                    WHERE r.shipment_id = s.id
                      AND r.is_visible_to_customer = true
                      AND r.status::text IN ('rto_initiated', 'rto_in_transit', 'rto_delivered')
                 ) AS came_back
               ) back
         WHERE o.deleted_at IS NULL
           AND o.status::text IN (${Prisma.join(orderStatuses)})
           AND s.deleted_at IS NULL
           AND s.superseded_at IS NULL
           AND s.awb_number IS NOT NULL
           AND te.is_visible_to_customer = true
           AND te.status::text IN (${Prisma.join(scanStatuses)})
           AND te.event_at <= te.created_at + interval '1 day'
         -- DELIVERED ends the journey: a late push still saying "out for
         -- delivery" may carry a newer time and must not hide it.
         ORDER BY o.id,
                  (te.status::text = 'delivered' AND NOT back.came_back) DESC,
                  te.event_at DESC
      ) latest
      ORDER BY latest.event_at ASC`;
  }
}

function words(status: OrderStatus): string {
  return status.toLowerCase().replaceAll('_', ' ');
}

function isMove(
  d: ScanMappingDecision,
): d is Extract<ScanMappingDecision, { kind: 'TRANSITION' | 'DELIVERY_ATTEMPT' }> {
  return d.kind === 'TRANSITION' || d.kind === 'DELIVERY_ATTEMPT';
}

function whereOf(target: OrderStatus): Where {
  if (target === OrderStatus.DELIVERED) return 'delivered';
  if (target === OrderStatus.RTO_INITIATED || target === OrderStatus.RTO_IN_TRANSIT) {
    return 'returning';
  }
  if (target === OrderStatus.LOST_IN_TRANSIT) return 'lost';
  return 'in_transit';
}

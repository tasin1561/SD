import { Injectable, Logger } from '@nestjs/common';
import { OrderStatus, Prisma, ShipmentStatus } from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { CourierOpsDispatchService } from '../../courier-ops/services/courier-ops-dispatch.service';
import {
  COURIER_CANCELLED_KEY,
  ScanBlockService,
} from '../../system-issues/services/scan-block.service';

/** Orders whose parcel is still ours to stop — or only just left on our books. */
const WATCHED: readonly OrderStatus[] = [
  OrderStatus.CONFIRMED,
  OrderStatus.AWAITING_COURIER,
  OrderStatus.PENDING_PICK,
  OrderStatus.PICKED,
  OrderStatus.PACKED,
  OrderStatus.PENDING_DISPATCH,
  OrderStatus.DISPATCHED,
];

/** Scans that show the courier has the parcel. */
const MOVEMENT: readonly ShipmentStatus[] = [
  ShipmentStatus.IN_TRANSIT,
  ShipmentStatus.AT_HUB,
  ShipmentStatus.OUT_FOR_DELIVERY,
  ShipmentStatus.DELIVERY_ATTEMPTED,
  ShipmentStatus.DELIVERED,
  ShipmentStatus.RTO_INITIATED,
  ShipmentStatus.RTO_IN_TRANSIT,
  ShipmentStatus.RTO_DELIVERED,
];

interface CancelledRow {
  shipment_id: string;
  shipment_number: string;
  awb_number: string;
  courier_code: string;
  order_number: string;
  order_status: string;
  event_at: Date;
}

/**
 * Parcels whose waybill the COURIER has cancelled, held at the benches.
 *
 * ── WHY (owner, 2026-12-27) ──────────────────────────────────────────
 * A waybill cancelled at the courier — in their panel, or by their own
 * cancel after a stuck pickup — left Skydrop believing the parcel was
 * live. On 27 Dec four boxes whose Shiprocket waybills had been cancelled
 * three days earlier were packed and scanned out at handover on dead
 * labels. The courier's own word is in `tracking_events` (the poll reads
 * every parcel that holds a waybill since TRK-14), so this reads each
 * live parcel's LATEST scan and, when it says cancelled, holds the parcel
 * at both benches with an issue saying what to do. It changes no order
 * and no stock: rebooking or cancelling is a person's call.
 *
 * Releases itself: an order that has been cancelled, a parcel rebooked
 * onto a new waybill, or a later scan showing the courier has it after
 * all, clears the hold on the next sweep.
 *
 * Runs at the end of every tracking-poll cycle. Never throws.
 */
@Injectable()
export class CourierCancelledWaybillService {
  private readonly logger = new Logger(CourierCancelledWaybillService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scanBlock: ScanBlockService,
    private readonly opsDispatch: CourierOpsDispatchService,
  ) {}

  async sweep(): Promise<{ held: number; released: number }> {
    try {
      const fromScans = await this.cancelledNow();
      const seen = new Set(fromScans.map((r) => r.shipment_id));
      const fromPanel = (await this.cancelledAtCourierPanel()).filter(
        (r) => !seen.has(r.shipment_id),
      );
      const rows = [...fromScans, ...fromPanel];
      for (const r of rows) {
        await this.scanBlock.holdCourierCancelled({
          shipmentId: r.shipment_id,
          shipmentNumber: r.shipment_number,
          awbNumber: r.awb_number,
          courierCode: r.courier_code,
          orderNumber: r.order_number,
          orderStatus: r.order_status.toUpperCase(),
          cancelledAt: r.event_at,
        });
      }
      const released = await this.releaseSettled(new Set(rows.map((r) => r.shipment_id)));
      return { held: rows.length, released };
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Courier-cancelled waybill sweep failed; the next cycle retries',
      );
      return { held: 0, released: 0 };
    }
  }

  /** Live parcels on watched orders whose latest courier scan says cancelled. */
  private async cancelledNow(): Promise<CancelledRow[]> {
    const statuses = WATCHED.map((s) => s.toLowerCase());
    return this.prisma.client.$queryRaw<CancelledRow[]>`
      SELECT * FROM (
        SELECT DISTINCT ON (s.id)
               s.id               AS shipment_id,
               s.shipment_number  AS shipment_number,
               s.awb_number       AS awb_number,
               s.courier_code     AS courier_code,
               o.order_number     AS order_number,
               o.status::text     AS order_status,
               te.event_at        AS event_at,
               te.status::text    AS scan_status,
               te.raw_courier_status AS raw_status
          FROM shipments s
          JOIN order_shipments os ON os.shipment_id = s.id
          JOIN orders o           ON o.id = os.order_id
          JOIN tracking_events te ON te.shipment_id = s.id
         WHERE s.deleted_at IS NULL
           AND s.superseded_at IS NULL
           AND s.awb_number IS NOT NULL
           AND o.deleted_at IS NULL
           AND o.status::text IN (${Prisma.join(statuses)})
           AND te.source::text <> 'manual_entry'
         ORDER BY s.id, te.event_at DESC, te.created_at DESC
      ) latest
      WHERE latest.scan_status = 'cancelled'
         OR latest.raw_status ILIKE '%cancel%'`;
  }

  /**
   * Parcels with NO movement scan yet, whose status in the courier's own
   * panel says cancelled. Shiprocket's tracking feed carries no scan at
   * all for a waybill cancelled before collection — the four boxes of
   * 27 Dec had zero — so the panel status (the same read the Pickups
   * screen shows) is the only place it is said. Bounded and paced: up to
   * 150 parcels, eight reads at a time, once a poll cycle.
   */
  private async cancelledAtCourierPanel(): Promise<CancelledRow[]> {
    const ships = await this.prisma.client.shipment.findMany({
      where: {
        deletedAt: null,
        supersededAt: null,
        awbNumber: { not: null },
        courierShipmentId: { not: null },
        courierAccountId: { not: null },
        orderShipments: { some: { order: { deletedAt: null, status: { in: [...WATCHED] } } } },
        trackingEvents: { none: { isVisibleToCustomer: true, status: { in: [...MOVEMENT] } } },
      },
      select: {
        id: true,
        shipmentNumber: true,
        awbNumber: true,
        courierCode: true,
        courierShipmentId: true,
        courierAccountId: true,
        orderShipments: {
          orderBy: { shipmentSequence: 'asc' },
          take: 1,
          select: { order: { select: { orderNumber: true, status: true } } },
        },
      },
      orderBy: { awbGeneratedAt: 'asc' },
      take: 150,
    });
    const out: CancelledRow[] = [];
    for (let i = 0; i < ships.length; i += 8) {
      const reads = await Promise.all(
        ships.slice(i, i + 8).map(async (s) => {
          if (s.courierShipmentId === null || s.courierAccountId === null) return null;
          const read = await this.opsDispatch
            .readParcelStatus(s.courierCode, s.courierAccountId, s.courierShipmentId)
            .catch(() => null);
          return read?.label != null && /CANCEL/i.test(read.label) ? s : null;
        }),
      );
      for (const s of reads) {
        const order = s?.orderShipments[0]?.order;
        if (s == null || order === undefined || s.awbNumber === null) continue;
        out.push({
          shipment_id: s.id,
          shipment_number: s.shipmentNumber,
          awb_number: s.awbNumber,
          courier_code: s.courierCode,
          order_number: order.orderNumber,
          order_status: order.status.toLowerCase(),
          event_at: new Date(),
        });
      }
    }
    return out;
  }

  /** Open holds whose parcel is no longer a live, cancelled one. */
  private async releaseSettled(stillCancelled: ReadonlySet<string>): Promise<number> {
    const open = await this.prisma.client.systemIssue.findMany({
      where: { dedupeKey: { startsWith: COURIER_CANCELLED_KEY }, resolvedAt: null },
      select: { dedupeKey: true },
    });
    let released = 0;
    for (const o of open) {
      const shipmentId = o.dedupeKey.slice(COURIER_CANCELLED_KEY.length);
      if (stillCancelled.has(shipmentId)) continue;
      await this.scanBlock.releaseCourierCancelled(
        shipmentId,
        'Settled: the order was cancelled, the parcel was rebooked onto a new waybill, or the ' +
          'courier has since scanned it as collected.',
      );
      released += 1;
    }
    return released;
  }
}

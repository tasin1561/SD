import { Injectable, Logger } from '@nestjs/common';
import { OrderStatus, Prisma } from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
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
  ) {}

  async sweep(): Promise<{ held: number; released: number }> {
    try {
      const rows = await this.cancelledNow();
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

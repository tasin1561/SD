import { Injectable } from '@nestjs/common';
import { OrderStatus, ShipmentStatus } from '@skydrop/db';

import { PrismaService } from '../../../infrastructure/prisma/prisma.service';

export interface PrintQueueRow {
  readonly shipmentId: string;
  readonly shipmentNumber: string;
  readonly orderId: string;
  readonly orderNumber: string;
  readonly sellerCompanyName: string | null;
  readonly warehouseId: string;
  readonly warehouseName: string;
  readonly courierCode: string;
  readonly courierName: string;
  readonly awbNumber: string | null;
  readonly isManualCourier: boolean;
  readonly destCity: string;
  readonly destPostalCode: string;
  readonly codAmountInr: string | null;
  readonly itemCount: number;
  readonly confirmedAtIso: string | null;
  /** When the order was placed — the "oldest first" key of label groups. */
  readonly placedAtIso: string | null;
  readonly labelPrintedAtIso: string | null;
  /** How many label sheets have carried this parcel. Above 1 means a
   *  duplicate may physically exist. */
  readonly labelPrintCount: number;
  /** Set once the box is sealed — a parcel past this cannot be
   *  reprinted, because a second label is a second box waiting to
   *  happen. */
  readonly packCompletedAtIso: string | null;
}

export interface WaitingForWaybill {
  readonly orderId: string;
  readonly orderNumber: string;
  readonly courierCode: string | null;
  readonly waitingSinceIso: string;
}

/**
 * The two waiting rooms of the print-first floor.
 *
 * A parcel earns its way onto the floor in two steps, and each one is a
 * queue somebody works from:
 *
 *   1. LABEL — it has a waybill but nothing on paper. Printing the label
 *      is what makes it a physical parcel anyone can act on.
 *   2. PICKING — the label is printed and on the bench; it is waiting to
 *      be put on a batch and walked.
 *
 * The two are separate because they are done by different people at
 * different times: labels come off an office printer in the morning, the
 * walk happens when a picker is free. Collapsing them into "ready to
 * pick" loses the fact that decides which of those two is blocked.
 */
@Injectable()
export class PrintQueueService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Confirmed parcels whose waybill has NOT come yet (2026-12-31).
   *
   * They can be on no sheet, and nobody printing could see that: two
   * orders of 27 Dec got their label 26 minutes late, 24 minutes after the
   * day's sheet, and were never packed. The Printing page shows these
   * above the queues. A week back at most — older is a person's to settle
   * and would make the notice permanent.
   */
  async waitingForWaybill(
    warehouseId?: string,
    now: Date = new Date(),
  ): Promise<WaitingForWaybill[]> {
    const links = await this.prisma.client.orderShipment.findMany({
      where: {
        order: {
          status: { in: [OrderStatus.CONFIRMED, OrderStatus.PENDING_PICK] },
          deletedAt: null,
        },
        shipment: {
          status: ShipmentStatus.CREATED,
          supersededAt: null,
          deletedAt: null,
          awbNumber: null,
          isManualCourier: false,
          createdAt: { gte: new Date(now.getTime() - 7 * 24 * 3_600_000) },
          ...(warehouseId !== undefined ? { originWarehouseId: warehouseId } : {}),
        },
      },
      select: {
        orderId: true,
        order: { select: { orderNumber: true } },
        shipment: { select: { courierCode: true, createdAt: true } },
      },
      orderBy: { shipment: { createdAt: 'asc' } },
      take: 200,
    });
    return links.map((l) => ({
      orderId: l.orderId,
      orderNumber: l.order.orderNumber,
      courierCode: l.shipment.courierCode,
      waitingSinceIso: l.shipment.createdAt.toISOString(),
    }));
  }

  /** Parcels with a waybill whose label has NOT been printed. */
  async awaitingLabel(warehouseId?: string): Promise<PrintQueueRow[]> {
    return this.query({ labelPrinted: false, warehouseId });
  }

  /**
   * The not-yet-printed pool label groups are cut from: the label queue
   * minus parcels already claimed by a batch (a batch made by a group print
   * whose labels are not yet confirmed must not be offered again).
   */
  async labelPool(warehouseId?: string): Promise<PrintQueueRow[]> {
    return this.query({ labelPrinted: false, warehouseId, unbatchedOnly: true });
  }

  /**
   * Parcels whose label IS printed and which are not on a batch yet.
   *
   * `pickBatchId: null` is the gate rather than a status: a parcel put on
   * a batch has left this queue even before the sheet is printed, and
   * showing it in both places is how the same parcel gets picked twice.
   */
  async awaitingPick(warehouseId?: string): Promise<PrintQueueRow[]> {
    return this.query({ labelPrinted: true, warehouseId, unbatchedOnly: true });
  }

  /**
   * Parcels whose label IS printed and which are NOT yet packed.
   *
   * The reprint list. A label gets torn off a carton, jams half-out of
   * the printer, or goes out with the wrong stack — and before this
   * there was no way back to it: a printed parcel left the label queue
   * for good, and the only remedy was a database edit.
   *
   * NOT PACKED is the boundary, and it is the whole safety argument. Up
   * to the pack bench a second copy of the label is just paper: the
   * parcel is a claim, not a box, and only one box can ever be opened
   * against it (`pack_boxes` holds a partial unique on the shipment).
   * Once the box is SEALED, a second label is a second box waiting to
   * happen — so the parcel drops off this list at exactly that moment,
   * and `reprintLabels` refuses it by name rather than quietly omitting
   * it.
   */
  /**
   * REBOOKED parcels waiting for their NEW label (owner, 2026-12-06).
   *
   * A parcel rebooked after it was packed — the courier cancelled or
   * never came, so it got a fresh waybill (`ParcelRebookService`) — has
   * to go round the floor again: print the new label, re-label the box at
   * the pack station, hand it over. Its ORDER is already PACKED or later
   * (the goods left stock at the first pack), so the ordinary label queue,
   * which keys on CONFIRMED / PENDING_PICK, never shows it. This is that
   * list: the replacement record (`supersedesShipmentId`), with a waybill
   * and no label printed yet. Printing and confirming use the ordinary
   * `labels/build` and `labels/confirm-printed`, which key on shipment ids.
   */
  async awaitingRebookedLabel(warehouseId?: string): Promise<PrintQueueRow[]> {
    return this.query({ labelPrinted: false, warehouseId, rebooked: true });
  }

  async reprintable(warehouseId?: string): Promise<PrintQueueRow[]> {
    // PICKED too (owner, 2026-11-25): a label torn while the parcel sits
    // in a picker's tote is still on an unsealed parcel. The boundary is
    // NOT PACKED (packCompletedAt), not "not yet picked" — and `reprint`
    // itself already refuses only packed parcels.
    return this.query({ labelPrinted: true, warehouseId, notPacked: true, includePicked: true });
  }

  private async query(opts: {
    labelPrinted: boolean;
    warehouseId?: string | undefined;
    unbatchedOnly?: boolean;
    notPacked?: boolean;
    /** Also list orders already PICKED (the reprint list only). */
    includePicked?: boolean;
    /** Rebooked replacements of PACKED parcels only (`awaitingRebookedLabel`). */
    rebooked?: boolean;
  }): Promise<PrintQueueRow[]> {
    const links = await this.prisma.client.orderShipment.findMany({
      where: {
        // WMS-2's own eligibility, restated: the authoritative gate is
        // the ORDER's lifecycle status, never the shipment's operational
        // columns (WMS-9).
        order: {
          status: {
            in:
              opts.rebooked === true
                ? [OrderStatus.PACKED, OrderStatus.PENDING_DISPATCH, OrderStatus.DISPATCHED]
                : opts.includePicked === true
                  ? [OrderStatus.CONFIRMED, OrderStatus.PENDING_PICK, OrderStatus.PICKED]
                  : [OrderStatus.CONFIRMED, OrderStatus.PENDING_PICK],
          },
          deletedAt: null,
        },
        shipment: {
          status: ShipmentStatus.CREATED,
          supersededAt: null,
          deletedAt: null,
          // A parcel with no waybill has nothing to print. It is not
          // ready and saying so here would put an un-actionable row in
          // front of somebody holding a printer.
          awbNumber: { not: null },
          labelPrintedAt: opts.labelPrinted ? { not: null } : null,
          ...(opts.unbatchedOnly === true ? { pickBatchId: null } : {}),
          ...(opts.notPacked === true ? { packCompletedAt: null } : {}),
          ...(opts.rebooked === true
            ? { supersedesShipmentId: { not: null }, packCompletedAt: null }
            : {}),
          ...(opts.warehouseId !== undefined ? { originWarehouseId: opts.warehouseId } : {}),
        },
      },
      select: {
        orderId: true,
        shipmentId: true,
        order: {
          select: {
            orderNumber: true,
            codAmountInr: true,
            confirmedAt: true,
            placedAt: true,
            seller: { select: { companyName: true } },
            items: { select: { id: true } },
          },
        },
        shipment: {
          select: {
            shipmentNumber: true,
            courierCode: true,
            manualCourierName: true,
            awbNumber: true,
            isManualCourier: true,
            destCity: true,
            destPostalCode: true,
            labelPrintedAt: true,
            labelPrintCount: true,
            packCompletedAt: true,
            originWarehouseId: true,
            originWarehouse: { select: { name: true } },
          },
        },
      },
      orderBy: { order: { confirmedAt: 'asc' } },
    });

    return links.map((l) => ({
      shipmentId: l.shipmentId,
      shipmentNumber: l.shipment.shipmentNumber,
      orderId: l.orderId,
      orderNumber: l.order.orderNumber,
      sellerCompanyName: l.order.seller?.companyName ?? null,
      warehouseId: l.shipment.originWarehouseId,
      warehouseName: l.shipment.originWarehouse?.name ?? '—',
      courierCode: l.shipment.courierCode,
      courierName: l.shipment.isManualCourier
        ? (l.shipment.manualCourierName ?? 'Manual courier')
        : l.shipment.courierCode,
      awbNumber: l.shipment.awbNumber,
      isManualCourier: l.shipment.isManualCourier,
      destCity: l.shipment.destCity,
      destPostalCode: l.shipment.destPostalCode,
      codAmountInr: l.order.codAmountInr?.toString() ?? null,
      itemCount: l.order.items.length,
      confirmedAtIso: l.order.confirmedAt?.toISOString() ?? null,
      placedAtIso: l.order.placedAt?.toISOString() ?? null,
      labelPrintedAtIso: l.shipment.labelPrintedAt?.toISOString() ?? null,
      labelPrintCount: l.shipment.labelPrintCount,
      packCompletedAtIso: l.shipment.packCompletedAt?.toISOString() ?? null,
    }));
  }
}

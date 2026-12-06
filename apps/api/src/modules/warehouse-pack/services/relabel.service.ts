import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ActorType, OrderStatus, ShipmentStatus } from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../../auth-common/services/audit-log.service';
import type { ClientInfoPayload } from '../../../common/decorators/client-info.decorator';

/** The order is past the pack bench: its goods already left stock. */
const PAST_PACK: readonly OrderStatus[] = [
  OrderStatus.PACKED,
  OrderStatus.PENDING_DISPATCH,
  OrderStatus.DISPATCHED,
];

export interface RelabelRow {
  readonly shipmentId: string;
  readonly shipmentNumber: string;
  readonly awbNumber: string;
  readonly courierCode: string;
  readonly orderNumber: string;
  readonly recipientName: string;
  /** The waybill on the OLD label, the one to cover. */
  readonly oldAwbNumber: string | null;
  readonly labelPrintedAtIso: string;
}

export interface RelabelResult {
  readonly shipmentId: string;
  readonly shipmentNumber: string;
  readonly orderNumber: string | null;
  readonly alreadyRelabelled: boolean;
}

/**
 * RE-LABEL a rebooked box at the pack station (owner, 2026-12-06).
 *
 * A parcel rebooked after it was packed (`ParcelRebookService`: the
 * courier cancelled or never came, so it has a NEW waybill) goes round
 * the floor again — Printing (new label), here, then Handover. Here the
 * packer covers the old label with the new one and scans the NEW label;
 * that scan stamps the replacement packed, which is what puts it on the
 * handover list.
 *
 * NO STOCK MOVES, and no order transition. The goods left inventory at
 * the FIRST closing pack scan (CUR-3, Model C) and are still in that box;
 * running `PackService.complete` again would take them out a second time.
 * The order is already PACKED or later, which is also why the ordinary
 * pack queue (order PICKED) never shows these.
 *
 * Guarded `updateMany` on `packCompletedAt IS NULL`, so a twitchy scanner
 * firing twice stamps once.
 */
@Injectable()
export class RelabelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
  ) {}

  /** Rebooked boxes whose new label is printed and not yet on the box. */
  async waiting(warehouseId?: string): Promise<RelabelRow[]> {
    const links = await this.prisma.client.orderShipment.findMany({
      where: {
        order: { status: { in: [...PAST_PACK] }, deletedAt: null },
        shipment: {
          ...this.rebookedWhere(),
          labelPrintedAt: { not: null },
          ...(warehouseId !== undefined ? { originWarehouseId: warehouseId } : {}),
        },
      },
      select: {
        order: { select: { orderNumber: true, recipientName: true } },
        shipment: {
          select: {
            id: true,
            shipmentNumber: true,
            awbNumber: true,
            courierCode: true,
            labelPrintedAt: true,
            supersedes: { select: { awbNumber: true } },
          },
        },
      },
      orderBy: { shipment: { labelPrintedAt: 'asc' } },
      take: 200,
    });
    return links.flatMap((l) =>
      l.shipment.awbNumber === null || l.shipment.labelPrintedAt === null
        ? []
        : [
            {
              shipmentId: l.shipment.id,
              shipmentNumber: l.shipment.shipmentNumber,
              awbNumber: l.shipment.awbNumber,
              courierCode: l.shipment.courierCode,
              orderNumber: l.order.orderNumber,
              recipientName: l.order.recipientName,
              oldAwbNumber: l.shipment.supersedes?.awbNumber ?? null,
              labelPrintedAtIso: l.shipment.labelPrintedAt.toISOString(),
            },
          ],
    );
  }

  /** The packer scanned the NEW label, now on the box. */
  async relabel(
    awbNumber: string,
    staffId: string,
    ctx?: ClientInfoPayload,
  ): Promise<RelabelResult> {
    const awb = awbNumber.trim();
    const s = await this.prisma.client.shipment.findFirst({
      where: { awbNumber: awb, supersededAt: null, deletedAt: null },
      select: {
        id: true,
        shipmentNumber: true,
        status: true,
        supersedesShipmentId: true,
        labelPrintedAt: true,
        packCompletedAt: true,
        orderShipments: {
          take: 1,
          select: { order: { select: { orderNumber: true, status: true } } },
        },
      },
    });
    if (s === null) {
      // The OLD label is the likely mistake: it was cancelled, so it is
      // superseded and not found here. Say so.
      const old = await this.prisma.client.shipment.findFirst({
        where: { awbNumber: awb, supersededAt: { not: null } },
        select: { id: true },
      });
      throw new NotFoundException({
        code: old === null ? 'AWB_NOT_FOUND' : 'OLD_LABEL_SCANNED',
        message:
          old === null
            ? `No live parcel carries AWB ${awb}`
            : `${awb} is the OLD, cancelled label. Cover it with the new label and scan the new one.`,
      });
    }
    const order = s.orderShipments[0]?.order ?? null;
    if (s.supersedesShipmentId === null || order === null || !PAST_PACK.includes(order.status)) {
      throw new ConflictException({
        code: 'NOT_A_REBOOKED_PARCEL',
        message: `${s.shipmentNumber} is not a rebooked box waiting for a new label — pack it the ordinary way.`,
      });
    }
    if (s.status !== ShipmentStatus.CREATED) {
      throw new ConflictException({
        code: 'ALREADY_WITH_COURIER',
        message: `${s.shipmentNumber} is ${s.status}; it has already left.`,
      });
    }
    if (s.labelPrintedAt === null) {
      throw new ConflictException({
        code: 'LABEL_NOT_PRINTED',
        message: `Print and confirm the new label for ${s.shipmentNumber} at the Printing station first.`,
      });
    }

    const stamped = await this.prisma.client.shipment.updateMany({
      where: { id: s.id, packCompletedAt: null },
      data: { packCompletedAt: new Date(), packedByStaffId: staffId },
    });
    const alreadyRelabelled = stamped.count === 0;
    if (!alreadyRelabelled) {
      await this.audit.log({
        actorType: ActorType.STAFF,
        actorId: staffId,
        action: 'warehouse.parcel.relabelled',
        entityType: 'shipment',
        entityId: s.id,
        severity: 'MEDIUM',
        metadata: {
          awbNumber: awb,
          stockMoved: false,
          ipAddress: ctx?.ipAddress ?? null,
          userAgent: ctx?.userAgent ?? null,
          requestId: ctx?.requestId ?? null,
        },
      });
    }
    return {
      shipmentId: s.id,
      shipmentNumber: s.shipmentNumber,
      orderNumber: order.orderNumber,
      alreadyRelabelled,
    };
  }

  private rebookedWhere() {
    return {
      supersedesShipmentId: { not: null },
      supersededAt: null,
      deletedAt: null,
      awbNumber: { not: null },
      status: ShipmentStatus.CREATED,
      packCompletedAt: null,
    } as const;
  }
}

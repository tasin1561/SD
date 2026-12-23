import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, ShipmentStatus } from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';

/** Longest range one request may cover. */
export const SALES_REPORT_MAX_DAYS = 93;
/** Most lines one request returns; past it the answer says it was cut. */
export const SALES_REPORT_MAX_ROWS = 10_000;

export interface SalesBySkuRow {
  /** When the courier booking (AWB) was made; the parcel's sale date. */
  readonly bookedAt: string;
  readonly orderNumber: string;
  readonly sellerOrderRef: string | null;
  readonly awbNumber: string;
  /** The courier as people say it: a manual booking's courier by name. */
  readonly courier: string;
  readonly skuCode: string;
  readonly productName: string;
  readonly variantLabel: string | null;
  readonly quantity: number;
  readonly unitPriceInr: string | null;
  readonly lineAmountInr: string | null;
  /** The order's COD, on its FIRST line only, so a column sum is right. */
  readonly orderCodInr: string | null;
  readonly paymentMode: string;
  readonly shipmentStatus: string;
  readonly deliveredAt: string | null;
}

export interface SalesBySkuResult {
  readonly from: string;
  readonly to: string;
  readonly rows: readonly SalesBySkuRow[];
  /** Every courier in the range, for the filter. */
  readonly couriers: readonly string[];
  readonly truncated: boolean;
}

/**
 * SALES BY SKU (owner, 2026-12-23).
 *
 * The client's GST team reconciled sales from the couriers' own CSV
 * exports, which carry free-text product names — one product under many
 * spellings — and, on Delhivery, no SKU at all. This is the same sales
 * from our own records: one row per product line of every parcel booked
 * with a courier (an AWB exists, the parcel was not voided), with the
 * client's SKU exactly as they keep it.
 *
 * Read-only; the client's own orders only (sellerId from the session).
 * The courier filter is applied on the page from `couriers`, so one
 * request serves every filter choice.
 */
@Injectable()
export class SellerSalesReportService {
  constructor(private readonly prisma: PrismaService) {}

  async salesBySku(sellerId: string, fromIso: string, toIso: string): Promise<SalesBySkuResult> {
    const from = new Date(fromIso);
    const to = new Date(toIso);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) {
      throw new BadRequestException(
        '[SALES_REPORT_BAD_RANGE] Pick a start date on or before the end date.',
      );
    }
    if (to.getTime() - from.getTime() > SALES_REPORT_MAX_DAYS * 86_400_000) {
      throw new BadRequestException(
        `[SALES_REPORT_RANGE_TOO_LONG] Pick at most ${SALES_REPORT_MAX_DAYS} days at a time.`,
      );
    }

    const lines = await this.prisma.client.shipmentItem.findMany({
      where: {
        shipment: {
          awbNumber: { not: null },
          deletedAt: null,
          status: { notIn: [ShipmentStatus.CANCELLED, ShipmentStatus.FAILED_AT_CREATION] },
          OR: [
            { awbGeneratedAt: { gte: from, lte: to } },
            // A manual booking may carry no generation stamp.
            { awbGeneratedAt: null, createdAt: { gte: from, lte: to } },
          ],
          orderShipments: { some: { order: { sellerId } } },
        },
      },
      select: {
        skuCode: true,
        productName: true,
        variantLabel: true,
        quantity: true,
        unitPriceInr: true,
        shipment: {
          select: {
            id: true,
            awbNumber: true,
            courierCode: true,
            isManualCourier: true,
            manualCourierName: true,
            awbGeneratedAt: true,
            createdAt: true,
            status: true,
            deliveredAt: true,
            orderShipments: {
              take: 1,
              select: {
                order: {
                  select: {
                    id: true,
                    orderNumber: true,
                    sellerOrderRef: true,
                    codAmountInr: true,
                    paymentMode: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: [{ shipment: { awbGeneratedAt: 'asc' } }, { createdAt: 'asc' }],
      take: SALES_REPORT_MAX_ROWS + 1,
    });

    const truncated = lines.length > SALES_REPORT_MAX_ROWS;
    const kept = truncated ? lines.slice(0, SALES_REPORT_MAX_ROWS) : lines;
    const codShown = new Set<string>();
    const couriers = new Set<string>();
    const rows: SalesBySkuRow[] = [];
    for (const l of kept) {
      const s = l.shipment;
      const order = s.orderShipments[0]?.order;
      if (order === undefined || s.awbNumber === null) continue;
      const courier =
        s.isManualCourier && (s.manualCourierName ?? '').trim() !== ''
          ? (s.manualCourierName ?? '').trim()
          : s.courierCode;
      couriers.add(courier);
      const firstLine = !codShown.has(order.id);
      codShown.add(order.id);
      rows.push({
        bookedAt: (s.awbGeneratedAt ?? s.createdAt).toISOString(),
        orderNumber: order.orderNumber,
        sellerOrderRef: order.sellerOrderRef,
        awbNumber: s.awbNumber,
        courier,
        skuCode: l.skuCode,
        productName: l.productName,
        variantLabel: l.variantLabel,
        quantity: l.quantity,
        unitPriceInr: l.unitPriceInr === null ? null : l.unitPriceInr.toFixed(2),
        lineAmountInr:
          l.unitPriceInr === null
            ? null
            : new Prisma.Decimal(l.unitPriceInr).mul(l.quantity).toFixed(2),
        orderCodInr:
          firstLine && order.codAmountInr !== null ? order.codAmountInr.toFixed(2) : null,
        paymentMode: String(order.paymentMode),
        shipmentStatus: String(s.status),
        deliveredAt: s.deliveredAt === null ? null : s.deliveredAt.toISOString(),
      });
    }
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      rows,
      couriers: [...couriers].sort(),
      truncated,
    };
  }
}

import { Injectable } from '@nestjs/common';
import { CourierWalletTxnCategory, CourierWalletTxnKind, Prisma } from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { reweighOf } from './reweigh';

const CHUNK = 5_000;
const ENDED = ['RTO', 'DTO', 'Delivered'];

export interface ReweighRow {
  readonly orderId: string | null;
  readonly orderNumber: string | null;
  readonly awbNumber: string;
  readonly kind: 'RETURN' | 'DELIVERY';
  readonly bookedGrams: number;
  readonly chargedGrams: number;
  readonly beforeInr: string;
  readonly afterInr: string;
  readonly extraInr: string;
  readonly at: string;
}

export interface UnpricedReturn {
  readonly orderId: string | null;
  readonly orderNumber: string | null;
  readonly awbNumber: string;
  readonly courierCode: string;
  readonly receivedAt: string;
  readonly deliveryCostInr: string | null;
  /** Every wallet row we hold for it, oldest first. */
  readonly charges: ReadonlyArray<{
    readonly kind: 'DEBIT' | 'CREDIT';
    readonly status: string | null;
    readonly amountInr: string;
    readonly at: string;
  }>;
}

export interface ReweighList {
  readonly rows: readonly ReweighRow[];
  readonly returnExtraInr: string;
  readonly deliveryExtraInr: string;
  readonly allExtraInr: string;
  readonly unpricedReturns: readonly UnpricedReturn[];
}

/**
 * Where Delhivery's heavier re-weigh cost us more, and which received-back
 * parcels still have no return cost. READS the stored ledger and writes
 * nothing: no cost anywhere is worked out from this.
 */
@Injectable()
export class ReweighListService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<ReweighList> {
    const [rows, unpricedReturns] = await Promise.all([this.reweighs(), this.unpriced()]);
    const total = (kind: ReweighRow['kind'] | 'ALL'): string =>
      rows
        .filter((r) => kind === 'ALL' || r.kind === kind)
        .reduce((s, r) => s.add(r.extraInr), new Prisma.Decimal(0))
        .toFixed(2);
    return {
      rows,
      returnExtraInr: total('RETURN'),
      deliveryExtraInr: total('DELIVERY'),
      allExtraInr: total('ALL'),
      unpricedReturns,
    };
  }

  private async reweighs(): Promise<ReweighRow[]> {
    const carriage = {
      category: CourierWalletTxnCategory.PARCEL,
      missingFromExportAt: null,
      courierAccount: { courier: { code: 'delhivery' } },
    };
    const ended = await this.prisma.client.courierWalletTransaction.findMany({
      where: {
        ...carriage,
        kind: CourierWalletTxnKind.DEBIT,
        shipmentStatus: { in: ENDED },
        awbNumber: { not: null },
      },
      select: { awbNumber: true },
      distinct: ['awbNumber'],
    });
    const awbs = ended.flatMap((t) => (t.awbNumber === null ? [] : [t.awbNumber]));
    const out: ReweighRow[] = [];
    for (let i = 0; i < awbs.length; i += CHUNK) {
      // The account also carries parcels that are not ours.
      const ours = await this.prisma.client.shipment.findMany({
        where: {
          awbNumber: { in: awbs.slice(i, i + CHUNK) },
          courierCode: 'delhivery',
          deletedAt: null,
          supersededAt: null,
        },
        select: {
          awbNumber: true,
          orderShipments: {
            orderBy: { shipmentSequence: 'asc' },
            take: 1,
            select: { order: { select: { id: true, orderNumber: true } } },
          },
        },
      });
      const byAwb = new Map(ours.map((s) => [s.awbNumber ?? '', s]));
      if (byAwb.size === 0) continue;
      const txns = await this.prisma.client.courierWalletTransaction.findMany({
        where: { ...carriage, awbNumber: { in: [...byAwb.keys()] } },
        select: {
          awbNumber: true,
          kind: true,
          shipmentStatus: true,
          amountInr: true,
          occurredAt: true,
          detail: true,
        },
      });
      const perAwb = new Map<string, typeof txns>();
      for (const t of txns) {
        const key = t.awbNumber ?? '';
        const held = perAwb.get(key);
        if (held === undefined) perAwb.set(key, [t]);
        else held.push(t);
      }
      for (const [awbNumber, mine] of perAwb) {
        const r = reweighOf(mine);
        if (r === null) continue;
        const order = byAwb.get(awbNumber)?.orderShipments[0]?.order ?? null;
        out.push({
          orderId: order?.id ?? null,
          orderNumber: order?.orderNumber ?? null,
          awbNumber,
          kind: r.kind,
          bookedGrams: r.bookedGrams,
          chargedGrams: r.chargedGrams,
          beforeInr: r.beforeInr.toFixed(2),
          afterInr: r.afterInr.toFixed(2),
          extraInr: r.extraInr.toFixed(2),
          at: r.at.toISOString(),
        });
      }
    }
    return out.sort((a, b) => b.at.localeCompare(a.at));
  }

  /** The same parcels the "Returns with a real cost" figure leaves out. */
  private async unpriced(): Promise<UnpricedReturn[]> {
    const ships = await this.prisma.client.shipment.findMany({
      where: {
        awbNumber: { not: null },
        deletedAt: null,
        rtoReceivedAt: { not: null },
        actualRtoCostInr: null,
      },
      orderBy: { rtoReceivedAt: 'desc' },
      take: 200,
      select: {
        awbNumber: true,
        courierCode: true,
        rtoReceivedAt: true,
        actualCourierCostInr: true,
        orderShipments: {
          orderBy: { shipmentSequence: 'asc' },
          take: 1,
          select: { order: { select: { id: true, orderNumber: true } } },
        },
      },
    });
    if (ships.length === 0) return [];
    const txns = await this.prisma.client.courierWalletTransaction.findMany({
      where: { awbNumber: { in: ships.map((s) => s.awbNumber ?? '') }, missingFromExportAt: null },
      orderBy: { occurredAt: 'asc' },
      select: {
        awbNumber: true,
        kind: true,
        shipmentStatus: true,
        amountInr: true,
        occurredAt: true,
      },
    });
    return ships.map((s) => ({
      orderId: s.orderShipments[0]?.order.id ?? null,
      orderNumber: s.orderShipments[0]?.order.orderNumber ?? null,
      awbNumber: s.awbNumber ?? '',
      courierCode: s.courierCode,
      receivedAt: s.rtoReceivedAt?.toISOString() ?? '',
      deliveryCostInr: s.actualCourierCostInr?.toFixed(2) ?? null,
      charges: txns
        .filter((t) => t.awbNumber === s.awbNumber)
        .map((t) => ({
          kind: t.kind,
          status: t.shipmentStatus,
          amountInr: t.amountInr.toFixed(2),
          at: t.occurredAt.toISOString(),
        })),
    }));
  }
}

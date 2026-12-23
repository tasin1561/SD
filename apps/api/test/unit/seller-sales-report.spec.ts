import { BadRequestException } from '@nestjs/common';
import { Prisma, ShipmentStatus } from '@skydrop/db';
import type { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import {
  SALES_REPORT_MAX_ROWS,
  SellerSalesReportService,
} from '../../src/modules/seller-sales-report/services/seller-sales-report.service';

function line(over: {
  sku?: string;
  qty?: number;
  price?: string | null;
  orderId?: string;
  courier?: string;
  manual?: string | null;
  awb?: string;
}) {
  return {
    skuCode: over.sku ?? 'Food Supplement(NHS)',
    productName: 'Natural Health Supplement',
    variantLabel: null,
    quantity: over.qty ?? 1,
    unitPriceInr: over.price === null ? null : new Prisma.Decimal(over.price ?? '1095.00'),
    shipment: {
      id: 's-' + (over.awb ?? '1'),
      awbNumber: over.awb ?? '38061110618424',
      courierCode: over.courier ?? 'delhivery',
      isManualCourier: over.manual !== undefined && over.manual !== null,
      manualCourierName: over.manual ?? null,
      awbGeneratedAt: new Date('2026-12-16T06:00:00Z'),
      createdAt: new Date('2026-12-16T05:00:00Z'),
      status: ShipmentStatus.DELIVERED,
      deliveredAt: new Date('2026-12-19T06:00:00Z'),
      orderShipments: [
        {
          order: {
            id: over.orderId ?? 'o-1',
            orderNumber: 'SD-2026-26-001000',
            sellerOrderRef: 'NB Mayna Khatun5',
            codAmountInr: new Prisma.Decimal('2190.00'),
            paymentMode: 'COD',
          },
        },
      ],
    },
  };
}

function makeSut(lines: unknown[]) {
  const findMany = jest.fn(async (_a: unknown) => lines);
  const prisma = { client: { shipmentItem: { findMany } } } as unknown as PrismaService;
  return { svc: new SellerSalesReportService(prisma), findMany };
}

const FROM = '2026-12-01T00:00:00Z';
const TO = '2026-12-31T23:59:59Z';

describe('SellerSalesReportService.salesBySku', () => {
  it('gives one row per product line with the client SKU exactly as kept', async () => {
    const { svc } = makeSut([line({ qty: 2 })]);
    const r = await svc.salesBySku('seller-1', FROM, TO);
    expect(r.rows[0]).toMatchObject({
      skuCode: 'Food Supplement(NHS)',
      quantity: 2,
      unitPriceInr: '1095.00',
      lineAmountInr: '2190.00',
      courier: 'delhivery',
      awbNumber: '38061110618424',
      sellerOrderRef: 'NB Mayna Khatun5',
      shipmentStatus: 'DELIVERED',
    });
  });

  it("shows an order's COD on its first line only, so a column total is right", async () => {
    const { svc } = makeSut([line({ sku: 'A' }), line({ sku: 'B' })]);
    const r = await svc.salesBySku('seller-1', FROM, TO);
    expect(r.rows.map((x) => x.orderCodInr)).toEqual(['2190.00', null]);
  });

  it('names a manual booking by its courier and lists every courier for the filter', async () => {
    const { svc } = makeSut([
      line({ courier: 'shiprocket', awb: '1', orderId: 'o-1' }),
      line({ courier: 'manual', manual: 'Ekart', awb: '2', orderId: 'o-2' }),
      line({ courier: 'delhivery', awb: '3', orderId: 'o-3' }),
    ]);
    const r = await svc.salesBySku('seller-1', FROM, TO);
    expect(r.rows.map((x) => x.courier)).toEqual(['shiprocket', 'Ekart', 'delhivery']);
    expect(r.couriers).toEqual(['Ekart', 'delhivery', 'shiprocket']);
  });

  it('leaves the amount empty when the line has no price', async () => {
    const { svc } = makeSut([line({ price: null })]);
    const r = await svc.salesBySku('seller-1', FROM, TO);
    expect(r.rows[0]).toMatchObject({ unitPriceInr: null, lineAmountInr: null });
  });

  it("reads only this client's booked, not-voided parcels in the range", async () => {
    const { svc, findMany } = makeSut([]);
    await svc.salesBySku('seller-1', FROM, TO);
    const where = (findMany.mock.calls[0]?.[0] as { where: { shipment: Record<string, unknown> } })
      .where.shipment;
    expect(where).toMatchObject({
      awbNumber: { not: null },
      deletedAt: null,
      status: { notIn: [ShipmentStatus.CANCELLED, ShipmentStatus.FAILED_AT_CREATION] },
      orderShipments: { some: { order: { sellerId: 'seller-1' } } },
    });
  });

  it('says when the list was cut at the row cap', async () => {
    const many = Array.from({ length: SALES_REPORT_MAX_ROWS + 1 }, (_, i) =>
      line({ orderId: `o-${i}`, awb: String(i) }),
    );
    const { svc } = makeSut(many);
    const r = await svc.salesBySku('seller-1', FROM, TO);
    expect(r.truncated).toBe(true);
    expect(r.rows).toHaveLength(SALES_REPORT_MAX_ROWS);
  });

  it('refuses a backwards or over-long range', async () => {
    const { svc } = makeSut([]);
    await expect(svc.salesBySku('s', TO, FROM)).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc.salesBySku('s', '2026-01-01T00:00:00Z', '2026-12-31T00:00:00Z'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

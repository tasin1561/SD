import { describe, expect, it } from 'vitest';
import {
  CSV_HEADER,
  istDdMmYyyy,
  salesCsv,
  statusBucket,
} from '../app/(authed)/orders/sales-by-sku/csv';
import type { SalesBySkuRow } from '@/lib/api-hooks';

const row: SalesBySkuRow = {
  bookedAt: '2026-12-15T20:00:00.000Z',
  orderNumber: 'SD-2026-26-001000',
  sellerOrderRef: 'NB Mayna Khatun5',
  awbNumber: '38061110618424',
  courier: 'delhivery',
  skuCode: 'Food Supplement(NHS)',
  productName: 'Natural Health Supplement',
  variantLabel: null,
  quantity: 2,
  unitPriceInr: '1095.00',
  lineAmountInr: '2190.00',
  orderCodInr: '2190.00',
  paymentMode: 'COD',
  shipmentStatus: 'RTO_DELIVERED',
  deliveredAt: null,
};

describe('Sales by SKU CSV', () => {
  it('writes dates as Indian dd-mm-yyyy (20:00 UTC is the next day in India)', () => {
    expect(istDdMmYyyy(row.bookedAt)).toBe('16-12-2026');
  });

  it('keeps the SKU exactly, with a header and Excel BOM', () => {
    const csv = salesCsv([row]);
    expect(csv.startsWith('\uFEFF"Booked date"')).toBe(true);
    const [, first] = csv.split('\r\n');
    expect(first).toContain('"Food Supplement(NHS)"');
    expect(first).toContain('"2190.00"');
    expect(first).toContain('"Returned"');
    expect(csv.split('\r\n')[0]?.split(',').length).toBe(CSV_HEADER.length);
  });

  it('defuses a value a spreadsheet would run as a formula', () => {
    const csv = salesCsv([{ ...row, sellerOrderRef: '=HYPERLINK("x")' }]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  });

  it('buckets statuses into words a sheet can filter on', () => {
    expect(statusBucket('DELIVERED')).toBe('delivered');
    expect(statusBucket('RTO_IN_TRANSIT')).toBe('returned');
    expect(statusBucket('AWB_GENERATED')).toBe('booked');
    expect(statusBucket('OUT_FOR_DELIVERY')).toBe('onTheWay');
    expect(statusBucket('LOST')).toBe('lost');
  });
});

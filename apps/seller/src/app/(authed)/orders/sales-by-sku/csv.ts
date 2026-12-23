import type { SalesBySkuRow } from '@/lib/api-hooks';

/** Indian date, dd-mm-yyyy — how the client's sheets write it. */
export function istDdMmYyyy(iso: string | null): string {
  if (iso === null) return '';
  const d = new Date(new Date(iso).getTime() + 330 * 60_000);
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}-${p(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`;
}

/** The status in four words a GST sheet can filter on. */
export function statusBucket(s: string): 'booked' | 'onTheWay' | 'delivered' | 'returned' | 'lost' {
  if (s === 'DELIVERED') return 'delivered';
  if (s.startsWith('RTO_')) return 'returned';
  if (s === 'LOST' || s === 'DAMAGED') return 'lost';
  if (s === 'CREATED' || s === 'AWB_PENDING' || s === 'AWB_GENERATED') return 'booked';
  return 'onTheWay';
}

const BUCKET_EN = {
  booked: 'Booked',
  onTheWay: 'On the way',
  delivered: 'Delivered',
  returned: 'Returned',
  lost: 'Lost or damaged',
} as const;

/**
 * One cell, quoted. A value starting = + - @ is prefixed with ' so a
 * spreadsheet never runs it as a formula (a product or ref typed by a
 * person can start with anything).
 */
function cell(v: string | number | null): string {
  let s = v === null ? '' : String(v);
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export const CSV_HEADER = [
  'Booked date',
  'Order',
  'Client ref',
  'AWB',
  'Courier',
  'SKU',
  'Product',
  'Variant',
  'Qty',
  'Unit price (INR)',
  'Amount (INR)',
  'Order COD (INR)',
  'Payment',
  'Status',
  'Delivered date',
] as const;

/** The CSV text: English headers, Excel-friendly (BOM, CRLF). */
export function salesCsv(rows: ReadonlyArray<SalesBySkuRow>): string {
  const lines = rows.map((r) =>
    [
      istDdMmYyyy(r.bookedAt),
      r.orderNumber,
      r.sellerOrderRef,
      r.awbNumber,
      r.courier,
      r.skuCode,
      r.productName,
      r.variantLabel,
      r.quantity,
      r.unitPriceInr,
      r.lineAmountInr,
      r.orderCodInr,
      r.paymentMode,
      BUCKET_EN[statusBucket(r.shipmentStatus)],
      istDdMmYyyy(r.deliveredAt),
    ]
      .map(cell)
      .join(','),
  );
  return '\uFEFF' + [CSV_HEADER.map(cell).join(','), ...lines].join('\r\n');
}

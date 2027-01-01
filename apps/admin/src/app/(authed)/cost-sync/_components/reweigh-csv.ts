import type { ReweighRow } from '@/lib/ops-hooks';
import { cell, textCell } from '@/app/(authed)/warehouse/rto/_components/returns-list';

const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });

/** In English whatever the page's language: Delhivery's desk reads it. */
const HEAD = [
  '#',
  'Waybill',
  'Order',
  'Type',
  'Booked weight (g)',
  'Charged weight (g)',
  'Charge before (INR)',
  'Charge after (INR)',
  'Extra charged (INR)',
  'Date',
];

export function reweighCsv(rows: readonly ReweighRow[]): string {
  const lines = rows.map((r, i) =>
    [
      cell(i + 1),
      textCell(r.awbNumber),
      cell(r.orderNumber ?? ''),
      cell(r.kind === 'RETURN' ? 'Return' : 'Delivered'),
      cell(r.bookedGrams),
      cell(r.chargedGrams),
      cell(r.beforeInr),
      cell(r.afterInr),
      cell(r.extraInr),
      cell(DAY.format(new Date(r.at))),
    ].join(','),
  );
  return [HEAD.map(cell).join(','), ...lines].join('\r\n') + '\r\n';
}

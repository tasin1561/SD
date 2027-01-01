import type { AwaitingRtoRow } from '@/lib/api-hooks';

const DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The warehouse's day (India) the courier handed the parcel back; '' if unknown. */
export function handedBackDay(row: Pick<AwaitingRtoRow, 'returnedAt'>): string {
  return row.returnedAt === null ? '' : DAY.format(new Date(row.returnedAt));
}

/** Both ends included; an empty end is open. A row with no date shows only unfiltered. */
export function inHandedBackRange(
  row: Pick<AwaitingRtoRow, 'returnedAt'>,
  range: { readonly from: string; readonly to: string },
): boolean {
  if (range.from === '' && range.to === '') return true;
  const day = handedBackDay(row);
  if (day === '') return false;
  return (range.from === '' || day >= range.from) && (range.to === '' || day <= range.to);
}

export function cell(value: string | number): string {
  let s = String(value);
  // A cell starting with one of these runs as a formula in a spreadsheet.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

/** A waybill is digits: written plainly a spreadsheet shows 3.80611E+13. */
export function textCell(value: string): string {
  return /^[A-Za-z0-9-]+$/.test(value) ? `"=""${value}"""` : cell(value);
}

/**
 * The paper version of "At our door": one line per parcel with an empty
 * "Found" box, to be taken round the shelves and ticked by hand.
 */
export function returnsCsv(rows: readonly AwaitingRtoRow[], head: readonly string[]): string {
  const lines = rows.map((r, i) =>
    [
      i + 1,
      '',
      null,
      r.orderNumber ?? '',
      r.sellerName ?? '',
      r.courierCode,
      r.itemCount,
      handedBackDay(r),
      Math.floor(r.waitingHours / 24),
      '',
    ]
      .map((v) => (v === null ? textCell(r.awbNumber ?? r.shipmentNumber) : cell(v)))
      .join(','),
  );
  return [head.map(cell).join(','), ...lines].join('\r\n') + '\r\n';
}

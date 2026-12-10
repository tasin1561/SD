/**
 * Times shown to a person are in THEIR time zone (owner, 2026-12-10).
 *
 * Timestamps are stored and sent in UTC (database rule 3). Several client
 * screens printed that UTC straight off `toISOString()`, so an order a
 * Dhaka client placed at 14:37 read "08:37". These read the browser's own
 * zone instead. The pages that use them render their dates from data
 * fetched in the browser, so there is no server render to disagree with.
 */

const pad = (n: number): string => String(n).padStart(2, '0');

/** `2026-12-10 14:37`, local. The compact stamp the tables already used. */
export function localStamp(iso: string | number | Date): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** `10 Dec, 14:37`, local; Bangla month names in Bangla, digits stay 0-9. */
export function localDayTime(iso: string | number | Date, locale: string): string {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD-u-nu-latn' : 'en-US', {
    day: 'numeric',
    month: 'short',
  }).formatToParts(d);
  const day = parts.find((p) => p.type === 'day')?.value ?? '';
  const month = parts.find((p) => p.type === 'month')?.value ?? '';
  return `${day} ${month}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

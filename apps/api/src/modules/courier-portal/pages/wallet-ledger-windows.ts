/**
 * The wallet ledger is fetched in PIECES (3 Dec 2026).
 *
 * Delhivery's /v2 export answers a 90-day request with HTTP 500 after
 * ~16 s and no file — measured live on 3 Dec 2026 against 34,387
 * transactions — while 30 days (13,520) comes back in 6.6 s. The importer
 * stores each movement once and nets every parcel from the stored ledger,
 * never from one file, so the same 90 days read as three side-by-side
 * files lands exactly where one file would have.
 *
 * The windows TILE their own "Last 90 Days" preset — on 3 Dec that is
 * 5 Sep – 3 Dec, today and the 89 days before it — so the three files'
 * debit sum can still be held against the 90-day total their page states.
 * Contiguous and non-overlapping, because the importer judges a stored
 * row "missing" only within one file's own span: an overlap would be
 * harmless, a gap would hide a missing row.
 */
export interface LedgerWindow {
  /** First day, IST, YYYY-MM-DD — their `start` parameter. */
  readonly start: string;
  /** Last day, IST, YYYY-MM-DD — their `end` parameter. */
  readonly end: string;
}

/** The whole span, as their preset counts it: today and the 89 days before. */
export const LEDGER_TOTAL_DAYS = 90;
/** One file's span. 30 days was 13,520 rows and 6.6 s on 3 Dec 2026. */
export const LEDGER_PIECE_DAYS = 30;

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;

/** `now` as an IST calendar day, at UTC midnight so day arithmetic is exact. */
function istDay(now: Date): number {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  return Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
}

const iso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** The windows, OLDEST FIRST — the order they must be imported in. */
export function ledgerWindows(
  now: Date,
  totalDays: number = LEDGER_TOTAL_DAYS,
  pieceDays: number = LEDGER_PIECE_DAYS,
): LedgerWindow[] {
  const last = istDay(now);
  const first = last - (totalDays - 1) * DAY_MS;
  const out: LedgerWindow[] = [];
  for (let start = first; start <= last; start += pieceDays * DAY_MS) {
    const end = Math.min(start + (pieceDays - 1) * DAY_MS, last);
    out.push({ start: iso(start), end: iso(end) });
  }
  return out;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const SHOWN =
  /(\d{1,2})\s+([a-z]{3,9})\.?\s+(\d{4})\s*[-–]\s*(\d{1,2})\s+([a-z]{3,9})\.?\s+(\d{4})/i;

function dayOf(d: string, m: string, y: string): string | null {
  const month = MONTHS.indexOf(m.slice(0, 3).toLowerCase());
  if (month < 0) return null;
  return `${y}-${String(month + 1).padStart(2, '0')}-${d.padStart(2, '0')}`;
}

/**
 * Whether the range their page SHOWS ("4 Nov 2026 - 3 Dec 2026", "5 Sept
 * 2026 - …") is the window we asked for in its address. The address is
 * only a request; the label is what the page — and so the export — used.
 */
export function shownRangeIs(label: string, w: LedgerWindow): boolean {
  const m = SHOWN.exec(label);
  if (m === null) return false;
  const [, d1 = '', m1 = '', y1 = '', d2 = '', m2 = '', y2 = ''] = m;
  return dayOf(d1, m1, y1) === w.start && dayOf(d2, m2, y2) === w.end;
}

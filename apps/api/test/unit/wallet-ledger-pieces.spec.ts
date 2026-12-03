import {
  ledgerWindows,
  shownRangeIs,
} from '../../src/modules/courier-portal/pages/wallet-ledger-windows';
import { mergeImportResults } from '../../src/modules/courier-portal/services/wallet-import-merge';
import type { WalletImportResult } from '../../src/modules/wallet-ledger/services/wallet-import.service';

/**
 * The wallet ledger in pieces (3 Dec 2026): Delhivery's /v2 export fails a
 * 90-day request (HTTP 500 after ~16 s, 34,387 rows) and serves 30 days
 * (13,520 rows) in 6.6 s — both measured on their live page.
 */
describe('ledgerWindows', () => {
  // 11:00 IST on 3 Dec 2026.
  const NOW = new Date('2026-12-03T05:30:00Z');

  it('tiles their own "Last 90 Days" (5 Sep – 3 Dec) in three side-by-side windows, oldest first', () => {
    expect(ledgerWindows(NOW)).toEqual([
      { start: '2026-09-05', end: '2026-10-04' },
      { start: '2026-10-05', end: '2026-11-03' },
      { start: '2026-11-04', end: '2026-12-03' },
    ]);
  });

  it('leaves no gap and no overlap — a gap would hide a missing row', () => {
    const w = ledgerWindows(NOW);
    for (let i = 1; i < w.length; i += 1) {
      const prevEnd = new Date(`${w[i - 1]!.end}T00:00:00Z`).getTime();
      expect(new Date(`${w[i]!.start}T00:00:00Z`).getTime() - prevEnd).toBe(86_400_000);
    }
  });

  it('counts days in IST: 00:30 IST is already the next day', () => {
    // 19:00 UTC on 2 Dec is 00:30 IST on 3 Dec.
    expect(ledgerWindows(new Date('2026-12-02T19:00:00Z')).at(-1)?.end).toBe('2026-12-03');
  });

  it('a span that does not divide evenly ends on today', () => {
    expect(ledgerWindows(NOW, 45, 30)).toEqual([
      { start: '2026-10-20', end: '2026-11-18' },
      { start: '2026-11-19', end: '2026-12-03' },
    ]);
  });
});

describe('shownRangeIs — the label their page shows, against the window we asked for', () => {
  const w = { start: '2026-11-04', end: '2026-12-03' };

  it('matches their label, including the four-letter "Sept"', () => {
    expect(shownRangeIs('4 Nov 2026 - 3 Dec 2026', w)).toBe(true);
    expect(shownRangeIs('4 Nov 2026 - 3 Dec 2026 Clear filters', w)).toBe(true);
    expect(
      shownRangeIs('5 Sept 2026 - 4 Oct 2026', { start: '2026-09-05', end: '2026-10-04' }),
    ).toBe(true);
  });

  it('refuses any other range — the address is a request, the label is what the export uses', () => {
    expect(shownRangeIs('26 Nov 2026 - 3 Dec 2026', w)).toBe(false);
    expect(shownRangeIs('', w)).toBe(false);
    expect(shownRangeIs('Date Range', w)).toBe(false);
  });
});

function result(over: Partial<WalletImportResult>): WalletImportResult {
  return {
    rowsRead: 0,
    rowsSkipped: 0,
    awbsInFile: 0,
    costsCleared: 0,
    forwardWritten: 0,
    rtoWritten: 0,
    unchanged: 0,
    revised: 0,
    unknownAwbs: 0,
    sumInr: '0.00',
    statedTotalInr: '0.00',
    totalsAgree: true,
    periodFrom: null,
    periodTo: null,
    dryRun: false,
    writes: [],
    writesTruncated: 0,
    txnsNew: 0,
    txnsAlreadyHeld: 0,
    txnsMutated: 0,
    mutated: [],
    adjustments: 0,
    adjustmentsNetInr: '0.00',
    impliedClosingInr: null,
    txnsMissing: 0,
    missing: [],
    incompleteHistory: 0,
    incomplete: [],
    ...over,
  };
}

describe('mergeImportResults — one night, read as several files', () => {
  it('adds rows, writes and money; the debit sum is the whole span’s, to the paisa', () => {
    const m = mergeImportResults([
      result({
        rowsRead: 10_000,
        forwardWritten: 5,
        sumInr: '400000.10',
        statedTotalInr: '400000.10',
      }),
      result({
        rowsRead: 10_867,
        forwardWritten: 7,
        sumInr: '642612.57',
        statedTotalInr: '642612.57',
      }),
      result({ rowsRead: 13_520, rtoWritten: 2, sumInr: '739853.80', statedTotalInr: '739853.80' }),
    ]);
    expect(m.rowsRead).toBe(34_387);
    expect(m.forwardWritten).toBe(12);
    expect(m.rtoWritten).toBe(2);
    expect(m.sumInr).toBe('1782466.47');
    expect(m.statedTotalInr).toBe('1782466.47');
  });

  it('spans the first file’s start to the last file’s end, and closes on the last file', () => {
    const m = mergeImportResults([
      result({
        periodFrom: '2026-09-04T18:31:00Z',
        periodTo: '2026-10-04T18:00:00Z',
        impliedClosingInr: '1.00',
      }),
      result({
        periodFrom: '2026-11-03T18:35:06Z',
        periodTo: '2026-12-03T05:38:37Z',
        impliedClosingInr: '7028.25',
      }),
    ]);
    expect(m.periodFrom).toBe('2026-09-04T18:31:00Z');
    expect(m.periodTo).toBe('2026-12-03T05:38:37Z');
    expect(m.impliedClosingInr).toBe('7028.25');
  });

  it('agrees only if every file agreed; one unknown makes it unknown, one disagreement false', () => {
    expect(mergeImportResults([result({}), result({})]).totalsAgree).toBe(true);
    expect(mergeImportResults([result({}), result({ totalsAgree: null })]).totalsAgree).toBeNull();
    expect(
      mergeImportResults([result({ totalsAgree: null }), result({ totalsAgree: false })])
        .totalsAgree,
    ).toBe(false);
    expect(
      mergeImportResults([result({}), result({ statedTotalInr: null })]).statedTotalInr,
    ).toBeNull();
  });

  it('a parcel short in two files is one parcel, judged by the later file', () => {
    const m = mergeImportResults([
      result({ incompleteHistory: 1, incomplete: [{ awbNumber: 'A', netInr: '-1.37' }] }),
      result({
        incompleteHistory: 2,
        incomplete: [
          { awbNumber: 'A', netInr: '-0.50' },
          { awbNumber: 'B', netInr: '-2.00' },
        ],
      }),
    ]);
    expect(m.incompleteHistory).toBe(2);
    expect(m.incomplete).toEqual([
      { awbNumber: 'A', netInr: '-0.50' },
      { awbNumber: 'B', netInr: '-2.00' },
    ]);
  });

  it('one file is passed through untouched', () => {
    const only = result({ rowsRead: 3_568 });
    expect(mergeImportResults([only])).toBe(only);
  });
});

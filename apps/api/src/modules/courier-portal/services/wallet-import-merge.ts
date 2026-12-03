import type {
  IncompleteParcel,
  WalletImportResult,
} from '../../wallet-ledger/services/wallet-import.service';

/** As many detail rows as one import keeps (`WRITE_DETAIL_CAP`). */
const DETAIL_CAP = 100;

const paise = (inr: string): number => Math.round(Number(inr) * 100);
const inr = (p: number): string => (p / 100).toFixed(2);

/**
 * One night's reading, from the files it was fetched as.
 *
 * The ledger now comes as several side-by-side files (see
 * `wallet-ledger-windows.ts`), each imported in turn, oldest first. The
 * night still reports — and the reconcile still compares — ONE reading:
 *
 * - counts and money ADD (rows, writes, the debit sum the reconcile holds
 *   against their page). A parcel written by one file and revised by the
 *   next counts in both: those are writes that happened;
 * - the period is the first file's start to the last file's end;
 * - the totals agree only if every file's did; unknown if any could not say;
 * - the closing balance is the LAST file's, the latest point read;
 * - parcels still short (`incomplete`) are judged by the LAST file that
 *   named them, since each later import nets from everything stored so far.
 *
 * Pure, so it is tested without a database.
 */
export function mergeImportResults(results: readonly WalletImportResult[]): WalletImportResult {
  const first = results[0];
  const last = results[results.length - 1];
  if (first === undefined || last === undefined) {
    throw new Error('mergeImportResults: no import results');
  }
  if (results.length === 1) return first;
  const sum = (f: (r: WalletImportResult) => number): number =>
    results.reduce((n, r) => n + f(r), 0);
  const capped = <T>(lists: readonly (readonly T[])[]): { list: T[]; over: number } => {
    const all = lists.flat();
    return { list: all.slice(0, DETAIL_CAP), over: Math.max(0, all.length - DETAIL_CAP) };
  };

  const stated = results.map((r) => r.statedTotalInr);
  const agrees = results.map((r) => r.totalsAgree);
  const froms = results.map((r) => r.periodFrom).filter((d): d is string => d !== null);
  const tos = results.map((r) => r.periodTo).filter((d): d is string => d !== null);

  const short = new Map<string, IncompleteParcel>();
  for (const r of results) for (const p of r.incomplete) short.set(p.awbNumber, p);
  const anyListCut = results.some((r) => r.incomplete.length < r.incompleteHistory);

  const writes = capped(results.map((r) => r.writes));

  return {
    rowsRead: sum((r) => r.rowsRead),
    rowsSkipped: sum((r) => r.rowsSkipped),
    awbsInFile: sum((r) => r.awbsInFile),
    costsCleared: sum((r) => r.costsCleared),
    forwardWritten: sum((r) => r.forwardWritten),
    rtoWritten: sum((r) => r.rtoWritten),
    unchanged: sum((r) => r.unchanged),
    revised: sum((r) => r.revised),
    unknownAwbs: sum((r) => r.unknownAwbs),
    sumInr: inr(sum((r) => paise(r.sumInr))),
    statedTotalInr: stated.some((s) => s === null)
      ? null
      : inr(stated.reduce((n: number, s) => n + paise(s ?? '0'), 0)),
    totalsAgree: agrees.some((a) => a === false)
      ? false
      : agrees.some((a) => a === null)
        ? null
        : true,
    periodFrom: froms.length === 0 ? null : froms.reduce((a, b) => (a < b ? a : b)),
    periodTo: tos.length === 0 ? null : tos.reduce((a, b) => (a > b ? a : b)),
    dryRun: first.dryRun,
    writes: writes.list,
    writesTruncated: sum((r) => r.writesTruncated) + writes.over,
    txnsNew: sum((r) => r.txnsNew),
    txnsAlreadyHeld: sum((r) => r.txnsAlreadyHeld),
    txnsMutated: sum((r) => r.txnsMutated),
    mutated: capped(results.map((r) => r.mutated)).list,
    adjustments: sum((r) => r.adjustments),
    adjustmentsNetInr: inr(sum((r) => paise(r.adjustmentsNetInr))),
    impliedClosingInr: last.impliedClosingInr,
    txnsMissing: sum((r) => r.txnsMissing),
    missing: capped(results.map((r) => r.missing)).list,
    // Unique parcels when every list was whole; otherwise the lists were
    // cut and the files' own counts are the honest upper bound.
    incompleteHistory: anyListCut ? sum((r) => r.incompleteHistory) : short.size,
    incomplete: [...short.values()].slice(0, DETAIL_CAP),
  };
}

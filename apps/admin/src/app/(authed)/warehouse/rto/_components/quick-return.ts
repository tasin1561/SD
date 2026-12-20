import type { RtoShipmentItem } from '@skydrop/api-client';
import type { MessageKey } from '@/i18n/catalog';

/**
 * One-tap returns (owner, 2026-12-20: "make the return more easy",
 * "too many selections").
 *
 * The lines nobody has decided are treated as GOOD → back in stock, which
 * is what an unopened COD refusal is. These helpers say what finishing a
 * return will do on that reading, so the button label and the confirm
 * (shown only when something leaves sale) agree with what is sent.
 */
export function asGood(items: ReadonlyArray<RtoShipmentItem>): RtoShipmentItem[] {
  return items.map((it) =>
    it.rtoCondition !== null && it.rtoDisposition !== null
      ? it
      : { ...it, rtoCondition: 'GOOD', rtoDisposition: 'RESTOCK', rtoInspections: [] },
  );
}

/** "All good — finish" / "Finish — the rest are good" / "Finish". */
export function finishLabelKey(items: ReadonlyArray<RtoShipmentItem>): MessageKey {
  const open = items.filter((it) => it.rtoCondition === null || it.rtoDisposition === null).length;
  if (open === 0) return 'warehouseRtoRtoStation.finishReturn';
  if (open === items.length) return 'warehouseRtoRtoStation.allGoodFinish';
  return 'warehouseRtoRtoStation.finishRestGood';
}

const KEY = 'skydrop.rto.quick-finish';

/** This device's "Scan = all good & finish" switch. Off when unreadable. */
export function readQuickFinish(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function writeQuickFinish(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(KEY, '1');
    else window.localStorage.removeItem(KEY);
  } catch {
    // Remembering is a convenience; the switch still works for this visit.
  }
}

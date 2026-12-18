/**
 * Where a Shiprocket parcel stands with respect to its PICKUP, read from
 * the status Shiprocket itself shows for it.
 *
 * ── WHY THIS EXISTS (2026-12-05) ─────────────────────────────────────
 * Shiprocket books a pickup only for a parcel still "Ready to ship".
 * Our daily request re-sent every parcel WE still held as AWB-generated,
 * which included parcels Shiprocket had already scheduled, sent a pickup
 * agent for, or cancelled — and every one of those came back
 * "Invalid Status for pickup generation". The screen said "9 failed",
 * which hid the three facts that mattered: most were harmless repeats,
 * one pickup had been cancelled outright, and Blue Dart had been "out
 * for pickup" for five days without coming.
 *
 * So each parcel's status is read before it is asked for, and sorted
 * into one of these:
 *
 * - BOOKABLE        still waiting for a pickup: ask for one.
 * - ALREADY_BOOKED  a pickup is scheduled or an agent is on the way:
 *                   asking again is refused, so do not.
 * - NEEDS_REBOOK    the pickup was cancelled or failed at their end:
 *                   asking again is refused too, and nobody is coming,
 *                   so a person has to rebook the parcel.
 * - COLLECTED       the courier has it: nothing to ask for.
 * - UNKNOWN         status unreadable: ask anyway — the old behaviour,
 *                   and the courier's own answer is still recorded.
 */
export type ShiprocketPickupStanding =
  | 'BOOKABLE'
  | 'ALREADY_BOOKED'
  | 'NEEDS_REBOOK'
  | 'COLLECTED'
  | 'UNKNOWN';

/**
 * Their numeric shipment status codes, for a response that carries a
 * number rather than a label. Only the codes that decide a pickup are
 * listed; anything else falls through to UNKNOWN.
 */
const CODE_LABELS: Readonly<Record<number, string>> = {
  1: 'AWB ASSIGNED',
  3: 'PICKUP GENERATED',
  4: 'PICKUP QUEUED',
  5: 'MANIFEST GENERATED',
  6: 'SHIPPED',
  7: 'DELIVERED',
  8: 'CANCELED',
  9: 'RTO INITIATED',
  10: 'RTO DELIVERED',
  13: 'PICKUP ERROR',
  15: 'PICKUP RESCHEDULED',
  16: 'CANCELLATION REQUESTED',
  17: 'OUT FOR DELIVERY',
  18: 'IN TRANSIT',
  19: 'OUT FOR PICKUP',
  20: 'PICKUP EXCEPTION',
  42: 'PICKED UP',
  52: 'SHIPMENT BOOKED',
};

/** A label as Shiprocket's panel prints it, whatever shape it came in. */
export function shiprocketStatusLabel(raw: unknown): string | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return CODE_LABELS[raw] ?? null;
  if (typeof raw !== 'string') return null;
  const label = raw.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
  return label === '' ? null : label;
}

export function shiprocketPickupStanding(label: string | null): ShiprocketPickupStanding {
  if (label === null) return 'UNKNOWN';
  const s = label.toUpperCase();
  // Order matters: "PICKUP EXCEPTION" and "CANCELLATION REQUESTED" must
  // not be read as "a pickup exists".
  if (s.includes('CANCEL') || s.includes('PICKUP EXCEPTION') || s.includes('PICKUP ERROR')) {
    return 'NEEDS_REBOOK';
  }
  if (
    s.includes('OUT FOR PICKUP') ||
    s.includes('PICKUP SCHEDULED') ||
    s.includes('PICKUP GENERATED') ||
    s.includes('PICKUP QUEUED') ||
    s.includes('PICKUP RESCHEDULED') ||
    s.includes('MANIFEST GENERATED')
  ) {
    return 'ALREADY_BOOKED';
  }
  if (
    s.includes('PICKED UP') ||
    s.includes('SHIPPED') ||
    s.includes('IN TRANSIT') ||
    s.includes('DELIVER') ||
    s.includes('RTO') ||
    s.includes('LOST') ||
    s.includes('DAMAGED') ||
    // Printed by their tracking answer for parcels long past pickup
    // (2026-12-18), now that it is read when the details code is unknown.
    s.includes('DESTINATION HUB') ||
    s.includes('MISROUTED') ||
    s.includes('DESTROYED') ||
    s.includes('UNTRACEABLE') ||
    /\bNDR\b/.test(s)
  ) {
    return 'COLLECTED';
  }
  if (
    s === 'NEW' ||
    s.includes('READY TO SHIP') ||
    s.includes('AWB ASSIGNED') ||
    s.includes('SHIPMENT BOOKED') ||
    s.includes('INVOICED') ||
    s.includes('LABEL GENERATED')
  ) {
    return 'BOOKABLE';
  }
  return 'UNKNOWN';
}

import type { Prisma } from '@skydrop/db';

/** One stored Delhivery wallet row, as the reweigh rule needs it. */
export interface ReweighTxn {
  readonly kind: 'DEBIT' | 'CREDIT';
  readonly shipmentStatus: string | null;
  readonly amountInr: Prisma.Decimal;
  readonly occurredAt: Date;
  /** Their Description JSON; `cgm` is the weight the row was priced on. */
  readonly detail: unknown;
}

export interface Reweigh {
  readonly kind: 'RETURN' | 'DELIVERY';
  readonly bookedGrams: number;
  readonly chargedGrams: number;
  readonly beforeInr: Prisma.Decimal;
  readonly afterInr: Prisma.Decimal;
  readonly extraInr: Prisma.Decimal;
  readonly at: Date;
}

const norm = (s: string | null): string => (s ?? '').trim().toLowerCase();

function gramsOf(detail: unknown): number | null {
  const v =
    detail !== null && typeof detail === 'object'
      ? (detail as Record<string, unknown>)['cgm']
      : null;
  const n = typeof v === 'number' ? v : Number.NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * What a HEAVIER weight found at the end added to one parcel's charge, or
 * null when it added nothing that can be proved.
 *
 * Delhivery re-weighs at the end of the journey: it refunds the charge in
 * force and takes a new one, on rows marked RTO / DTO (came back) or
 * Delivered. So the extra is that last charge less the one it replaced.
 *
 * A RETURN is compared only with the return charge before it, the "In
 * Transit" one. Where that row is absent the charge replaced was the
 * DELIVERY charge, and the difference would mix the change of price list
 * with the change of weight: not a figure to put in front of a courier, so
 * it is left out.
 */
export function reweighOf(txns: readonly ReweighTxn[]): Reweigh | null {
  const debits = txns
    .filter((t) => t.kind === 'DEBIT')
    .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
  const last = debits.at(-1);
  if (last === undefined) return null;
  const ended = norm(last.shipmentStatus);
  const isReturn = ended === 'rto' || ended === 'dto';
  if (!isReturn && ended !== 'delivered') return null;
  // The charge in force before the re-weigh: a second re-weigh replaces
  // the first, and the parcel was booked at the weight before either.
  const before = debits.filter((t) => {
    const s = norm(t.shipmentStatus);
    return isReturn ? s === 'in transit' : s !== ended;
  });
  const base = before.at(-1);
  if (base === undefined) return null;
  // A parcel priced as a return and then delivered after all: two price
  // lists again, so the difference is not about weight.
  if (!isReturn && norm(base.shipmentStatus) === 'in transit') return null;
  const bookedGrams = gramsOf(base.detail);
  const chargedGrams = gramsOf(last.detail);
  if (bookedGrams === null || chargedGrams === null || chargedGrams <= bookedGrams) return null;
  const extraInr = last.amountInr.sub(base.amountInr);
  if (!extraInr.isPositive() || extraInr.isZero()) return null;
  return {
    kind: isReturn ? 'RETURN' : 'DELIVERY',
    bookedGrams,
    chargedGrams,
    beforeInr: base.amountInr,
    afterInr: last.amountInr,
    extraInr,
    at: last.occurredAt,
  };
}

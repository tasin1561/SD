/**
 * What a Shiprocket booking says the order is worth.
 *
 * ── WHY THIS EXISTS (owner, 5 Dec 2026) ──────────────────────────────
 * For a COD order Shiprocket tells the courier to collect the ORDER
 * TOTAL — `sub_total` and the items' `selling_price`. We sent the
 * DECLARED VALUE there, so a parcel whose COD was ₹1,000 went out with
 * Shadowfax asked to collect ₹1,400, while our own label printed ₹1,000.
 * Every live Skydrop Shiprocket booking checked that day disagreed.
 *
 * So for COD the total IS the COD amount, and the item prices are scaled
 * to it, in proportion to what each line is worth, so no line reads
 * differently from the whole. Prepaid is unchanged: nothing is collected,
 * and the declared value is the parcel's worth on the paperwork.
 *
 * Pure, so the rule is pinned by a test and not by a live parcel.
 */
export interface ShiprocketMoneyInput {
  readonly codAmountInr: string | null;
  readonly declaredValueInr: string;
  readonly items: ReadonlyArray<{ readonly quantity: number; readonly unitPriceInr: number }>;
}

export interface ShiprocketMoney {
  readonly subTotalInr: number;
  /** One unit price per item, in the same order as the input. */
  readonly unitPricesInr: readonly number[];
}

const paise = (inr: number): number => Math.round(inr * 100);

export function shiprocketOrderMoney(input: ShiprocketMoneyInput): ShiprocketMoney {
  const prices = input.items.map((i) => i.unitPriceInr);
  if (input.codAmountInr === null) {
    return { subTotalInr: Number(input.declaredValueInr), unitPricesInr: prices };
  }

  const cod = paise(Number(input.codAmountInr));
  const units = input.items.map((i) => Math.max(1, i.quantity));
  const lineWorth = input.items.map((i, k) => paise(i.unitPriceInr) * (units[k] ?? 1));
  const worth = lineWorth.reduce((a, b) => a + b, 0);
  const totalUnits = units.reduce((a, b) => a + b, 0);

  // Each line's share of the COD: by its worth, or by its units when no
  // line carries a price.
  const share = (k: number): number =>
    worth > 0
      ? ((lineWorth[k] ?? 0) / worth) * cod
      : ((units[k] ?? 1) / Math.max(1, totalUnits)) * cod;

  const unitPricesInr = input.items.map((_, k) => Math.round(share(k) / (units[k] ?? 1)) / 100);
  return { subTotalInr: cod / 100, unitPricesInr };
}

import type { CatalogReadService } from '../../catalog-read/services/catalog-read.service';
import type { CoercedOrderGroup, CoercedOrderLine } from './order-csv-parser.service';

/**
 * Several products in ONE SKU cell (owner, 2026-12-12).
 *
 * Clients write a two-product order as one row: `Blue Tea, Coffee` in the
 * SKU column, quantity 1. The importer read that as one SKU, found no
 * such product, and the row sat in the waiting queue with nothing anyone
 * could type into "Change to" to fix it. A cell now means:
 *
 * 1. ITSELF, when it is a SKU of this client. That rule is first because
 *    real SKUs contain commas: "Food supplement(NSG), Food Supplement(VFM)"
 *    is one product in this client's catalogue.
 * 2. Otherwise its comma-separated parts, when EVERY part is a SKU. Each
 *    part becomes a line of the same order with the row's quantity — one
 *    of each, as a person reads `Blue Tea, Coffee ×1`. A part named twice
 *    is that product twice.
 * 3. Otherwise nothing: the cell is refused by name as before, so a typo
 *    in one part is never silently dropped from the parcel.
 *
 * A part may carry its own count, `Blue Tea x2, Coffee` (x, X, × or *):
 * that product the row's quantity times two. This is what the waiting
 * queue's product picker writes, so a row fixed there says exactly what
 * the order form would place (2026-12-12). A part that is itself a SKU
 * is never read as a count, so a SKU ending in "x2" stays that SKU.
 *
 * The unit price of a combined cell cannot be split, so expanded lines
 * carry none; it is a readback figure only (ORD-9b), never the COD.
 */

/** The parts of a cell, trimmed, blanks dropped. */
export function skuCellParts(cell: string): string[] {
  return cell
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p !== '');
}

const COUNTED = /^(.*?)\s*[xX×*]\s*(\d{1,4})$/;

/** `Blue Tea x2` → the SKU and its count; null when there is no count. */
function counted(part: string): { sku: string; times: number } | null {
  const m = COUNTED.exec(part);
  if (m === null || m[1] === undefined || m[2] === undefined) return null;
  const sku = m[1].trim();
  const times = Number(m[2]);
  return sku === '' || times < 1 ? null : { sku, times };
}

/** Every SKU worth looking up for these cells: each cell whole, its parts, and their counted bases. */
export function skuLookupKeys(cells: Iterable<string>): string[] {
  const keys = new Set<string>();
  for (const raw of cells) {
    const cell = raw.trim();
    if (cell === '') continue;
    keys.add(cell);
    for (const p of skuCellParts(cell)) {
      keys.add(p);
      const c = counted(p);
      if (c !== null) keys.add(c.sku);
    }
  }
  return [...keys];
}

/**
 * What one cell names, as SKU → how many times it is named; null when the
 * cell is neither a SKU nor a list of SKUs.
 */
export function resolveSkuCell(
  raw: string,
  known: ReadonlySet<string>,
): Map<string, number> | null {
  const cell = raw.trim();
  if (cell === '') return null;
  if (known.has(cell)) return new Map([[cell, 1]]);
  const out = new Map<string, number>();
  for (const p of skuCellParts(cell)) {
    const c = known.has(p) ? { sku: p, times: 1 } : counted(p);
    if (c === null || !known.has(c.sku)) return null;
    out.set(c.sku, (out.get(c.sku) ?? 0) + c.times);
  }
  return out.size === 0 ? null : out;
}

/** A line whose cell lists several SKUs, as one line per SKU. */
export function expandLine(line: CoercedOrderLine, known: ReadonlySet<string>): CoercedOrderLine[] {
  const named = resolveSkuCell(line.productSku, known);
  if (named === null || (named.size === 1 && named.has(line.productSku.trim()))) return [line];
  return [...named].map(([sku, times]) => ({ productSku: sku, quantity: line.quantity * times }));
}

/** Every group with its multi-SKU cells expanded into lines. */
export async function expandGroups(
  groups: readonly CoercedOrderGroup[],
  lookup: (skus: readonly string[]) => Promise<ReadonlySet<string>>,
): Promise<CoercedOrderGroup[]> {
  const cells = groups.flatMap((g) => g.lines.map((l) => l.productSku));
  if (!cells.some((c) => c.includes(',') || COUNTED.test(c.trim()))) return [...groups];
  const known = await lookup(skuLookupKeys(cells));
  return groups.map((g) => ({ ...g, lines: g.lines.flatMap((l) => expandLine(l, known)) }));
}

/** Which of these strings are SKUs of this client, read through the catalogue (MUST 13). */
export async function knownSkus(
  catalog: Pick<CatalogReadService, 'getVariantBySku'>,
  sellerId: string,
  skus: readonly string[],
): Promise<ReadonlySet<string>> {
  const found = new Set<string>();
  for (let i = 0; i < skus.length; i += 8) {
    const slice = skus.slice(i, i + 8);
    const hits = await Promise.all(
      slice.map(async (s) => ((await catalog.getVariantBySku(sellerId, s)) === null ? null : s)),
    );
    for (const h of hits) if (h !== null) found.add(h);
  }
  return found;
}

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

/** Every SKU worth looking up for these cells: each cell whole and its parts. */
export function skuLookupKeys(cells: Iterable<string>): string[] {
  const keys = new Set<string>();
  for (const raw of cells) {
    const cell = raw.trim();
    if (cell === '') continue;
    keys.add(cell);
    for (const p of skuCellParts(cell)) keys.add(p);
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
  const parts = skuCellParts(cell);
  if (parts.length < 2 || !parts.every((p) => known.has(p))) return null;
  const out = new Map<string, number>();
  for (const p of parts) out.set(p, (out.get(p) ?? 0) + 1);
  return out;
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
  if (!cells.some((c) => c.includes(','))) return [...groups];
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

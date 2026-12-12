'use client';

import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { useQueries } from '@tanstack/react-query';
import { useApiClient } from '@skydrop/auth/client';
import type { SellerVariantSearchHit } from '@skydrop/api-client';
import { X } from 'lucide-react';
import {
  OrderedProducts,
  ProductCatalogue,
  type PickedLine,
  type StockFigure,
} from '@/components/product-picker';
import { useStockList } from '@/lib/api-hooks';
import { useT } from '@/i18n/client';

/*
  The products of a waiting CSV row, picked the way the order form picks
  them (owner, 2026-12-12): search the catalogue, click to add, a
  quantity per product, remove with the cross. The row still stores ONE
  SKU cell, written in the form the importer reads (`sku-cell.ts` on the
  server): "Blue Tea x2, Coffee" with quantity 1, or a plain SKU and its
  quantity when there is one product. So "Import as order", the checks
  and "Fix in bulk" all read what this picker wrote with nothing new on
  the server.

  The cell the file supplied is read back into lines on open. A part the
  catalogue does not have stays listed, in red, until it is removed or
  replaced: the importer refuses the whole cell while any part is
  unknown, so a product is never dropped from the parcel unseen.
*/

const COUNTED = /^(.*?)\s*[xX×*]\s*(\d{1,4})$/;

interface CellPart {
  readonly text: string;
  readonly sku: string;
  readonly times: number;
}

function partsOf(cell: string): CellPart[] {
  return cell
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p !== '')
    .map((p) => {
      const m = COUNTED.exec(p);
      return m !== null && m[1] !== undefined && m[2] !== undefined && m[1].trim() !== ''
        ? { text: p, sku: m[1].trim(), times: Number(m[2]) }
        : { text: p, sku: p, times: 1 };
    });
}

/** The cell the importer reads, from the picked lines. */
export function composeCell(
  lines: readonly PickedLine[],
  unknown: readonly string[],
): { productSku: string; quantity: string } {
  const only = lines.length === 1 && unknown.length === 0 ? lines[0] : undefined;
  if (only !== undefined) return { productSku: only.skuCode, quantity: only.quantity };
  const parts = lines.map((l) =>
    Number(l.quantity) > 1 ? `${l.skuCode} x${l.quantity}` : l.skuCode,
  );
  return { productSku: [...parts, ...unknown].join(', '), quantity: '1' };
}

function lineFrom(hit: SellerVariantSearchHit, key: number, quantity: string): PickedLine {
  return {
    key,
    variantId: hit.id,
    skuCode: hit.skuCode,
    productName: hit.productName,
    variantLabel: hit.variantLabel,
    imageUrl: hit.primaryImageUrl,
    weightGrams: hit.effectiveWeightGrams,
    catalogueValueInr: hit.effectiveDeclaredValueInr,
    quantity,
    unitPriceInr: hit.effectiveDeclaredValueInr ?? '',
  };
}

export function RowProducts({
  cell,
  quantity,
  error,
  onChange,
}: {
  /** The SKU cell as stored (what the file said, or what was saved). */
  readonly cell: string;
  readonly quantity: string;
  readonly error?: string | undefined;
  readonly onChange: (next: { productSku: string; quantity: string }) => void;
}): ReactElement {
  const t = useT();
  const client = useApiClient();
  const stock = useStockList({ page: 1, pageSize: 100 });
  const stockByVariant = useMemo(() => {
    const m = new Map<string, StockFigure>();
    for (const r of stock.data?.items ?? []) {
      m.set(r.variantId, { available: r.qtyAvailable, inTransit: r.qtyInTransit });
    }
    return m;
  }, [stock.data]);

  // Read the stored cell back into lines: the whole cell first (a real
  // SKU may contain a comma), then each part. Every lookup is an exact
  // SKU match out of the catalogue search the order form uses.
  const parts = useMemo(() => partsOf(cell), [cell]);
  const candidates = useMemo(
    () => [...new Set([cell.trim(), ...parts.map((p) => p.sku)].filter((c) => c !== ''))],
    [cell, parts],
  );
  const lookups = useQueries({
    queries: candidates.map((c) => ({
      queryKey: ['seller-catalog', 'variant-search', c],
      queryFn: () =>
        client.request<SellerVariantSearchHit[]>(
          `/api/seller/variants?search=${encodeURIComponent(c)}&limit=20`,
        ),
      staleTime: 60_000,
    })),
  });
  const settled = lookups.every((q) => !q.isLoading);

  const [lines, setLines] = useState<readonly PickedLine[]>([]);
  const [unknown, setUnknown] = useState<readonly string[]>([]);
  const seeded = useRef(false);
  const nextKey = useRef(1);

  useEffect(() => {
    if (seeded.current || !settled) return;
    seeded.current = true;
    const exact = (sku: string): SellerVariantSearchHit | undefined => {
      const i = candidates.indexOf(sku);
      return i < 0 ? undefined : lookups[i]?.data?.find((h) => h.skuCode === sku);
    };
    const qty = Number(quantity) > 0 ? Number(quantity) : 1;
    const whole = exact(cell.trim());
    if (whole !== undefined) {
      setLines([lineFrom(whole, nextKey.current++, String(qty))]);
      return;
    }
    const picked: PickedLine[] = [];
    const missing: string[] = [];
    for (const p of parts) {
      const hit = exact(p.sku) ?? exact(p.text);
      if (hit === undefined) {
        missing.push(p.text);
        continue;
      }
      const times = hit.skuCode === p.text ? 1 : p.times;
      const existing = picked.findIndex((l) => l.variantId === hit.id);
      if (existing >= 0) {
        const prev = picked[existing] as PickedLine;
        picked[existing] = { ...prev, quantity: String(Number(prev.quantity) + qty * times) };
      } else {
        picked.push(lineFrom(hit, nextKey.current++, String(qty * times)));
      }
    }
    setLines(picked);
    setUnknown(missing);
    // Seeded once, from the row as it was opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled]);

  function commit(nextLines: readonly PickedLine[], nextUnknown: readonly string[]): void {
    setLines(nextLines);
    setUnknown(nextUnknown);
    onChange(composeCell(nextLines, nextUnknown));
  }

  return (
    <div className="pend-products" data-bad={error !== undefined ? '' : undefined}>
      <p className="pend-products__title">{t('orderPending.productsTitle')}</p>
      {error !== undefined && (
        <p className="pend-products__error" role="alert">
          {error}
        </p>
      )}
      {unknown.length > 0 && (
        <ul className="pend-products__unknown" aria-label={t('orderPending.notInCatalogue')}>
          {unknown.map((u) => (
            <li key={u}>
              <span>{t('orderPending.notInCatalogueItem', { sku: u })}</span>
              <button
                type="button"
                className="pend-products__drop"
                aria-label={t('orderPending.removeUnknown', { sku: u })}
                onClick={() =>
                  commit(
                    lines,
                    unknown.filter((x) => x !== u),
                  )
                }
              >
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!settled ? (
        <p className="pend-products__loading">{t('orderPending.readingProducts')}</p>
      ) : (
        <OrderedProducts
          lines={lines}
          stockByVariant={stockByVariant}
          onPatch={(key, patch) =>
            commit(
              lines.map((l) => (l.key === key ? { ...l, ...patch } : l)),
              unknown,
            )
          }
          onRemove={(key) =>
            commit(
              lines.filter((l) => l.key !== key),
              unknown,
            )
          }
        />
      )}
      <div className="pend-products__catalogue">
        <ProductCatalogue
          lines={lines}
          stockByVariant={stockByVariant}
          onAdd={(hit) => {
            if (lines.some((l) => l.variantId === hit.id)) return;
            commit([...lines, lineFrom(hit, nextKey.current++, '1')], unknown);
          }}
        />
      </div>
    </div>
  );
}

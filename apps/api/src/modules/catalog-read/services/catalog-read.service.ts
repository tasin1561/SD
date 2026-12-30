import { Injectable, Logger } from '@nestjs/common';
import { Prisma, ProductStatus, VariantStatus } from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { SpacesService } from '../../../infrastructure/spaces/spaces.service';
import { displayImageKey } from '../../catalog-image/image-key';

const GST_SETTING_KEY = 'pricing.gst_rate';

/** Printed at ~30pt wide; 160px keeps it sharp on a laser print without
 *  carrying a 400px thumbnail's bytes into every row of the PDF. */
const PRINT_THUMB_WIDTH_PX = 160;
/** A picking sheet runs to tens of lines, not hundreds. Past this the
 *  remaining lines print without a picture rather than holding the sheet. */
const MAX_PRINTABLE_THUMBS = 120;
/** Decoding happens in the process that serves HTTP (SCALE-1). */
const PRINTABLE_FETCH_CONCURRENCY = 6;
/** Same ceiling the image worker decodes under, and for the same reason:
 *  bytes bound what a seller may upload, not what it decodes to. */
const MAX_DECODE_PIXELS = 50_000_000;
/** Used only if the system_settings row is missing — schema seeds 18.00. */
const GST_FALLBACK = new Prisma.Decimal('18');

/**
 * A variant with every shipping/customs property resolved through the
 * inheritance chain. Frozen so a cross-module consumer (pricing, orders,
 * shipments) cannot mutate catalog state by accident.
 */
/**
 * `suggestSkus`, but a hint can never replace the refusal it decorates: any
 * failure (or a catalogue double without the method) reads as "no hint".
 */
export async function suggestSkusSafe(
  catalog: Pick<CatalogReadService, 'suggestSkus'> | Partial<CatalogReadService>,
  sellerId: string,
  typed: string,
): Promise<readonly SkuSuggestion[]> {
  try {
    return typeof catalog.suggestSkus === 'function'
      ? await catalog.suggestSkus(sellerId, typed)
      : [];
  } catch {
    return [];
  }
}

/** A real SKU the seller may have meant (see `suggestSkus`). */
export interface SkuSuggestion {
  readonly skuCode: string;
  readonly productName: string;
  readonly variantLabel: string | null;
}

/**
 * "Variant SKU "X" not found for this client — did you mean "Coffee"
 * (Elite Collagen)?" The base message is kept word for word so anything
 * matching on it still matches; the hint is only appended.
 */
export function withSkuHint(base: string, suggestions: readonly SkuSuggestion[]): string {
  if (suggestions.length === 0) return base;
  const one = (x: SkuSuggestion): string =>
    `"${x.skuCode}" (${x.productName}${x.variantLabel ? ` — ${x.variantLabel}` : ''})`;
  return suggestions.length === 1
    ? `${base} — did you mean ${one(suggestions[0] as SkuSuggestion)}?`
    : `${base} — did you mean one of: ${suggestions.map(one).join(', ')}?`;
}

export interface ResolvedVariant {
  readonly variantId: string;
  readonly productId: string;
  readonly sellerId: string;
  readonly skuCode: string;
  readonly variantLabel: string | null;
  readonly status: VariantStatus;
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly weightGrams: number | null;
  readonly lengthCm: Prisma.Decimal | null;
  readonly widthCm: Prisma.Decimal | null;
  readonly heightCm: Prisma.Decimal | null;
  readonly declaredValueInr: Prisma.Decimal | null;
  /** Always resolves: variant → system default (whole percent in Phase
   *  1A — see phase-1a-debt). */
  readonly gstRate: Prisma.Decimal;
  /**
   * Inventory-owned passthrough (Module 5). The RAW per-variant
   * `product_variants.low_stock_threshold` (NOT inheritance-resolved here —
   * the seller-default fallback is inventory's own logic). Surfaced on this
   * boundary purely so inventory can honor CLAUDE MUST #13 ("never query
   * product_variants directly outside the catalog modules"); catalog does
   * not interpret it.
   */
  readonly lowStockThreshold: number | null;
  /**
   * Order-snapshot passthroughs (Module 6, expand-by-need — see
   * phase-1a-debt "CatalogReadService expansion-by-need"). `productName`
   * is `products.name`; `imageUrl` is the primary image URL (isPrimary,
   * else lowest displayOrder) among non-deleted images, or null. Surfaced
   * here purely so OrderService can snapshot SKU display info onto
   * order_items without querying products/product_images directly
   * (CLAUDE MUST #13). Catalog does not interpret these.
   */
  readonly productName: string;
  readonly imageUrl: string | null;
}

/** RS-3 — a variant a reseller store could be given (see listResellableVariants). */
export interface ResellableVariant {
  readonly variantId: string;
  readonly productId: string;
  readonly skuCode: string;
  readonly variantLabel: string | null;
  readonly status: VariantStatus;
  readonly productName: string;
  readonly productDescription: string | null;
}

const VARIANT_SELECT = {
  id: true,
  productId: true,
  sellerId: true,
  skuCode: true,
  variantLabel: true,
  status: true,
  attributes: true,
  weightGrams: true,
  lengthCm: true,
  widthCm: true,
  heightCm: true,
  declaredValueInr: true,
  gstRate: true,
  lowStockThreshold: true,
  images: {
    where: { deletedAt: null },
    select: { url: true, isPrimary: true, displayOrder: true },
  },
  product: {
    select: {
      name: true,
      deletedAt: true,
      defaultWeightGrams: true,
      defaultLengthCm: true,
      defaultWidthCm: true,
      defaultHeightCm: true,
      defaultDeclaredValueInr: true,
    },
  },
} as const;

type VariantWithChain = Prisma.ProductVariantGetPayload<{
  select: typeof VARIANT_SELECT;
}>;

/**
 * The ONLY sanctioned cross-module entry point for reading catalog
 * variants. Other modules (orders, pricing, shipments, WMS) MUST go
 * through this service rather than querying products/variants directly,
 * so property-inheritance precedence stays defined in one place.
 *
 * Precedence (highest → lowest): variant → product → system_settings.
 * Only gstRate reaches system_settings; every other property stops at
 * the product, and a null all the way down is a validation error at the
 * point of use rather than a silent default.
 *
 * Pure read: no method writes. Returns are frozen.
 */
@Injectable()
export class CatalogReadService {
  private readonly logger = new Logger(CatalogReadService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly spaces: SpacesService,
  ) {}

  /**
   * A presigned thumbnail per variant, for showing the picture next to a
   * line a consumer already holds (an order's items, a picking list).
   *
   * This is a LIVE lookup, deliberately NOT part of the ORD-6 snapshot.
   * The snapshot's `imageUrl` column stores the canonical object URL,
   * and since the bucket went private (2026-07-28) that URL resolves for
   * nobody — every order placed since then carries a dead link. A
   * presigned URL expires in minutes, so it cannot be snapshotted
   * either; the only correct shape is to mint one at read time.
   *
   * The consequence, stated rather than discovered later: an order line
   * shows the product's CURRENT primary picture, not the one that was
   * primary the day it was ordered. The name, SKU, weight and value stay
   * snapshotted and immutable — only the photograph is live. That is the
   * right trade for a thumbnail whose job is "which of my products is
   * this"; a picture is how the seller recognises the line, and a broken
   * image tells them nothing at all.
   *
   * One query for every variant asked about, never one per line.
   */
  async thumbnailUrlsByVariant(
    variantIds: readonly string[],
  ): Promise<ReadonlyMap<string, string>> {
    const info = await this.displayInfoByVariant(variantIds);
    const out = new Map<string, string>();
    for (const [id, v] of info) if (v.thumbnailUrl !== null) out.set(id, v.thumbnailUrl);
    return out;
  }

  /**
   * The same picture, as PNG BYTES — for paper.
   *
   * A presigned URL is useless to a PDF: pdfkit embeds bytes, it does
   * not fetch. And the stored thumbnail is WEBP, which pdfkit cannot
   * embed at all, so the conversion is not optional — it is the reason
   * this method exists rather than the caller reusing the URL one.
   *
   * FAILS OPEN, per variant. A picture that cannot be fetched or decoded
   * costs that line its thumbnail and nothing else: a picking sheet that
   * refuses to print because one product photograph is corrupt is a far
   * worse outcome on a warehouse floor than a sheet with a blank square.
   *
   * Bounded twice, because this one decodes images inside the process
   * that also serves HTTP: at most `MAX_PRINTABLE_THUMBS` variants, and
   * `PRINTABLE_FETCH_CONCURRENCY` at a time. A sheet longer than the cap
   * prints its remaining lines without pictures rather than queueing
   * hundreds of decodes behind a picker standing at a printer.
   */
  async printableThumbnailsByVariant(
    variantIds: readonly string[],
  ): Promise<ReadonlyMap<string, Buffer>> {
    const ids = [...new Set(variantIds)].slice(0, MAX_PRINTABLE_THUMBS);
    const out = new Map<string, Buffer>();
    if (ids.length === 0) return out;

    const images = await this.prisma.client.productImage.findMany({
      where: { variantId: { in: ids }, deletedAt: null },
      orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }, { createdAt: 'asc' }],
      select: { variantId: true, spacesKey: true, thumbnailUrl: true },
    });

    const firstKey = new Map<string, string>();
    for (const img of images) {
      if (!firstKey.has(img.variantId)) firstKey.set(img.variantId, displayImageKey(img));
    }

    const entries = [...firstKey.entries()];
    for (let i = 0; i < entries.length; i += PRINTABLE_FETCH_CONCURRENCY) {
      await Promise.all(
        entries.slice(i, i + PRINTABLE_FETCH_CONCURRENCY).map(async ([variantId, key]) => {
          try {
            const bytes = await this.spaces.getObject(key);
            if (bytes === null) return;
            const sharp = (await import('sharp')).default;
            out.set(
              variantId,
              await sharp(bytes, { limitInputPixels: MAX_DECODE_PIXELS })
                .resize({ width: PRINT_THUMB_WIDTH_PX, withoutEnlargement: true })
                .png()
                .toBuffer(),
            );
          } catch (e) {
            this.logger.debug(
              `No printable thumbnail for variant ${variantId}: ${e instanceof Error ? e.message : String(e)}`,
            );
          }
        }),
      );
    }
    return out;
  }

  /**
   * Thumbnail + product description for a set of variants, in ONE pair
   * of queries however many lines are asked about.
   *
   * The description is the PRODUCT's (variants have none) and is LIVE,
   * like the picture and for the same reason — it describes an item that
   * still exists and is still being sold, so the current text is the
   * correct one. The ORD-6 snapshot keeps name, SKU, weight and value;
   * these two are display sugar that must never be read back as what was
   * ordered.
   *
   * Exists because a call-centre agent is asked "what is it?" mid-call
   * and a SKU code does not answer that.
   */
  async displayInfoByVariant(
    variantIds: readonly string[],
  ): Promise<ReadonlyMap<string, { thumbnailUrl: string | null; description: string | null }>> {
    const ids = [...new Set(variantIds)];
    const empty = new Map<string, { thumbnailUrl: string | null; description: string | null }>();
    if (ids.length === 0) return empty;

    const [variants, images] = await Promise.all([
      this.prisma.client.productVariant.findMany({
        where: { id: { in: ids } },
        select: { id: true, product: { select: { description: true } } },
      }),
      // Same ordering as the images page and the variant list (primary
      // first, then display order, then age), so all three agree on
      // which picture is "the" picture.
      this.prisma.client.productImage.findMany({
        where: { variantId: { in: ids }, deletedAt: null },
        orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }, { createdAt: 'asc' }],
        select: { variantId: true, spacesKey: true, thumbnailUrl: true },
      }),
    ]);

    const firstImage = new Map<string, (typeof images)[number]>();
    for (const img of images) {
      if (!firstImage.has(img.variantId)) firstImage.set(img.variantId, img);
    }

    const out = new Map<string, { thumbnailUrl: string | null; description: string | null }>();
    await Promise.all(
      variants.map(async (v) => {
        const img = firstImage.get(v.id);
        out.set(v.id, {
          thumbnailUrl:
            img === undefined ? null : await this.spaces.presignGetUrl(displayImageKey(img)),
          description: v.product.description,
        });
      }),
    );
    return out;
  }

  /**
   * RS-3 — a seller's variants a reseller store could be given: the
   * variant not ARCHIVED and not deleted, its product ACTIVE and not
   * deleted. Name, label and description come with it so the reseller
   * screens never read `product_variants` / `products` themselves (MUST
   * #13). Ordered by product then SKU; capped at 2,000 (a seller with
   * more reseller-ready variants than that is a pagination change, not a
   * silent truncation — `truncated` says so).
   *
   * `variantIds` narrows the read to those ids (still only this seller's
   * and only resellable ones — an id that fails the rule is ABSENT).
   */
  async listResellableVariants(
    sellerId: string,
    variantIds?: readonly string[],
  ): Promise<{ readonly variants: readonly ResellableVariant[]; readonly truncated: boolean }> {
    const cap = 2000;
    if (variantIds !== undefined && variantIds.length === 0) {
      return { variants: [], truncated: false };
    }
    const rows = await this.prisma.client.productVariant.findMany({
      where: {
        sellerId,
        deletedAt: null,
        status: { not: VariantStatus.ARCHIVED },
        product: { deletedAt: null, status: ProductStatus.ACTIVE },
        ...(variantIds === undefined ? {} : { id: { in: [...new Set(variantIds)] } }),
      },
      orderBy: [{ product: { name: 'asc' } }, { skuCode: 'asc' }],
      take: cap + 1,
      select: {
        id: true,
        productId: true,
        skuCode: true,
        variantLabel: true,
        status: true,
        product: { select: { name: true, description: true } },
      },
    });
    return {
      truncated: rows.length > cap,
      variants: rows.slice(0, cap).map((r) =>
        Object.freeze({
          variantId: r.id,
          productId: r.productId,
          skuCode: r.skuCode,
          variantLabel: r.variantLabel,
          status: r.status,
          productName: r.product.name,
          productDescription: r.product.description,
        }),
      ),
    };
  }

  async getVariantById(variantId: string): Promise<ResolvedVariant | null> {
    const map = await this.getVariantsByIds([variantId]);
    return map.get(variantId) ?? null;
  }

  /**
   * Resolve a variant by its per-seller SKU (product_variants is
   * @@unique([sellerId, skuCode]), so this is an unambiguous single
   * lookup). Sanctioned expand-by-need boundary read added for Module 6
   * CSV import (productSku → variant) so the importer never queries
   * product_variants directly (CLAUDE MUST #13). Soft-deleted variant /
   * product → null.
   */
  async getVariantBySku(sellerId: string, skuCode: string): Promise<ResolvedVariant | null> {
    const [row, gstDefault] = await Promise.all([
      this.prisma.client.productVariant.findFirst({
        where: { sellerId, skuCode, deletedAt: null, product: { deletedAt: null } },
        select: VARIANT_SELECT,
      }),
      this.resolveGstDefault(),
    ]);
    return row ? this.resolve(row, gstDefault) : null;
  }

  /**
   * What the seller probably MEANT by a SKU that resolves to nothing — the
   * commonest import mistake is the PRODUCT NAME in the SKU column (owner,
   * 2026-11-19: "Elite Collagen" typed where the SKU is "Coffee"). Read-only,
   * this seller's live catalogue only, at most 3. Ranked: same SKU ignoring
   * case/spaces/dashes, then exact product name, then product name + variant
   * label, then a product name that contains what was typed.
   */
  async suggestSkus(sellerId: string, typed: string): Promise<readonly SkuSuggestion[]> {
    const norm = (v: string): string => v.toLowerCase().replace(/[\s_\-./]+/g, '');
    const want = norm(typed);
    if (want === '') return [];
    const rows = await this.prisma.client.productVariant.findMany({
      where: { sellerId, deletedAt: null, product: { deletedAt: null } },
      select: { skuCode: true, variantLabel: true, product: { select: { name: true } } },
      take: 2000,
    });
    const scored: Array<{ s: SkuSuggestion; rank: number }> = [];
    for (const r of rows) {
      const name = r.product.name;
      const label = r.variantLabel ?? '';
      let rank = 0;
      if (norm(r.skuCode) === want) rank = 1;
      else if (norm(name) === want) rank = 2;
      else if (label !== '' && norm(`${name}${label}`) === want) rank = 3;
      else if (want.length >= 4 && norm(name).includes(want)) rank = 4;
      if (rank > 0) {
        scored.push({
          s: { skuCode: r.skuCode, productName: name, variantLabel: r.variantLabel },
          rank,
        });
      }
    }
    return scored
      .sort((x, y) => x.rank - y.rank || x.s.skuCode.localeCompare(y.s.skuCode))
      .slice(0, 3)
      .map((x) => x.s);
  }

  /**
   * Batch resolve. One query for all variants (+ product via a nested
   * select) and one query for the GST system default — no N+1
   * regardless of how many ids are passed. Missing/soft-deleted variants
   * (or variants whose product is soft-deleted) are simply absent from
   * the returned map.
   */
  async getVariantsByIds(
    variantIds: string[],
    opts?: { includeDeleted?: boolean },
  ): Promise<ReadonlyMap<string, ResolvedVariant>> {
    const ids = [...new Set(variantIds)];
    const out = new Map<string, ResolvedVariant>();
    if (ids.length === 0) return out;

    const [rows, gstDefault] = await Promise.all([
      this.prisma.client.productVariant.findMany({
        // `includeDeleted` is for writing off stock a deleted product left
        // on a shelf (2026-12-30): the stock outlives the listing, and
        // without it those units could never be removed.
        where:
          opts?.includeDeleted === true
            ? { id: { in: ids } }
            : { id: { in: ids }, deletedAt: null, product: { deletedAt: null } },
        select: VARIANT_SELECT,
      }),
      this.resolveGstDefault(),
    ]);

    for (const row of rows) {
      out.set(row.id, this.resolve(row, gstDefault));
    }
    return out;
  }

  private resolve(row: VariantWithChain, gstDefault: Prisma.Decimal): ResolvedVariant {
    const product = row.product;

    return Object.freeze({
      variantId: row.id,
      productId: row.productId,
      sellerId: row.sellerId,
      skuCode: row.skuCode,
      variantLabel: row.variantLabel,
      status: row.status,
      attributes: Object.freeze(this.coerceAttributes(row.attributes)),
      weightGrams: row.weightGrams ?? product.defaultWeightGrams ?? null,
      lengthCm: row.lengthCm ?? product.defaultLengthCm ?? null,
      widthCm: row.widthCm ?? product.defaultWidthCm ?? null,
      heightCm: row.heightCm ?? product.defaultHeightCm ?? null,
      declaredValueInr: row.declaredValueInr ?? product.defaultDeclaredValueInr ?? null,
      gstRate: row.gstRate ?? gstDefault,
      lowStockThreshold: row.lowStockThreshold ?? null,
      productName: product.name,
      // Primary image: isPrimary wins, else lowest displayOrder. Picked
      // in code so VARIANT_SELECT stays a plain `as const` (Prisma rejects
      // a readonly `orderBy` tuple).
      imageUrl: this.pickPrimaryImageUrl(row.images),
    });
  }

  private pickPrimaryImageUrl(
    images: ReadonlyArray<{ url: string; isPrimary: boolean; displayOrder: number }>,
  ): string | null {
    let best: { url: string; isPrimary: boolean; displayOrder: number } | null = null;
    for (const img of images) {
      if (
        best === null ||
        (img.isPrimary && !best.isPrimary) ||
        (img.isPrimary === best.isPrimary && img.displayOrder < best.displayOrder)
      ) {
        best = img;
      }
    }
    return best?.url ?? null;
  }

  private coerceAttributes(raw: Prisma.JsonValue | null): Record<string, unknown> {
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      return { ...(raw as Record<string, unknown>) };
    }
    return {};
  }

  private async resolveGstDefault(): Promise<Prisma.Decimal> {
    const row = await this.prisma.client.systemSetting.findUnique({
      where: { key: GST_SETTING_KEY },
      select: { valueDecimal: true, valueInt: true },
    });
    if (row?.valueDecimal != null) return row.valueDecimal;
    if (row?.valueInt != null) return new Prisma.Decimal(row.valueInt);
    this.logger.warn(`${GST_SETTING_KEY} not set; falling back to ${GST_FALLBACK.toString()}%`);
    return GST_FALLBACK;
  }
}

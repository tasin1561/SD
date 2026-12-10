/**
 * Seller catalog surface (M4 seller-facing endpoints).
 *
 * The CP2.B "Catalog" pattern-setter uses:
 *   GET    /seller/products                            (list — pagination + filters)
 *   GET    /seller/products/:id                        (product detail)
 *   PATCH  /seller/products/:id                        (update product)
 *   POST   /seller/products/:id/archive                (archive/unarchive)
 *   GET    /seller/products/:productId/variants        (list variants under product)
 *   GET    /seller/products/:productId/variants/:variantId  (variant detail)
 *   PATCH  /seller/products/:productId/variants/:variantId  (update variant)
 *   POST   /seller/images/presign                      (S3 presigned URL request)
 *   POST   /seller/images                              (register after upload)
 *   GET    /seller/images                              (list)
 *   DELETE /seller/images/:imageId                     (soft-delete)
 *
 * Phase-1A scope keeps the catalog grain at PRODUCTS for the list
 * (backend serves /seller/products paginated); variant-grain UI lives
 * at the product detail level (variants are listed per-product via
 * /seller/products/:id/variants).
 */
import type { ProductStatus, VariantStatus } from '@skydrop/db';

export interface ListSellerProductsQuery {
  readonly status?: ProductStatus;
  readonly search?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface SellerProductView {
  readonly id: string;
  /**
   * One picture for the list — the first image of any of this product's
   * variants. Set by the LIST endpoint only; a detail read does not carry
   * it, because that page loads the variants and their images anyway.
   */
  readonly primaryImageUrl?: string | null;
  /**
   * Every live SKU of the product, oldest variant first. Set by the LIST
   * endpoint only (2026-11-19).
   */
  readonly skus?: readonly {
    readonly skuCode: string;
    readonly variantLabel: string | null;
    readonly status: string;
  }[];
  readonly sellerId: string;
  readonly name: string;
  readonly description: string | null;
  readonly externalRef: string | null;
  readonly defaultWeightGrams: number | null;
  readonly defaultLengthCm: string | null;
  readonly defaultWidthCm: string | null;
  readonly defaultHeightCm: string | null;
  readonly defaultDeclaredValueInr: string | null;
  readonly status: ProductStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface SellerProductListResponse {
  readonly items: readonly SellerProductView[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/**
 * Creating a product. Mirrors CreateProductDto: `name` is the only
 * required field — everything else is a DEFAULT the variants inherit
 * when they do not state their own (the M4 inheritance chain:
 * variant → product.default* → system setting for GST).
 */
export interface CreateSellerProductRequest {
  readonly name: string;
  readonly description?: string;
  readonly externalRef?: string;
  readonly defaultWeightGrams?: number;
  readonly defaultLengthCm?: number;
  readonly defaultWidthCm?: number;
  readonly defaultHeightCm?: number;
  readonly defaultDeclaredValueInr?: number;
}

/**
 * Creating a variant. Mirrors CreateVariantDto: `skuCode` is the only
 * required field, and it is UNIQUE PER SELLER and immutable once set.
 */
export interface CreateSellerVariantRequest {
  readonly skuCode: string;
  readonly variantLabel?: string;
  readonly weightGrams?: number;
  readonly lengthCm?: number;
  readonly widthCm?: number;
  readonly heightCm?: number;
  readonly declaredValueInr?: number;
  readonly gstRate?: number;
  readonly barcode?: string;
  readonly attributes?: Record<string, unknown>;
}

export interface UpdateSellerProductRequest {
  readonly name?: string;
  readonly description?: string | null;
  readonly externalRef?: string | null;
  readonly defaultWeightGrams?: number | null;
  readonly defaultLengthCm?: number | null;
  readonly defaultWidthCm?: number | null;
  readonly defaultHeightCm?: number | null;
  readonly defaultDeclaredValueInr?: number | null;
}

export interface SellerVariantView {
  readonly id: string;
  /**
   * One thumbnail for the list, presigned per request. Set by the LIST
   * endpoint only — a detail read does not carry it, because that page
   * loads the full image set anyway.
   */
  readonly primaryImageUrl?: string | null;
  readonly productId: string;
  readonly sellerId: string;
  readonly skuCode: string;
  readonly attributes: Record<string, unknown> | null;
  readonly variantLabel: string | null;
  readonly weightGrams: number | null;
  readonly lengthCm: string | null;
  readonly widthCm: string | null;
  readonly heightCm: string | null;
  readonly declaredValueInr: string | null;
  /**
   * What this variant ACTUALLY weighs / is worth, after the product
   * default fills in a blank (M4 inheritance).
   *
   * Use these everywhere except an EDIT form, which needs the raw values
   * — showing the inherited number in an editable box and saving it back
   * would silently pin it to the variant and break the inheritance the
   * seller was relying on. Set by the LIST endpoint.
   */
  readonly effectiveWeightGrams?: number | null;
  readonly effectiveLengthCm?: string | null;
  readonly effectiveWidthCm?: string | null;
  readonly effectiveHeightCm?: string | null;
  readonly effectiveDeclaredValueInr?: string | null;
  readonly gstRate: string | null;
  readonly barcode: string | null;
  readonly status: VariantStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface UpdateSellerVariantRequest {
  /** Per-seller unique. Placed orders keep their snapshotted SKU. */
  readonly skuCode?: string;
  readonly variantLabel?: string | null;
  readonly weightGrams?: number | null;
  readonly lengthCm?: number | null;
  readonly widthCm?: number | null;
  readonly heightCm?: number | null;
  readonly declaredValueInr?: number | null;
  readonly gstRate?: number | null;
  readonly barcode?: string | null;
  readonly attributes?: Record<string, unknown>;
}

/** Image presign request — the FE asks the API for an S3 presigned
 *  URL keyed to the seller's variant. */
/**
 * Presign body. `variantId` is a PATH segment, not a field — the API
 * runs `forbidNonWhitelisted`, so sending it in the body is a 400.
 */
export interface PresignVariantImageRequest {
  readonly mimeType: string;
}

export interface PresignVariantImageResponse {
  readonly uploadUrl: string;
  readonly spacesKey: string;
  readonly expiresInSeconds: number;
}

export interface RegisterVariantImageRequest {
  readonly spacesKey: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly altText?: string;
  readonly isPrimary?: boolean;
  readonly displayOrder?: number;
}

/**
 * A registered variant picture.
 *
 * FOUR OF THESE FIELDS USED TO BE INVENTED. This interface declared
 * `displayUrl`, `thumbnailSpacesKey`, `contentType` and `sortOrder`; the
 * API's `ImageView` returns `url`, `mimeType` and `displayOrder` and has
 * never returned the other two. `displayUrl` was the one that cost
 * something: the gallery renders `thumbnailUrl ?? displayUrl`, so a
 * picture whose thumbnail had not been generated yet fell back to
 * `undefined` and the seller was shown a BROKEN IMAGE — every freshly
 * uploaded picture for as long as the thumbnail job took, and for ever
 * if that job failed. Nothing failed loudly: the upload succeeded, the
 * row existed, and only the frame was wrong.
 *
 * So the names here are the API's own. `url` is the presigned original
 * and is ALWAYS present; `thumbnailUrl` is null until the worker has
 * made one. Both are short-lived presigned URLs — never store either.
 */
export interface SellerVariantImageView {
  readonly id: string;
  readonly variantId: string;
  readonly spacesKey: string;
  /** Presigned original. Always present. */
  readonly url: string;
  /** Presigned thumbnail, or null until the worker has made one. */
  readonly thumbnailUrl: string | null;
  readonly mimeType: string | null;
  readonly sizeBytes: number | null;
  readonly widthPx: number | null;
  readonly heightPx: number | null;
  readonly altText: string | null;
  readonly isPrimary: boolean;
  readonly displayOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * A variant found by searching — enough to name it in a picker and
 * nothing more. Deliberately not SellerVariantView: a type-ahead does
 * not need weights, dimensions or timestamps, and sending them makes
 * every keystroke heavier.
 */
export interface SellerVariantSearchHit {
  readonly id: string;
  readonly productId: string;
  readonly skuCode: string;
  readonly variantLabel: string | null;
  readonly productName: string;
  readonly primaryImageUrl: string | null;
  /**
   * The unit value and weight the ORDER would actually use — the
   * variant's own, or the product default where it is blank (M4).
   */
  readonly effectiveDeclaredValueInr: string | null;
  readonly effectiveWeightGrams: number | null;
  /** Starred by this seller. Favourites sort to the top of a picker. */
  readonly isFavourite: boolean;
}

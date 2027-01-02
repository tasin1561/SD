/**
 * Admin order ops surface (M6). Captured from the M12 pre-flight.
 *
 * The CP2 "Order ops" feature area uses:
 *   GET  /admin/orders                       (list cross-seller + filters)
 *   GET  /admin/orders/:id                   (detail + items + events)
 *   POST /admin/orders/:id/cancel            (sane admin cancel — state machine)
 *   POST /admin/orders/:id/force-mutation    (GOD MODE — ORD-2, hostile UX)
 *   POST /admin/orders/:id/release-reservations (god-mode cleanup)
 */
import type {
  OrderCancellationReason,
  OrderSource,
  OrderStatus,
  PackageType,
  PaymentMode,
} from '@skydrop/db';

export interface ListOrdersQuery {
  readonly status?: OrderStatus;
  readonly source?: OrderSource;
  readonly search?: string;
  readonly sellerId?: string;
  /** ISO instant, inclusive lower bound on `placedAt`. */
  readonly placedFrom?: string;
  /** ISO instant, inclusive upper bound on `placedAt`. */
  readonly placedTo?: string;
  /** Courier on the live parcel: `delhivery`, `shiprocket`, … or `manual`. */
  readonly courier?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface OrderListItem {
  readonly id: string;
  readonly orderNumber: string;
  readonly sellerOrderRef: string | null;
  readonly status: OrderStatus;
  readonly source: OrderSource;
  readonly recipientName: string;
  readonly recipientPhoneE164: string;
  /** Blank on every order placed since the form stopped asking (ORD-5). */
  readonly recipientCity: string;
  readonly recipientStateProvince: string;
  /** Always present — Delhivery routes on it, so the form still asks. */
  readonly recipientPostalCode: string;
  readonly codAmountInr: string | null;
  readonly placedAt: string;
  readonly sellerId: string;
  /** RS-5 — which shopfront, and whether it is a reseller store's order. */
  readonly storeId?: string;
  readonly storeKind?: StoreKindValue;
  readonly storeNameSnapshot?: string;
  /** Booked weight of the order, in grams — the fallback before a parcel exists. */
  readonly totalWeightGrams?: number;
  /** The order's current parcel, null until one exists. Read through
   *  ShipmentProvisionService in one query per page (WMS-1). */
  readonly shipment?: OrderListShipment | null;
}

/** What a list row shows of its parcel. Resolve the carrier's name with
 *  `courierLabel(courierDisplayName ?? courierCode, manualCourierName)` —
 *  `courierCode` 'manual' is a routing fact, not a name (CUR-8). */
export interface OrderListShipment {
  readonly awbNumber: string | null;
  readonly courierCode: string;
  readonly courierDisplayName: string | null;
  readonly manualCourierName: string | null;
  readonly weightGrams: number;
  readonly lengthCm: number | null;
  readonly widthCm: number | null;
  readonly heightCm: number | null;
}

/** RS-1 / RS-5 — a store's kind: the seller's own channel, or a reseller store. */
export type StoreKindValue = 'CHANNEL' | 'RESELLER';

export interface OrderListResponse {
  readonly items: readonly OrderListItem[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/** The full admin order view — items + everything the detail screen
 *  renders. Mirrors `ORDER_VIEW_INCLUDE` on the server (M12 commit 9
 *  discovery: today this is items-only; an admin events / delivery-
 *  attempts include is a follow-up — see phase-1a-debt M12). */
export interface OrderItemView {
  readonly id: string;
  readonly variantId: string;
  readonly productName: string;
  readonly variantLabel: string | null;
  readonly imageUrl: string | null;
  readonly skuCode: string;
  readonly quantity: number;
  readonly unitWeightGrams: number | null;
  readonly unitDeclaredValueInr: string | null;
  readonly unitPriceInr: string | null;
  readonly qtyReserved: number;
  /** RS-5 — a reseller line's terms as placed (null on a channel order). */
  readonly resellerTransferPriceInr?: string | null;
  readonly resellerRetailUnitInr?: string | null;
  readonly resellerMinRetailInr?: string | null;
  readonly resellerMaxRetailInr?: string | null;
  readonly resellerStockMode?: 'SHARED' | 'SET_ASIDE' | null;
}

/**
 * The cells of an uploaded file the importer did NOT use, kept verbatim
 * (ORD-6 snapshot). Headers are exactly as the seller wrote them. `row` is
 * the 1-based file row (header counted).
 */
export interface OrderCsvExtras {
  readonly v: 1;
  readonly rows: ReadonlyArray<{
    readonly row: number;
    /** Known to us and deliberately not used; `reason` says why. */
    readonly unused: ReadonlyArray<{
      readonly header: string;
      readonly value: string;
      readonly reason: string;
      readonly truncated?: true;
    }>;
    /** Columns we do not recognise at all. */
    readonly unrecognised: ReadonlyArray<{
      readonly header: string;
      readonly value: string;
      readonly truncated?: true;
    }>;
  }>;
  readonly omitted?: number;
}

/** A cancel request to Skydrop: whether it can be raised, and the ticket still open for it. */
export interface CancelRequestView {
  readonly available: boolean;
  readonly openTicket: { readonly id: string; readonly number: string } | null;
}

/** What raising it returns. `created: false` means one was already open. */
export interface CancelRequestResult {
  readonly created: boolean;
  readonly ticket: { readonly id: string; readonly number: string };
}

export interface OrderView {
  readonly id: string;
  readonly orderNumber: string;
  readonly sellerOrderRef: string | null;
  readonly sellerId: string;
  /** Which shopfront it came from. */
  readonly storeId: string | null;
  /** RS-5 — a reseller store's order, and the store's name as placed. */
  readonly storeKind?: StoreKindValue;
  readonly storeNameSnapshot?: string;
  /** RS-5 — the terms snapshot on a reseller order (all null on a channel one). */
  readonly resellerTermsVersionId?: string | null;
  /** The version NUMBER of that terms snapshot (what people read). */
  readonly resellerTermsVersionNumber?: number | null;
  readonly resellerDeliveryFeeStorePercent?: string | null;
  readonly resellerReturnFeeStorePercent?: string | null;
  readonly resellerCustomerReturnFeeStorePercent?: string | null;
  readonly resellerCodFeeStorePercent?: string | null;
  readonly resellerCodTaxStorePercent?: string | null;
  readonly resellerInstantPayFeeStorePercent?: string | null;
  readonly resellerStoreCreditTrigger?: string | null;
  readonly resellerStoreCreditDays?: number | null;
  readonly resellerSellerCreditTrigger?: string | null;
  readonly resellerSellerCreditDays?: number | null;
  readonly status: OrderStatus;
  readonly source: OrderSource;

  // Recipient snapshot (ORD-6 immutable)
  readonly recipientName: string;
  readonly recipientPhoneE164: string;
  readonly recipientAltPhoneE164: string | null;
  readonly recipientEmail: string | null;
  readonly recipientAddressLine1: string;
  readonly recipientAddressLine2: string | null;
  readonly recipientLandmark: string | null;
  readonly recipientCity: string;
  readonly recipientStateProvince: string;
  readonly recipientPostalCode: string;
  readonly recipientCountryCode: string;

  // Money
  readonly paymentMode: PaymentMode;
  readonly codAmountInr: string | null;
  /*
    The three figures the collectable is made of. The API has always
    returned them — the detail query is an `include`, so every order
    column comes back — and this hand-written type simply did not list
    them, which made them invisible to every screen. The edit form needs
    all three to show the same arithmetic the create form does.
  */
  readonly advanceAmountInr: string | null;
  readonly deliveryFeeInr: string | null;
  readonly discountInr: string | null;
  readonly declaredValueInr: string | null;

  // Physical
  readonly totalWeightGrams: number | null;
  readonly packageType: PackageType;

  /** The courier the client asked for; null/absent = Default (Skydrop chooses). */
  readonly requestedCourier?: 'DELHIVERY' | 'SHIPROCKET' | 'OTHER' | null;

  // Flags
  readonly isUrgent: boolean;
  readonly isHighRisk: boolean;
  readonly hasAdminOverride: boolean; // god-mode marker (set-once)

  // Notes
  readonly sellerNotes: string | null;
  /** Unused spreadsheet cells; null for an order not placed by an upload. */
  readonly csvExtras?: OrderCsvExtras | null;
  readonly internalNotes: string | null;
  readonly callNotes: string | null;

  // Cancellation
  readonly cancellationReason: OrderCancellationReason | null;
  readonly cancelledAt: string | null;

  // Timestamps
  readonly placedAt: string;
  readonly expectedDeliveryAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;

  /*
    What the WALLET has actually taken for this order and not given
    back. Present on the SELLER's own detail read alone
    (`GET /seller/orders/:id`) — it is a display figure the cancel
    dialog needs so the seller sees the money before they agree, and it
    is the same pairing the refund credits, never a re-sum of the
    charge lines. Absent from the list and the admin read, hence
    optional.
  */
  readonly chargedInr?: string | null;

  /*
    2026-11-15 — the "Cancel order" button past the direct-cancel window:
    `available` when the order is in flight and the caller may ask Skydrop
    by ticket; `openTicket` while that ticket is still open (the button
    stays disabled). Seller's own detail read only; optional elsewhere.
  */
  readonly cancelRequest?: CancelRequestView;

  // Children
  readonly items: readonly OrderItemView[];
  // Events / delivery attempts are NOT on ORDER_VIEW_INCLUDE today;
  // an admin events endpoint is the M12 follow-up. The UI degrades
  // gracefully (skips the timeline) until that lands.
}

export interface AdminCancelOrderRequest {
  readonly cancellationReason?: OrderCancellationReason;
  readonly note?: string;
}

export interface TransitionStatusResult {
  readonly orderId: string;
  readonly fromStatus: OrderStatus;
  readonly status: OrderStatus;
  readonly reservationOutcome: 'RESERVED' | 'OUT_OF_STOCK' | 'RELEASED' | 'FULFILLED' | null;
}

/** ORD-2 god-mode whitelist (matches ForceMutationFieldsDto). */
export interface ForceMutationFields {
  readonly recipientName?: string;
  readonly recipientPhoneE164?: string;
  readonly recipientAltPhoneE164?: string;
  readonly recipientEmail?: string;
  readonly recipientAddressLine1?: string;
  readonly recipientAddressLine2?: string;
  readonly recipientLandmark?: string;
  readonly recipientCity?: string;
  readonly recipientStateProvince?: string;
  readonly recipientPostalCode?: string;
  readonly recipientCountryCode?: string;
  readonly paymentMode?: PaymentMode;
  readonly codAmountInr?: number;
  readonly declaredValueInr?: number;
  readonly totalWeightGrams?: number;
  readonly packageType?: PackageType;
  readonly isUrgent?: boolean;
  readonly isHighRisk?: boolean;
  readonly sellerNotes?: string;
  readonly internalNotes?: string;
  readonly callNotes?: string;
  readonly cancellationReason?: OrderCancellationReason;
}

export interface ForceMutationRequest {
  readonly fieldChanges?: ForceMutationFields;
  readonly targetStatus?: OrderStatus;
  readonly reason: string; // server enforces >= 30 chars
  readonly acknowledgeDataIntegrityRisk: true; // literal true required by API
}

/** Per-line outcome of the attempted-not-blocking reserve on a
 *  god-mode → CONFIRMED move. Mirrors the server's
 *  `ReserveAttemptOutcome` shape. */
export interface ReserveAttemptOutcome {
  readonly orderItemId: string;
  readonly ok: boolean;
  readonly reservationId?: string;
  readonly error?: string;
}

export interface ForceMutationResult {
  readonly orderId: string;
  readonly fromStatus: OrderStatus;
  readonly status: OrderStatus;
  readonly hasAdminOverride: true; // permanent flag, set-once
  readonly fieldChangesApplied: readonly string[];
  /** Non-null only when a → CONFIRMED move attempted reservations.
   *  Each row is `{ok: true, reservationId}` or `{ok: false, error}`.
   *  The saga does NOT block on shortfall — god mode opts out of
   *  compensation. */
  readonly reserveOutcomes: readonly ReserveAttemptOutcome[] | null;
  /**
   * What the force did to a RESELLER order's money (2026-09-19). `ran`
   * is false when nothing money-affecting moved. A non-null `refusal`
   * means the order and the credits behind it now DISAGREE and a person
   * has to settle it — surfaced here rather than left to be discovered
   * on /system-issues later.
   */
  readonly resellerMoney: {
    readonly ran: boolean;
    readonly refusal: 'ALREADY_PAID' | 'FAILED' | null;
  };
}

export interface ReleaseReservationsRequest {
  readonly reason?: string;
}

export interface ReleaseReservationsResult {
  readonly orderId: string;
  readonly releasedCount: number;
  readonly released: ReadonlyArray<{
    readonly reservationId: string;
    readonly qtyReleased: number;
    readonly alreadyInactive: boolean;
  }>;
}

export interface RestoreReservationsRequest {
  readonly reason?: string;
}

/** The mirror of the release above: giving a committed order back the
 *  stock claim an expired reservation took away. */
export interface RestoreReservationsResult {
  readonly orderId: string;
  readonly orderNumber: string;
  readonly status: string;
  readonly reservedCount: number;
  readonly reservations: ReadonlyArray<{
    readonly reservationId: string;
    readonly orderItemId: string;
    readonly qty: number;
  }>;
  /** Set when stock ran out part-way; nothing is left half-reserved. */
  readonly shortfall: string | null;
}

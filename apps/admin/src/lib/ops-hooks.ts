'use client';

import type {
  JourneyEntryView,
  JourneyMilestoneView,
  JourneyParcelView,
} from '@skydrop/ui/components';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useApiClient } from '@skydrop/auth/client';
import type {
  CredentialEnvironment,
  EarlyReservationReviewStatus,
  Currency,
  InboundFreightMode,
  InboundFreightStatus,
  StockUnitStatus,
  TicketStatus,
  TicketType,
  WithdrawalRequestedBy,
  WithdrawalRequestStatus,
} from '@skydrop/db';
import { usePermission } from './use-permission';

/**
 * TanStack Query wrappers for the money + exception surfaces added by
 * R0–R7 and D1–D7 — tickets, inbound freight, courier settlements,
 * courier accounts and withdrawals.
 *
 * Kept out of `api-hooks.ts` (which already carries the original 18
 * modules at ~70 hooks) purely for navigability. Same conventions:
 * query key `[domain, op, ...args]`, mutations invalidate the domain
 * prefix, and the shapes below mirror the service view types exactly —
 * dates arrive as ISO strings over the wire even though the server
 * types them as `Date`.
 */

// ───────── shared shapes ─────────

export interface Paginated<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface TicketView {
  readonly id: string;
  /** `TK-2026-000003` — what a seller quotes to us. The id is for links. */
  readonly ticketNumber: string;
  /**
   * Who opened it, and so whose words the opening message is. A scrap
   * ticket the RTO inspection opened carries OUR message, not the seller's.
   */
  readonly openedBy: 'STAFF' | 'SELLER' | 'SYSTEM' | 'STORE';
  readonly ticketType: TicketType;
  /**
   * RS-7 — the reseller store on a STORE_DISPUTE (null elsewhere), its
   * name as customers see it, and — once settled — who paid the other.
   * Optional only so fixtures written before them still type-check.
   */
  readonly storeId?: string | null;
  readonly storeName?: string | null;
  readonly disputePayer?: 'STORE' | 'SELLER' | null;
  /**
   * RS-7 (2026-09-19) — the "correct the figures" case: what kind of
   * dispute it is, what the raiser says is owed and by whom, and the
   * order's money as BOTH SIDES saw it when they raised it. The snapshot
   * is what a settlement is argued from — the live ledger has moved.
   */
  readonly disputeKind?: 'GENERAL' | 'FIGURE_CORRECTION' | null;
  readonly disputeClaimAmountInr?: string | null;
  readonly disputeClaimPayer?: 'STORE' | 'SELLER' | null;
  readonly disputedFigures?: {
    readonly capturedAt: string;
    readonly orderNumber: string;
    readonly paymentMode: string;
    readonly codInr: string | null;
    readonly transferTotalInr: string;
    readonly retailTotalInr: string;
    readonly parties: ReadonlyArray<{
      readonly party: 'STORE' | 'SELLER';
      readonly status: string;
      readonly grossInr: string;
      readonly transferInr: string;
      readonly taxShareInr: string;
      readonly codFeeShareInr: string;
      readonly instantFeeShareInr: string;
      readonly netInr: string;
    }>;
    readonly fees: ReadonlyArray<{
      readonly fee: string;
      readonly storeInr: string;
      readonly sellerInr: string;
      readonly totalInr: string;
    }>;
  } | null;
  readonly status: TicketStatus;
  readonly sellerId: string;
  readonly orderId: string | null;
  /** What a person calls it — `SD-2026-26-000004`. The id is for links. */
  readonly orderNumber: string | null;
  readonly shipmentId: string | null;
  readonly shipmentNumber: string | null;
  readonly shipmentItemId: string | null;
  readonly courierCode: string | null;
  /**
   * RECEIPT_SHORTFALL (TKT-3): the goods receipt it is about, by number.
   * Optional only so fixtures written before it still type-check.
   */
  readonly goodsReceiptId?: string | null;
  readonly receiptNumber?: string | null;
  readonly consignmentNumber?: string | null;
  /**
   * The courier's own words for the category the seller picked when
   * they raised it. Resolved server-side on read — the taxonomy is
   * re-fetched from the courier, so a label stored at create time would
   * drift from what they call it now. Null on a ticket raised before
   * there was a taxonomy, or one we opened ourselves off an inspection.
   */
  readonly issueCategoryLabel: string | null;
  readonly issueSubcategoryLabel: string | null;
  /**
   * WHO is carrying this to the courier: NONE / AUTO / MANUAL.
   *
   * Only Delhivery has ticket automation, so a Shiprocket or
   * manually-placed parcel's issue moves only when a person moves it.
   * A ticket whose automated attempt failed falls back to MANUAL.
   */
  readonly handling: 'NONE' | 'AUTO' | 'MANUAL';
  readonly subject: string;
  readonly description: string | null;
  readonly resolutionAmountInr: string | null;
  readonly resolutionWalletEntryId: string | null;
  readonly resolutionNotes: string | null;
  readonly resolvedAt: string | null;
  readonly createdAt: string;
}

export interface TicketEventView {
  readonly id: string;
  readonly ticketId: string;
  readonly fromStatus: string | null;
  readonly toStatus: string;
  /**
   * SINGULAR, because that is what the API returns and what the column
   * is called. This said `notes` for as long as it has existed — a
   * hand-written type is only as true as the last person to check it
   * against the endpoint, and TypeScript cannot check it at all.
   */
  readonly note: string | null;
  readonly actorType: string;
  readonly createdAt: string;
  /**
   * TKT-2 — when this seller message was passed to the courier, or null
   * while it is still only with us. Always null on our own messages and
   * the courier's: neither has anywhere else to go.
   */
  readonly relayedAt: string | null;
}

export interface FreightChargeView {
  readonly id: string;
  readonly consignmentId: string;
  /** WHOSE consignment — two adjacent bill numbers may be different sellers. */
  readonly sellerCompanyName: string | null;
  readonly goodsReceiptId: string;
  readonly receiptNumber: string | null;
  readonly consignmentNumber: string | null;
  readonly amountInr: string;
  /**
   * What was AGREED, before conversion — equal to `amountInr` on an INR
   * bill. The rate is settled by phone in whichever currency the two
   * sides talk in; the seller is charged rupees either way.
   */
  readonly agreedAmount: string;
  readonly agreedCurrency: Currency;
  /** How the agreed figure became rupees. Null on an INR bill. */
  readonly fxRate: string | null;
  readonly fxRatePair: string | null;
  readonly fxRateSource: string | null;
  readonly fxRateRecordedAt: string | null;
  /** What the forwarder charged US. Null until their invoice arrives. */
  readonly ourCostInr: string | null;
  readonly mode: InboundFreightMode;
  readonly serviceChargePercent: string | null;
  readonly serviceChargeInr: string | null;
  readonly totalInr: string;
  readonly totalUnits: number;
  readonly unitsSettled: number;
  readonly amountSettledInr: string;
  readonly outstandingInr: string;
  readonly status: InboundFreightStatus;
  readonly settledAt: string | null;
  readonly walletEntryId: string | null;
  /**
   * Set when the bill was WITHDRAWN as wrong — `voidReason` says why.
   *
   * `outstandingInr` above is still total − settled on a withdrawn bill,
   * so anything showing "still owed" must check this first or it shows a
   * seller money they do not owe.
   */
  readonly voidedAt: string | null;
  readonly voidReason: string | null;
  /** The compensating credit the void wrote, or null if it had charged nothing. */
  readonly voidReversalEntryId: string | null;
  readonly note: string | null;
  readonly createdAt: string;
}

export interface SettlementLineView {
  readonly orderId: string;
  readonly orderNumber: string | null;
  readonly expectedInr: string;
  readonly settledInr: string;
  /** settled − expected. Negative ⇒ the courier short-paid this order. */
  readonly varianceInr: string;
}

export interface SettlementView {
  readonly id: string;
  readonly courierAccountId: string;
  readonly reference: string;
  readonly amountInr: string;
  readonly allocatedInr: string;
  /** What the courier kept back from the payout, by kind and in total. */
  readonly earlyCodFeeInr: string;
  readonly freightDeductedInr: string;
  readonly rtoReversalInr: string;
  readonly keptBackInr: string;
  /** amount + kept back − allocated. Non-zero ⇒ the payout isn't fully explained. */
  readonly unallocatedInr: string;
  readonly receivedAt: string;
  readonly note: string | null;
  readonly lines: readonly SettlementLineView[];
  readonly createdAt: string;
}

export interface UnsettledOrderRow {
  readonly orderId: string;
  readonly orderNumber: string;
  readonly sellerId: string;
  readonly deliveredAt: string | null;
  readonly ageDays: number;
  readonly expectedInr: string;
  readonly settledInr: string;
  readonly shortfallInr: string;
}

export interface ReconciliationReport {
  readonly generatedAt: string;
  readonly overdueAfterDays: number;
  readonly outstandingFloatInr: string;
  readonly overdueInr: string;
  readonly overdueOrders: readonly UnsettledOrderRow[];
  readonly shortPaidOrders: readonly UnsettledOrderRow[];
}

export interface WithdrawalRequestView {
  readonly id: string;
  readonly sellerId: string;
  /** Who is asking, in words rather than a uuid. */
  readonly sellerName: string | null;
  /** What is in their wallet right now — the money this comes out of. */
  readonly sellerBalanceInr: string | null;
  readonly currency: Currency;
  readonly amountRequested: string;
  readonly status: WithdrawalRequestStatus;
  readonly requestedBy: WithdrawalRequestedBy;
  readonly linkedRemittanceId: string | null;
  readonly rejectionReason: string | null;
  readonly note: string | null;
  readonly createdAt: string;
  readonly resolvedAt: string | null;
  /** How long a still-PENDING request has waited. Null once decided. */
  readonly waitingHours: number | null;
  /** Past the SLA the seller was told to expect. */
  readonly slaBreached: boolean;
  /**
   * The rate frozen when the seller asked, and what it makes the payout
   * worth in the currency they are actually paid in.
   *
   * Null on requests raised before the snapshot existed, when no rate is
   * configured, or when no conversion happens. A screen finding null
   * must NOT quietly substitute today's rate — no quote was made.
   */
  readonly fxRateSnapshot: string | null;
  readonly homeCurrency: 'INR' | 'BDT' | null;
  readonly amountInHomeCurrency: string | null;
}

/** The admin queue, with the promise made to the seller attached. */
export interface WithdrawalListResult extends Paginated<WithdrawalRequestView> {
  readonly slaHours: number;
  /** Counted across every matching row, not just this page. */
  readonly breachedCount: number;
  readonly breachedInr: string;
  readonly oldestPendingHours: number | null;
}

export interface CourierAccountView {
  readonly id: string;
  readonly courierCode: string;
  readonly environment: CredentialEnvironment;
  readonly label: string;
  readonly isDefault: boolean;
  readonly isActive: boolean;
  /**
   * What this account sends as `pickup_location.name`. Null means it
   * falls back to the global setting — right for one account, and the
   * first thing to fill in when there are two, because Delhivery matches
   * this string exactly and only within the account that registered it.
   */
  readonly pickupLocationName: string | null;
  /** Which of OUR bank accounts this courier's COD payouts land in. */
  readonly payoutBankAccountId: string | null;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface SellerCourierAccountLinkView {
  readonly id: string;
  readonly sellerId: string;
  readonly courierAccountId: string;
  readonly distributionWeight: number;
  readonly isActive: boolean;
  readonly createdAt: string;
}

/** Drops undefined/empty entries so a blank filter doesn't become `?status=`. */
function qs(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text === '' ? '' : `?${text}`;
}

// ───────── Tickets (R7) ─────────

export function useTicketsList(
  query: {
    status?: string;
    /** 'OPEN' | 'REVIEWING' | 'CLOSED' — the three the screens use. */
    stage?: string;
    ticketType?: string;
    sellerId?: string;
    /** Ticket number, subject, order number, parcel number or waybill. */
    search?: string;
    page?: number;
    pageSize?: number;
  },
  opts?: { readonly enabled?: boolean },
): UseQueryResult<Paginated<TicketView>> {
  const client = useApiClient();
  return useQuery({
    enabled: opts?.enabled ?? true,
    queryKey: ['admin-tickets', 'list', query],
    queryFn: () => client.request<Paginated<TicketView>>(`/api/admin/tickets${qs(query)}`),
  });
}

export function useTicketEvents(
  ticketId: string | null,
): UseQueryResult<readonly TicketEventView[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-tickets', 'events', ticketId],
    enabled: ticketId !== null,
    queryFn: () =>
      client.request<readonly TicketEventView[]>(`/api/admin/tickets/${ticketId ?? ''}/events`),
  });
}

export function useTransitionTicket(): UseMutationResult<
  TicketView,
  Error,
  { ticketId: string; to: string; notes?: string; refundAmountInr?: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ticketId, ...body }) =>
      client.request<TicketView>(`/api/admin/tickets/${ticketId}`, {
        method: 'PATCH',
        body,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-tickets'] });
      // A RESOLVED_REFUND credits the seller's wallet in the same tx,
      // so any ledger view on screen is stale the moment this returns.
      void qc.invalidateQueries({ queryKey: ['admin-wallet'] });
    },
  });
}

/**
 * RS-7 — settle a reseller store ↔ seller dispute: money moves between
 * their two wallets, never from ours. Both wallets are stale afterwards.
 */
export function useSettleStoreDispute(): UseMutationResult<
  TicketView,
  Error,
  { ticketId: string; payer: 'STORE' | 'SELLER'; amountInr: string; notes?: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ticketId, ...body }) =>
      client.request<TicketView>(`/api/admin/tickets/${ticketId}/store-dispute-settlement`, {
        method: 'POST',
        body,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-tickets'] });
      void qc.invalidateQueries({ queryKey: ['admin-wallet'] });
    },
  });
}

// ───────── Inbound freight (R3) ─────────

export function useFreightList(query: {
  sellerId?: string;
  status?: string;
}): UseQueryResult<readonly FreightChargeView[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-freight', 'list', query],
    queryFn: () =>
      client.request<readonly FreightChargeView[]>(`/api/admin/inbound-freight${qs(query)}`),
  });
}

export function useRecordFreight(): UseMutationResult<
  FreightChargeView,
  Error,
  {
    goodsReceiptId: string;
    lines: ReadonlyArray<{
      goodsReceiptLineId: string;
      basis: string;
      /** In the bill's `currency`, NOT necessarily rupees. */
      rate: string;
      chargeableWeightKg?: string;
    }>;
    /** What the rates were AGREED in. Omitted means INR. */
    currency?: string;
    mode?: string;
    ourCostInr?: string;
    note?: string;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<FreightChargeView>('/api/admin/inbound-freight', {
        method: 'POST',
        body,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-freight'] }),
  });
}

/**
 * Attach an expense that was already recorded to the bill it belongs to.
 *
 * Moves a cost out of operating expenses and into its leg — where it
 * was being counted twice, because the P&L reports an unlinked
 * forwarder payment as general spending while the leg still reads as
 * unpriced.
 */
export function useAttributeExpense(): UseMutationResult<
  FreightChargeView,
  Error,
  { freightChargeId: string; bankEntryId: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ freightChargeId, ...body }) =>
      client.request<FreightChargeView>(
        `/api/admin/inbound-freight/${freightChargeId}/attribute-expense`,
        { method: 'POST', body },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-freight'] });
      // The ledger row, the P&L and the treasury all change at once.
      void qc.invalidateQueries({ queryKey: ['admin-treasury'] });
    },
  });
}

/** How a freight bill was split, and what has been paid against it. */
export interface FreightCostBreakdownView {
  readonly ourCostInr: string | null;
  /** What the rates below are quoted in. */
  readonly agreedCurrency: Currency;
  readonly lines: ReadonlyArray<{
    readonly skuCode: string | null;
    readonly productName: string | null;
    readonly units: number;
    readonly unitWeightGrams: number | null;
    readonly chargeableWeightKg: string | null;
    /** Per kg or per piece, in `agreedCurrency`. */
    readonly rate: string;
    /** The invoice line as typed, in `agreedCurrency`. */
    readonly lineTotalAgreed: string;
    /** That line in rupees — what it actually costs the seller. */
    readonly lineTotalInr: string;
    readonly perUnitInr: string;
    readonly unitsSettled: number;
    readonly amountSettledInr: string;
  }>;
  readonly payments: ReadonlyArray<{
    readonly accountLabel: string;
    readonly currency: string;
    readonly amount: string;
    readonly occurredAt: string;
    readonly reference: string | null;
    readonly recordedByName: string | null;
    /** In rupees at the rate in force when it moved — what our cost sums. */
    readonly costInr: string | null;
    readonly rateAsStored: string | null;
    readonly rateSource: 'HISTORY' | 'CURRENT' | 'IDENTITY' | null;
  }>;
  readonly paidTotalByCurrency: ReadonlyArray<{
    readonly currency: string;
    readonly amount: string;
  }>;
}

/** Fetched only when a bill is opened — it is the long answer. */
export function useFreightCostBreakdown(
  freightChargeId: string | null,
): UseQueryResult<FreightCostBreakdownView> {
  const client = useApiClient();
  const id = freightChargeId === null ? '' : freightChargeId;
  return useQuery({
    queryKey: ['admin-freight', 'breakdown', freightChargeId],
    enabled: freightChargeId !== null,
    queryFn: () =>
      client.request<FreightCostBreakdownView>(`/api/admin/inbound-freight/${id}/cost-breakdown`),
  });
}

/**
 * Pay the forwarder AND attribute it, in one call.
 *
 * Deliberately not the generic record-entry endpoint: that writes cash
 * with no link, and an unlinked forwarder payment is counted twice in
 * the P&L — once as this leg's cost, once in operating expenses.
 */
export function usePayForwarder(): UseMutationResult<
  FreightChargeView,
  Error,
  {
    freightChargeId: string;
    bankAccountId: string;
    /** What left the account, in the ACCOUNT's own currency. The server
     *  prices it in INR at the rate in force at `occurredAt`. */
    amountPaid: string;
    occurredAt: string;
    reference?: string;
    note?: string;
    /** Generated once when the form opens; reused on retry. */
    idempotencyKey?: string;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ freightChargeId, ...body }) =>
      client.request<FreightChargeView>(
        `/api/admin/inbound-freight/${freightChargeId}/pay-forwarder`,
        { method: 'POST', body },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-freight'] });
      // The bank book moved and the leg's cost side changed, so every
      // figure derived from either did too.
      void qc.invalidateQueries({ queryKey: ['admin-treasury'] });
    },
  });
}

/** Freight bills matching free text — for attributing a payment to one. */
export function useFreightSearch(search: string): UseQueryResult<readonly FreightChargeView[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-freight', 'search', search],
    // Nothing typed is not "search for everything": an empty term would
    // pull two hundred bills to populate a picker nobody has used yet.
    enabled: search.trim().length >= 2,
    queryFn: () =>
      client.request<readonly FreightChargeView[]>(
        `/api/admin/inbound-freight?search=${encodeURIComponent(search.trim())}`,
      ),
  });
}

export function useSetFreightOurCost(): UseMutationResult<
  FreightChargeView,
  Error,
  { freightChargeId: string; ourCostInr: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ freightChargeId, ourCostInr }) =>
      client.request<FreightChargeView>(`/api/admin/inbound-freight/${freightChargeId}/our-cost`, {
        method: 'POST',
        body: { ourCostInr },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-freight'] });
      // The BD→India margin is measured off this number.
      void qc.invalidateQueries({ queryKey: ['admin-treasury', 'pnl'] });
    },
  });
}

export function useSettleFreight(): UseMutationResult<
  FreightChargeView,
  Error,
  { freightChargeId: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ freightChargeId }) =>
      client.request<FreightChargeView>(`/api/admin/inbound-freight/${freightChargeId}/settle`, {
        method: 'POST',
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-freight'] }),
  });
}

/**
 * Withdraw a bill that was WRONG — a mistyped rate, a recount — and give
 * back whatever it charged.
 *
 * Distinct from waive, which forgives a bill that was CORRECT: a waiver
 * stays countable as money we chose not to collect, a void says the
 * figure never should have existed. Raising the corrected bill is a
 * separate act; this one only takes the wrong one away.
 */
export function useVoidFreight(): UseMutationResult<
  FreightChargeView,
  Error,
  { freightChargeId: string; reason: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ freightChargeId, reason }) =>
      client.request<FreightChargeView>(`/api/admin/inbound-freight/${freightChargeId}/void`, {
        method: 'POST',
        body: { reason },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-freight'] });
      // A void hands money back, so the wallet and every figure derived
      // from the bank book moved with it.
      void qc.invalidateQueries({ queryKey: ['admin-treasury'] });
      void qc.invalidateQueries({ queryKey: ['admin-wallet'] });
      // The consignment's mode unlocks again once its only bill is gone.
      void qc.invalidateQueries({ queryKey: ['admin-consignments'] });
    },
  });
}

export function useWaiveFreight(): UseMutationResult<
  FreightChargeView,
  Error,
  { freightChargeId: string; reason: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ freightChargeId, reason }) =>
      client.request<FreightChargeView>(`/api/admin/inbound-freight/${freightChargeId}/waive`, {
        method: 'POST',
        body: { reason },
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-freight'] }),
  });
}

// ───────── Courier settlements (R2c) ─────────

export function useSettlementsList(query: {
  courierAccountId?: string;
  limit?: number;
}): UseQueryResult<readonly SettlementView[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-settlements', 'list', query],
    queryFn: () =>
      client.request<readonly SettlementView[]>(`/api/admin/courier-settlements${qs(query)}`),
  });
}

export function useReconciliation(overdueAfterDays?: number): UseQueryResult<ReconciliationReport> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-settlements', 'reconciliation', overdueAfterDays],
    queryFn: () =>
      client.request<ReconciliationReport>(
        `/api/admin/courier-settlements/reconciliation${qs({ overdueAfterDays })}`,
      ),
  });
}

export function useRecordSettlement(): UseMutationResult<
  SettlementView,
  Error,
  {
    courierAccountId: string;
    reference: string;
    amountInr: string;
    receivedAt: string;
    lines: ReadonlyArray<{ orderId: string; settledInr: string }>;
    /** What the courier kept back — the early-COD fee is booked as an expense. */
    deductions?: {
      earlyCodFeeInr?: string;
      freightInr?: string;
      rtoReversalInr?: string;
      /** The orders an RTO reversal takes COD back for — required with one. */
      rtoReversals?: ReadonlyArray<{ orderId: string; amountInr: string }>;
    };
    note?: string;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<SettlementView>('/api/admin/courier-settlements', {
        method: 'POST',
        body,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-settlements'] }),
  });
}

export interface RemittanceRow {
  readonly line: number;
  readonly awbNumber: string;
  readonly settledInr: string;
  readonly codAmountInr: string | null;
  readonly status: string | null;
  readonly externalRef: string | null;
  readonly orderId: string | null;
  readonly orderNumber: string | null;
  readonly expectedInr: string | null;
  /** Paid on earlier payouts, net — a part-paid order is still allocatable. */
  readonly paidSoFarInr: string | null;
  readonly sellerName: string | null;
  readonly problem: string | null;
  readonly alreadySettled: boolean;
}

export interface RemittanceFileSummary {
  /** The payout reference(s) the file names — the UTR(s). */
  readonly references: readonly string[];
  readonly remittedInr: string;
  readonly codInr: string;
  readonly deductedInr: string;
  /** Of what was kept back: the early-COD fee (a cost), freight, and RTO reversals. */
  readonly earlyCodFeeInr: string;
  readonly freightInr: string;
  readonly rtoReversalInr: string;
}

export interface RemittancePreview {
  readonly rows: readonly RemittanceRow[];
  readonly matchedCount: number;
  readonly unmatchedCount: number;
  readonly alreadySettledCount: number;
  readonly allocatableInr: string;
  readonly fileTotalInr: string;
  /** What the file says about the payout as a whole, when its format states it. */
  readonly summary: RemittanceFileSummary | null;
  readonly warnings: readonly string[];
}

/**
 * Match a courier's remittance export to our orders by waybill.
 *
 * READ-ONLY. It answers "which of these do we recognise, and for how
 * much" before a payout is recorded, so the gap between what the
 * courier paid and what we can attribute is two numbers on screen
 * rather than something found weeks later in the float report.
 */
export function usePreviewRemittance(): UseMutationResult<
  RemittancePreview,
  Error,
  /** The file exactly as downloaded, base64 — the server recognises .csv, .xls or .xlsx. */
  { courierCode: string; fileBase64: string; fileName: string }
> {
  const client = useApiClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<RemittancePreview>('/api/admin/courier-settlements/preview-remittance', {
        method: 'POST',
        body,
      }),
  });
}

/**
 * Attribute MORE of a payout already recorded — the orders it covered
 * that were not recognised at the time.
 *
 * Never sends an amount: the payout total is what the bank statement
 * says. This moves cash from capital to the sellers it belongs to, and
 * the server refuses to allocate past what actually landed.
 */
export function useAllocateSettlement(): UseMutationResult<
  SettlementView,
  Error,
  {
    settlementId: string;
    lines: ReadonlyArray<{ orderId: string; settledInr: string }>;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ settlementId, lines }) =>
      client.request<SettlementView>(
        `/api/admin/courier-settlements/${encodeURIComponent(settlementId)}/allocate`,
        { method: 'POST', body: { lines } },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-settlements'] });
      // Balances moved: anything showing one is stale.
      void qc.invalidateQueries({ queryKey: ['admin-seller-wallets'] });
      void qc.invalidateQueries({ queryKey: ['admin-treasury'] });
    },
  });
}

// ───────── Withdrawals (R2) ─────────

export function useWithdrawalsList(
  query: {
    sellerId?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  },
  opts?: { readonly enabled?: boolean },
): UseQueryResult<WithdrawalListResult> {
  const client = useApiClient();
  return useQuery({
    enabled: opts?.enabled ?? true,
    queryKey: ['admin-withdrawals', 'list', query],
    queryFn: () =>
      client.request<WithdrawalListResult>(`/api/admin/withdrawal-requests${qs(query)}`),
  });
}

/**
 * Say yes before the money moves. Approving moves NO money — the
 * request stays unpaid, still counts against the SLA, and can still be
 * rejected. Optional: a PENDING request can be marked paid directly.
 */
export function useApproveWithdrawal(): UseMutationResult<
  WithdrawalRequestView,
  Error,
  { requestId: string; note?: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, note }) =>
      client.request<WithdrawalRequestView>(`/api/admin/withdrawal-requests/${requestId}/approve`, {
        method: 'PATCH',
        body: note === undefined ? {} : { note },
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-withdrawals'] }),
  });
}

export function useRejectWithdrawal(): UseMutationResult<
  WithdrawalRequestView,
  Error,
  { requestId: string; reason: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, reason }) =>
      client.request<WithdrawalRequestView>(`/api/admin/withdrawal-requests/${requestId}/reject`, {
        method: 'PATCH',
        body: { reason },
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-withdrawals'] }),
  });
}

export function useMarkWithdrawalPaid(): UseMutationResult<
  WithdrawalRequestView,
  Error,
  { requestId: string; linkedRemittanceId: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, linkedRemittanceId }) =>
      client.request<WithdrawalRequestView>(`/api/admin/withdrawal-requests/${requestId}/paid`, {
        method: 'PATCH',
        body: { linkedRemittanceId },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-withdrawals'] });
      void qc.invalidateQueries({ queryKey: ['admin-remittances'] });
    },
  });
}

// ───────── Courier accounts (R1) ─────────

export interface CourierMasterView {
  readonly code: string;
  readonly name: string;
  readonly isActive: boolean;
  readonly supportsCod: boolean;
  readonly supportsPrepaid: boolean;
  /** MANUAL means there is no API, so no credentials to hold. */
  readonly integrationType: string;
}

/** Every courier and whether it is taking NEW parcels. */
export function useCouriers(): UseQueryResult<readonly CourierMasterView[]> {
  const client = useApiClient();
  const canRead = usePermission('courier.accounts.view');
  return useQuery({
    enabled: canRead,
    queryKey: ['admin-couriers', 'list'],
    queryFn: async () => {
      const r = await client.request<{ couriers: readonly CourierMasterView[] }>(
        '/api/admin/couriers',
      );
      return r.couriers;
    },
  });
}

export function useSetCourierActive(): UseMutationResult<
  { courierCode: string; isActive: boolean; changed: boolean },
  Error,
  { courierCode: string; isActive: boolean; reason: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ courierCode, isActive, reason }) =>
      client.request<{ courierCode: string; isActive: boolean; changed: boolean }>(
        `/api/admin/couriers/${encodeURIComponent(courierCode)}`,
        { method: 'PATCH', body: { isActive, reason } },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-couriers'] });
      // Routing changes the moment this lands, so anything that shows
      // where parcels are going is now stale too.
      void qc.invalidateQueries({ queryKey: ['admin-courier-accounts'] });
    },
  });
}

export function useCourierAccounts(query?: {
  courierCode?: string;
  environment?: string;
}): UseQueryResult<readonly CourierAccountView[]> {
  const client = useApiClient();
  const canRead = usePermission('courier.accounts.view');
  return useQuery({
    enabled: canRead,
    queryKey: ['admin-courier-accounts', 'list', query ?? {}],
    queryFn: () =>
      client.request<readonly CourierAccountView[]>(
        `/api/admin/courier-accounts${qs(query ?? {})}`,
      ),
  });
}

export function useCreateCourierAccount(): UseMutationResult<
  CourierAccountView,
  Error,
  {
    courierCode: string;
    environment: string;
    label: string;
    /** Encrypted at rest by the server (CUR-1). Never echoed back in
     *  any response, never cached here — this object exists only for
     *  the duration of the POST. */
    /** Absent for a manual courier — there is no API to authenticate. */
    credentialFields?: Record<string, string>;
    isDefault?: boolean;
    /** The warehouse name this account sends as pickup_location.name. */
    pickupLocationName?: string;
    notes?: string;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<CourierAccountView>('/api/admin/courier-accounts', {
        method: 'POST',
        body,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-courier-accounts'] }),
  });
}

export function useUpdateCourierAccount(): UseMutationResult<
  CourierAccountView,
  Error,
  {
    accountId: string;
    label?: string;
    isDefault?: boolean;
    isActive?: boolean;
    pickupLocationName?: string;
    notes?: string;
    /** null unlinks; undefined leaves it alone. */
    payoutBankAccountId?: string | null;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ accountId, ...body }) =>
      client.request<CourierAccountView>(`/api/admin/courier-accounts/${accountId}`, {
        method: 'PATCH',
        body,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-courier-accounts'] }),
  });
}

export function useLinkSellerCourierAccount(): UseMutationResult<
  SellerCourierAccountLinkView,
  Error,
  { sellerId: string; courierAccountId: string; distributionWeight?: number }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sellerId, ...body }) =>
      client.request<SellerCourierAccountLinkView>(
        `/api/admin/sellers/${sellerId}/courier-accounts`,
        {
          method: 'POST',
          body,
        },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-courier-accounts'] }),
  });
}

export function useUpdateSellerCourierLink(): UseMutationResult<
  SellerCourierAccountLinkView,
  Error,
  {
    sellerId: string;
    courierAccountId: string;
    distributionWeight?: number;
    isActive?: boolean;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sellerId, courierAccountId, ...body }) =>
      client.request<SellerCourierAccountLinkView>(
        `/api/admin/sellers/${sellerId}/courier-accounts/${courierAccountId}`,
        { method: 'PATCH', body },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-courier-accounts'] }),
  });
}

export function useUnlinkSellerCourierAccount(): UseMutationResult<
  void,
  Error,
  { sellerId: string; courierAccountId: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sellerId, courierAccountId }) =>
      client.request<void>(`/api/admin/sellers/${sellerId}/courier-accounts/${courierAccountId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-courier-accounts'] }),
  });
}

export function useSellerCourierLinks(
  sellerId: string | null,
): UseQueryResult<readonly SellerCourierAccountLinkView[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-courier-accounts', 'links', sellerId],
    enabled: sellerId !== null,
    queryFn: () =>
      client.request<readonly SellerCourierAccountLinkView[]>(
        `/api/admin/sellers/${sellerId ?? ''}/courier-accounts`,
      ),
  });
}

// ───────── Delhivery ops console (D-phase) ─────────

export interface DelhiveryRateBudgetView {
  readonly endpoint: string;
  readonly budget: number;
  readonly remaining: number;
}

export interface DelhiveryOpsStatusView {
  readonly liveMode: boolean;
  readonly liveWritesEnabled: boolean;
  readonly waybillPool: {
    readonly available: number;
    readonly usableNow: number;
    readonly assigned: number;
    readonly used: number;
    readonly void: number;
  };
  readonly rateBudgets: readonly DelhiveryRateBudgetView[];
}

export interface TrackingPollHealthView {
  lastRunAtIso: string | null;
  minutesSinceLastRun: number | null;
  cronPattern: string;
  stale: boolean;
}

export interface TrackingPollRunView {
  stubMode: boolean;
  shipmentsExamined: number;
  scansApplied: number;
  transitions: number;
}

/**
 * Delhivery pushes us no webhooks, so the poll cron is the only thing
 * moving an order through IN_TRANSIT, OUT_FOR_DELIVERY and DELIVERED.
 * It is also the only part of the system that can stop without anything
 * failing — hence a live reading rather than a page you refresh.
 */
export interface TrackingLookupScan {
  readonly rawStatus: string;
  readonly statusType: string | null;
  readonly nslCode: string | null;
  readonly courierTimestamp: string;
  readonly eventAtIso: string;
  readonly location: string | null;
  readonly description: string | null;
  readonly normalisedTo: string;
}

export interface TrackingLookupResult {
  readonly awbNumber: string;
  readonly known: boolean;
  readonly ourShipmentId: string | null;
  readonly latest: TrackingLookupScan | null;
  readonly scans: readonly TrackingLookupScan[];
}

export interface TrackingLookupResponse {
  readonly results: TrackingLookupResult[];
  readonly stubMode: boolean;
  /**
   * Couriers that could not be asked at all — no active account, so no
   * token. Their silence is not "that waybill is unknown", and the panel
   * says so: reading an unasked courier as an answer is exactly what
   * made this tool lie about every Shiprocket parcel until 2026-09-29.
   */
  readonly unaskedCouriers?: readonly string[];
}

export function useTrackingLookup(): UseMutationResult<TrackingLookupResponse, Error, string[]> {
  const client = useApiClient();
  return useMutation({
    mutationFn: (awbNumbers) =>
      client.request<TrackingLookupResponse>('/api/admin/tracking/poll/lookup', {
        method: 'POST',
        body: { awbNumbers },
      }),
  });
}

// ───────── Treasury — our own money ─────────

export interface TreasuryAccountView {
  readonly accountId: string;
  readonly label: string;
  readonly bankName: string;
  readonly purpose: string | null;
  readonly courierAccountLabel: string | null;
  readonly currency: 'INR' | 'BDT';
  readonly total: string;
  readonly capital: string;
  readonly sellerHeld: string;
  readonly bySeller: ReadonlyArray<{
    readonly sellerId: string;
    readonly companyName: string;
    readonly amount: string;
  }>;
}

export interface TreasuryOverviewView {
  readonly accounts: readonly TreasuryAccountView[];
  readonly totals: {
    readonly byCurrency: ReadonlyArray<{
      readonly currency: 'INR' | 'BDT';
      readonly total: string;
      readonly capital: string;
      readonly sellerHeld: string;
    }>;
  };
  readonly clientMoney: {
    readonly owedToSellersInr: string;
    readonly heldForSellersInr: string;
    readonly gapInr: string;
    readonly covered: boolean;
  };
  /**
   * Our capital sitting in couriers' prepaid wallets. An asset, not
   * cash: the recharge already debited the bank account, so the money
   * left one asset and arrived in another — it is not double-counted
   * against the account totals above.
   */
  readonly courierWallets: {
    readonly accounts: ReadonlyArray<{
      readonly courierAccountId: string;
      readonly label: string;
      readonly balanceInr: string;
      readonly capturedAt: string | null;
    }>;
    readonly totalInr: string;
  };
}

export function useTreasuryOverview(enabled = true): UseQueryResult<TreasuryOverviewView> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-treasury', 'overview'],
    queryFn: () => client.request<TreasuryOverviewView>('/api/admin/treasury/overview'),
    enabled,
  });
}

export interface BankEntryView {
  readonly id: string;
  readonly accountLabel: string;
  readonly type: string;
  readonly signedAmount: string;
  readonly currency: 'INR' | 'BDT';
  readonly ownerKind: 'SELLER' | 'CAPITAL';
  readonly sellerName: string | null;
  readonly categoryName: string | null;
  readonly categoryCode: string | null;
  readonly reference: string | null;
  readonly note: string | null;
  readonly occurredAt: string;
  /**
   * WHO recorded it and WHEN — a different fact from when the money
   * moved. Null for the entries a FLOW wrote rather than a person.
   */
  readonly recordedByName: string | null;
  readonly recordedAt: string;
  readonly inboundFreightChargeId: string | null;
  /** The account's marked opening balance — left off the P&L. */
  readonly isOpeningBalance: boolean;
}

/**
 * Mark an existing capital reconciliation / opening-balance entry as the
 * account's opening balance (once per account, audited HIGH).
 */
export function useMarkOpeningBalance(): UseMutationResult<
  { entryId: string; accountId: string },
  Error,
  { entryId: string; reason: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ entryId, ...body }) =>
      client.request<{ entryId: string; accountId: string }>(
        `/api/admin/treasury/entries/${entryId}/mark-opening-balance`,
        { method: 'POST', body },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-treasury'] }),
  });
}

export function useBankEntries(
  params: {
    accountId?: string;
    limit?: number;
    type?: string;
    expenseCategoryId?: string;
    from?: string;
    to?: string;
  },
  enabled = true,
): UseQueryResult<{ items: BankEntryView[] }> {
  const client = useApiClient();
  const sp = new URLSearchParams();
  if (params.accountId) sp.set('accountId', params.accountId);
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.type) sp.set('type', params.type);
  if (params.expenseCategoryId) sp.set('expenseCategoryId', params.expenseCategoryId);
  if (params.from) sp.set('from', params.from);
  if (params.to) sp.set('to', params.to);
  return useQuery({
    queryKey: ['admin-treasury', 'entries', params],
    queryFn: () =>
      client.request<{ items: BankEntryView[] }>(`/api/admin/treasury/entries?${sp.toString()}`),
    enabled,
  });
}

/** One contributing record behind a P&L line. */
export interface PnlLineItemView {
  readonly ref: string;
  readonly subRef: string | null;
  readonly at: string;
  readonly revenueInr: string | null;
  /** Null means NOT RECORDED, which is not the same as zero. */
  readonly costInr: string | null;
}

/**
 * Every row behind one line.
 *
 * Only fetched when a line is opened: it is the long answer, and
 * loading four of them on arrival would cost four table scans to show
 * something nobody had asked to see.
 */
export function usePnlLineItems(
  key: string | null,
  from: string,
  to: string,
): UseQueryResult<{ key: string; items: readonly PnlLineItemView[]; truncated: boolean }> {
  const client = useApiClient();
  // Built outside the template literal: a `??` inside an interpolation
  // is not something the route checker can resolve, and it reported the
  // path as unmatched — a gate failing on a call it could not see is a
  // gate people learn to skip.
  const safeKey = key === null ? '' : key;
  const qs = `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
  return useQuery({
    queryKey: ['admin-treasury', 'pnl-items', key, from, to],
    enabled: key !== null,
    queryFn: () =>
      client.request<{ key: string; items: readonly PnlLineItemView[]; truncated: boolean }>(
        `/api/admin/treasury/pnl/lines/${safeKey}/items${qs}`,
      ),
  });
}

/** One term of a line's arithmetic, named well enough to re-run by hand. */
export interface PnlBasisPartView {
  readonly label: string;
  /** `table.column`, plus any filter that changes the answer. */
  readonly source: string;
  readonly count: number;
  readonly amountInr: string;
}

export interface PnlLineView {
  readonly key: string;
  readonly label: string;
  readonly revenueInr: string;
  readonly costInr: string;
  readonly marginInr: string;
  readonly marginPercent: string | null;
  readonly coverage: {
    readonly priced: number;
    readonly total: number;
    readonly note: string | null;
  };
  readonly basis: {
    readonly revenue: readonly PnlBasisPartView[];
    readonly cost: readonly PnlBasisPartView[];
  };
}

export interface PnlReportView {
  readonly from: string;
  readonly to: string;
  readonly lines: readonly PnlLineView[];
  readonly grossMarginInr: string;
  readonly operatingExpensesInr: string;
  readonly netInr: string;
  readonly complete: boolean;
  /** What the report had to leave out, in words (e.g. an expense with no rate to rupees). */
  readonly warnings?: readonly string[];
  /**
   * Leg costs recorded as plain operating expenses, with no consignment
   * behind them. Null when there are none.
   */
  readonly unattributedLegCosts: {
    readonly amountInr: string;
    readonly count: number;
    readonly note: string;
  } | null;
}

export function usePnl(
  params: { from?: string; to?: string },
  enabled = true,
): UseQueryResult<PnlReportView> {
  const client = useApiClient();
  const sp = new URLSearchParams();
  if (params.from) sp.set('from', params.from);
  if (params.to) sp.set('to', params.to);
  const qs = sp.toString();
  return useQuery({
    queryKey: ['admin-treasury', 'pnl', params],
    queryFn: () => client.request<PnlReportView>(`/api/admin/treasury/pnl${qs ? `?${qs}` : ''}`),
    enabled,
  });
}

export interface ExpenseCategoryView {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly hint: string | null;
  readonly isActive: boolean;
}

export function useExpenseCategories(
  includeInactive = false,
): UseQueryResult<readonly ExpenseCategoryView[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-treasury', 'expense-categories', includeInactive],
    queryFn: () =>
      client.request<readonly ExpenseCategoryView[]>(
        `/api/admin/treasury/expense-categories${includeInactive ? '?includeInactive=true' : ''}`,
      ),
  });
}

export function useCreateExpenseCategory(): UseMutationResult<
  ExpenseCategoryView,
  Error,
  { code: string; name: string; hint?: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<ExpenseCategoryView>('/api/admin/treasury/expense-categories', {
        method: 'POST',
        body,
      }),
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: ['admin-treasury', 'expense-categories'] }),
  });
}

export function useUpdateExpenseCategory(): UseMutationResult<
  ExpenseCategoryView,
  Error,
  { categoryId: string; name?: string; hint?: string; isActive?: boolean }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ categoryId, ...body }) =>
      client.request<ExpenseCategoryView>(`/api/admin/treasury/expense-categories/${categoryId}`, {
        method: 'PATCH',
        body,
      }),
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: ['admin-treasury', 'expense-categories'] }),
  });
}

export interface InvestmentView {
  readonly id: string;
  readonly label: string;
  readonly counterparty: string;
  /** The account's currency — every amount below is in it, not in INR. */
  readonly currency: 'INR' | 'BDT';
  readonly placed: string;
  readonly returned: string;
  readonly net: string;
  readonly closedAt: string | null;
  readonly note: string | null;
  readonly createdAt: string;
}

export function useInvestments(includeClosed = false): UseQueryResult<readonly InvestmentView[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-treasury', 'investments', includeClosed],
    queryFn: () =>
      client.request<readonly InvestmentView[]>(
        `/api/admin/treasury/investments${includeClosed ? '?includeClosed=true' : ''}`,
      ),
  });
}

export function usePlaceInvestment(): UseMutationResult<
  InvestmentView,
  Error,
  {
    label: string;
    counterparty: string;
    fromAccountId: string;
    amount: string;
    placedAt: string;
    note?: string;
    /** Generated once when the form opens; reused on retry. */
    idempotencyKey?: string;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<InvestmentView>('/api/admin/treasury/investments', {
        method: 'POST',
        body,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-treasury'] }),
  });
}

export function useRecordInvestmentReturn(): UseMutationResult<
  InvestmentView,
  Error,
  {
    investmentId: string;
    toAccountId: string;
    amount: string;
    receivedAt: string;
    close?: boolean;
    /** Generated once when the form opens; reused on retry. */
    idempotencyKey?: string;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ investmentId, ...body }) =>
      client.request<InvestmentView>(`/api/admin/treasury/investments/${investmentId}/return`, {
        method: 'POST',
        body,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-treasury'] }),
  });
}

export function useRecordBankEntry(): UseMutationResult<
  { id: string },
  Error,
  {
    accountId: string;
    amountCurrency: 'INR' | 'BDT';
    type: string;
    signedAmount: string;
    ownerKind: 'SELLER' | 'CAPITAL';
    sellerId?: string;
    expenseCategoryId?: string;
    occurredAt: string;
    reference?: string;
    note?: string;
    /** One per opening of the form; a retry with it posts nothing. */
    idempotencyKey?: string;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<{ id: string }>('/api/admin/treasury/entries', { method: 'POST', body }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-treasury'] }),
  });
}

export function useRecordTransfer(): UseMutationResult<
  { id: string },
  Error,
  {
    fromAccountId: string;
    toAccountId: string;
    amountOut: string;
    amountIn: string;
    quotedRate?: string;
    sellerId?: string;
    movedAt: string;
    reference?: string;
    note?: string;
    /** One per opening of the form; a retry with it moves nothing twice. */
    idempotencyKey?: string;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<{ id: string }>('/api/admin/treasury/transfers', { method: 'POST', body }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-treasury'] }),
  });
}

export function useReconcileAccount(): UseMutationResult<
  { delta: string; entryId: string | null },
  Error,
  {
    accountId: string;
    ownerKind: 'SELLER' | 'CAPITAL';
    sellerId?: string;
    statedBalance: string;
    reason: string;
    /** The account's opening balance — left off the P&L. Capital only, once per account. */
    isOpeningBalance?: boolean;
    /** A seller's holding in a non-rupee account: its worth to their wallet, in rupees. */
    inrValue?: string;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ accountId, ...body }) =>
      client.request<{ delta: string; entryId: string | null }>(
        `/api/admin/treasury/accounts/${accountId}/reconcile`,
        { method: 'POST', body },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-treasury'] }),
  });
}

/** Money the owner put into the business or took out — equity, on no P&L line. */
export function useRecordOwnerMoney(): UseMutationResult<
  { id: string },
  Error,
  {
    accountId: string;
    direction: 'IN' | 'OUT';
    amount: string;
    occurredAt: string;
    reason: string;
    reference?: string;
    /** One per opening of the form; a retry with it posts nothing twice. */
    idempotencyKey?: string;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ accountId, ...body }) =>
      client.request<{ id: string }>(`/api/admin/treasury/accounts/${accountId}/owner-money`, {
        method: 'POST',
        body,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-treasury'] }),
  });
}

/** Relabel cash in one account between a seller and our capital — a zero-sum correction. */
export function useReclassifySellerCash(): UseMutationResult<
  { entryIds: readonly string[] },
  Error,
  {
    accountId: string;
    sellerId: string;
    direction: 'TO_CAPITAL' | 'TO_SELLER';
    amount: string;
    reason: string;
    /** In a non-rupee account: its worth to the seller's wallet, in rupees. */
    inrValue?: string;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ accountId, ...body }) =>
      client.request<{ entryIds: readonly string[] }>(
        `/api/admin/treasury/accounts/${accountId}/reclassify-seller-cash`,
        { method: 'POST', body },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-treasury'] }),
  });
}

export interface SellerHoldingView {
  readonly accountId: string;
  /**
   * The account's own label.
   *
   * Was declared `accountLabel`; the API sends `label`. Nothing had ever
   * rendered this hook, so the mismatch cost nothing and hid — the
   * route-check sees a call site and cannot see that the result is
   * unused. Verified against the live endpoint rather than either side's
   * type.
   */
  readonly label: string;
  readonly currency: 'INR' | 'BDT';
  readonly amount: string;
}

export function useSellerHoldings(
  sellerId: string | null,
): UseQueryResult<readonly SellerHoldingView[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-treasury', 'holdings', sellerId],
    enabled: sellerId !== null,
    queryFn: () =>
      client.request<readonly SellerHoldingView[]>(
        `/api/admin/treasury/sellers/${String(sellerId)}/holdings`,
      ),
  });
}

export interface LedgerLineView {
  readonly key: string;
  readonly label: string;
  readonly amountInr: string;
  readonly count: number;
  readonly meaning: string;
  /** What the line is made of; the parts sum to it and are not in any total. */
  readonly parts?: readonly LedgerLineView[];
}

export interface SellerDebtView {
  readonly sellerId: string;
  readonly companyName: string;
  readonly owedInr: string;
  readonly stockValueInr: string;
  readonly covered: boolean;
  /** What the debt is for, since the balance last went below zero. */
  readonly causes: ReadonlyArray<{ direction: string; amountInr: string }>;
  /** Paid in that same window — why the causes can exceed the balance. */
  readonly paidSinceInr: string;
  /** What they held when the run of debt started. opening − charges + paid = −owed. */
  readonly openingBalanceInr: string;
}

export interface LiabilitiesView {
  readonly owed: readonly LedgerLineView[];
  readonly owedTotalInr: string;
  readonly due: readonly LedgerLineView[];
  readonly dueTotalInr: string;
  readonly netInr: string;
  readonly sellerDebts: readonly SellerDebtView[];
}

export function useLiabilities(): UseQueryResult<LiabilitiesView> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-treasury', 'liabilities'],
    queryFn: () => client.request<LiabilitiesView>('/api/admin/treasury/liabilities'),
  });
}

export interface InstantPayAdvanceRowView {
  readonly orderId: string;
  readonly orderNumber: string;
  readonly sellerId: string;
  readonly sellerName: string;
  readonly deliveredAt: string | null;
  readonly creditedAt: string;
  readonly codInr: string;
  readonly netCreditedInr: string;
  /** Cash moved from capital for it — below the credit when part of the COD repaid a debt. */
  readonly frontedInr: string;
  readonly frontAccountId: string | null;
  readonly frontAccountLabel: string | null;
  readonly courierCode: string | null;
  readonly courierAccountId: string | null;
  readonly courierAccountLabel: string | null;
  readonly ageDays: number;
}

export interface InstantPayAdvanceGroupView {
  readonly key: string | null;
  readonly label: string;
  readonly count: number;
  readonly codInr: string;
  readonly frontedInr: string;
}

export interface InstantPayAdvancesView {
  readonly rows: readonly InstantPayAdvanceRowView[];
  readonly count: number;
  readonly totalCodInr: string;
  readonly totalNetCreditedInr: string;
  readonly totalFrontedInr: string;
  readonly bySeller: readonly InstantPayAdvanceGroupView[];
  readonly byCourierAccount: readonly InstantPayAdvanceGroupView[];
}

/**
 * Orders paid to sellers under Instant Pay that the courier has not yet
 * paid us for. `enabled` lets a page gated on a narrower permission skip
 * the request rather than render a 403 (it needs `money.treasury.view`).
 */
export function useInstantPayAdvances(
  filter: { sellerId?: string; courierAccountId?: string },
  enabled = true,
): UseQueryResult<InstantPayAdvancesView> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-treasury', 'instant-pay-advances', filter.sellerId, filter.courierAccountId],
    enabled,
    queryFn: () =>
      client.request<InstantPayAdvancesView>(
        `/api/admin/treasury/instant-pay-advances${qs({
          sellerId: filter.sellerId,
          courierAccountId: filter.courierAccountId,
        })}`,
      ),
  });
}

export function useRecordShipmentCost(): UseMutationResult<
  { actualCourierCostInr: string | null; actualRtoCostInr: string | null },
  Error,
  { shipmentId: string; forwardCostInr?: string; rtoCostInr?: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ shipmentId, ...body }) =>
      client.request<{ actualCourierCostInr: string | null; actualRtoCostInr: string | null }>(
        `/api/admin/treasury/shipments/${shipmentId}/cost`,
        { method: 'POST', body },
      ),
    // These figures ARE the delivery and returns margins.
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-treasury', 'pnl'] }),
  });
}

export function useTrackingPollHealth(enabled = true): UseQueryResult<TrackingPollHealthView> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-tracking-poll', 'health'],
    queryFn: () => client.request<TrackingPollHealthView>('/api/admin/tracking/poll/health'),
    // Gated by the caller's permission: this page's own gate is about
    // waybills, so a viewer without the tracking permission must not
    // fire this on load and collect a 403 for doing nothing.
    enabled,
    refetchInterval: 60_000,
  });
}

export function useRunTrackingPoll(): UseMutationResult<TrackingPollRunView, Error, void> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      client.request<TrackingPollRunView>('/api/admin/tracking/poll/run', { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-tracking-poll'] }),
  });
}

export function useDelhiveryStatus(): UseQueryResult<DelhiveryOpsStatusView> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-delhivery', 'status'],
    queryFn: () => client.request<DelhiveryOpsStatusView>('/api/admin/delhivery/status'),
    // Pool depth and rate budget are live operational numbers; a stale
    // reading is worse than none when you are deciding whether to refill.
    refetchInterval: 30_000,
  });
}

export function useRefillWaybillPool(): UseMutationResult<
  { fetched: number; poolAfter: number },
  Error,
  void
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      client.request<{ fetched: number; poolAfter: number }>(
        '/api/admin/delhivery/waybill-pool/refill',
        { method: 'POST' },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-delhivery'] }),
  });
}

// ───────── Preparing the Delhivery account for real parcels ─────────

/**
 * Can we actually reach Delhivery with the credential we hold?
 *
 * `reachedLiveApi` is the ONLY field worth reading. A serviceability
 * answer can be served from a local ServiceArea row, and a cached "yes"
 * looks identical to a successful call while proving nothing — in stub
 * mode this comes back false precisely so it cannot be mistaken for
 * proof.
 *
 * Read-only: it creates nothing, so it is safe to run before the first
 * real parcel, which is exactly when someone needs it.
 */
export interface DelhiveryPinDetail {
  readonly pincode: string;
  readonly serviceable: boolean;
  readonly codAvailable: boolean | null;
  readonly prepaidAvailable: boolean | null;
  readonly city: string | null;
  readonly state: string | null;
}

export interface DelhiveryConnectivityView {
  readonly reachedLiveApi: boolean;
  readonly stubMode: boolean;
  readonly pincode: string | null;
  readonly detail: DelhiveryPinDetail | null;
  readonly error: string | null;
}

export function useDelhiveryConnectivity(): UseMutationResult<
  DelhiveryConnectivityView,
  Error,
  { pincode?: string }
> {
  const client = useApiClient();
  return useMutation({
    // A mutation, not a query: it spends a real call against the
    // account's rate budget, so it happens when somebody asks for it
    // and never on render.
    mutationFn: ({ pincode }) =>
      client.request<DelhiveryConnectivityView>(
        `/api/admin/delhivery/connectivity${
          pincode === undefined || pincode.trim() === ''
            ? ''
            : `?pincode=${encodeURIComponent(pincode.trim())}`
        }`,
      ),
  });
}

/**
 * Registering one of our warehouses as a Delhivery pickup location.
 *
 * Mirrors `RegisterCourierWarehouseDto`. The same body serves register
 * and update — on update the name identifies WHICH location to change,
 * which is why it cannot itself be changed.
 */
export interface RegisterCourierWarehouseBody {
  readonly name: string;
  readonly phone: string;
  readonly pin: string;
  readonly address?: string;
  readonly city?: string;
  readonly email?: string;
  readonly registeredName?: string;
  readonly returnAddress: string;
  readonly returnCity?: string;
  readonly returnPin?: string;
  readonly returnState?: string;
}

export interface WarehouseRegistrationOutcome {
  readonly success: boolean;
  readonly name: string;
  readonly message: string | null;
}

/**
 * Two hooks rather than one with a computed method.
 *
 * Registering is permanent and updating is not, which is reason enough
 * to keep them apart — but it is also what the route check needs: a
 * `method:` it cannot read statically resolves to GET, and the scan
 * reported a call to a route that does not exist. A dynamic verb hides
 * from every static reader, including the next person.
 *
 * Neither invalidates anything: Delhivery exposes no "list my pickup
 * locations" endpoint, so we hold no copy of this to go stale. The
 * record of what was sent is the audit log.
 */
export function useRegisterCourierWarehouse(): UseMutationResult<
  WarehouseRegistrationOutcome,
  Error,
  RegisterCourierWarehouseBody
> {
  const client = useApiClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<WarehouseRegistrationOutcome>('/api/admin/courier-ops/warehouses', {
        method: 'POST',
        body,
      }),
  });
}

export function useUpdateCourierWarehouse(): UseMutationResult<
  WarehouseRegistrationOutcome,
  Error,
  RegisterCourierWarehouseBody
> {
  const client = useApiClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<WarehouseRegistrationOutcome>('/api/admin/courier-ops/warehouses', {
        method: 'PUT',
        body,
      }),
  });
}

// ───────── Courier ops per shipment (D1–D7 → courier-ops) ─────────

export interface ShipmentInsight {
  readonly shipment: {
    readonly shipmentId: string;
    readonly shipmentNumber: string;
    readonly awbNumber: string | null;
    readonly courierCode: string;
    readonly isManualCourier: boolean;
    readonly originPin: string | null;
    readonly destinationPin: string;
    readonly chargeableWeightGrams: number;
    readonly declaredValueInr: string;
    readonly isCod: boolean;
  };
  readonly tat: {
    readonly tatDays: number | null;
    readonly mode: string;
    readonly fromLiveApi: boolean;
    readonly message: string | null;
  } | null;
  readonly cost: {
    readonly totalInr: string;
    // NULLABLE because Shiprocket quotes one number where Delhivery
    // itemises. Zero would render as a measured "COD fee ₹0.00" on a
    // COD parcel that certainly has one.
    readonly deliveryInr: string | null;
    readonly codFeeInr: string | null;
    readonly taxInr: string | null;
    readonly zone: string | null;
    readonly chargedWeightGrams: number | null;
    readonly volumetricDivisor: number | null;
    readonly fromLiveApi: boolean;
    readonly components: Readonly<Record<string, string>>;
  } | null;
  readonly unavailable: readonly string[];
}

export interface NdrReadiness {
  readonly eligible: boolean;
  readonly reason: string | null;
  readonly nslCode: string | null;
  readonly attemptCount: number;
}

export interface ActionOutcome {
  readonly success: boolean;
  readonly awbNumber: string;
  readonly message: string | null;
}

export interface NdrOutcome extends ActionOutcome {
  readonly uplId: string | null;
  readonly nslCode: string | null;
  readonly attemptCount: number;
}

// The `/api` prefix is NOT optional: ApiClient's baseUrl is '' and the
// admin app proxies only `/api/*` (app/api/[...path]/route.ts). Without
// it these seven calls resolved against the Next origin and 404'd — the
// whole courier-ops panel was dead. CI's check-frontend-routes.py could
// not see it, because that script only inspects literals STARTING with
// `/api/`, so an omitted prefix is invisible to the check written to
// catch omitted prefixes.
const opsBase = (shipmentId: string): string => `/api/admin/courier-ops/shipments/${shipmentId}`;

export function useShipmentInsight(shipmentId: string | null): UseQueryResult<ShipmentInsight> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['courier-ops', 'insight', shipmentId],
    enabled: shipmentId !== null,
    // A live courier lookup per call; do not re-fire it on every focus.
    staleTime: 5 * 60_000,
    queryFn: () => client.request<ShipmentInsight>(`${opsBase(shipmentId ?? '')}/insight`),
  });
}

export function useNdrReadiness(
  shipmentId: string | null,
  action: 'RE-ATTEMPT' | 'PICKUP_RESCHEDULE' = 'RE-ATTEMPT',
): UseQueryResult<NdrReadiness> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['courier-ops', 'ndr-readiness', shipmentId, action],
    enabled: shipmentId !== null,
    queryFn: () =>
      client.request<NdrReadiness>(
        `${opsBase(shipmentId ?? '')}/ndr-readiness?action=${encodeURIComponent(action)}`,
      ),
  });
}

/** What the courier was given for this parcel (GET …/recipient). */
export interface CourierRecipientView {
  readonly name: string;
  readonly phone: string;
  readonly address: string;
  readonly addressLine2: string | null;
  readonly city: string;
  readonly state: string;
  readonly pincode: string;
  readonly corrected: { readonly at: string; readonly fields: readonly string[] } | null;
}

export function useCourierRecipient(
  shipmentId: string,
  enabled: boolean,
): UseQueryResult<CourierRecipientView> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['courier-ops', 'recipient', shipmentId],
    enabled,
    queryFn: () => client.request<CourierRecipientView>(`${opsBase(shipmentId)}/recipient`),
  });
}

export function useFetchDocument(): UseMutationResult<
  { url: string | null; message: string | null; docType: string },
  Error,
  { shipmentId: string; docType: string }
> {
  const client = useApiClient();
  return useMutation({
    mutationFn: ({ shipmentId, docType }) =>
      client.request<{ url: string | null; message: string | null; docType: string }>(
        `${opsBase(shipmentId)}/document?docType=${encodeURIComponent(docType)}`,
      ),
  });
}

export function useEditShipment(): UseMutationResult<
  ActionOutcome,
  Error,
  {
    shipmentId: string;
    name?: string;
    phone?: string;
    address?: string;
    productsDesc?: string;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ shipmentId, ...body }) =>
      client.request<ActionOutcome>(`${opsBase(shipmentId)}/edit`, {
        method: 'POST',
        body,
      }),
    onSuccess: (_r, { shipmentId }) => {
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
      void qc.invalidateQueries({ queryKey: ['courier-ops', 'recipient', shipmentId] });
    },
  });
}

export function useCancelWithCourier(): UseMutationResult<
  ActionOutcome,
  Error,
  { shipmentId: string; reason: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ shipmentId, reason }) =>
      client.request<ActionOutcome>(`${opsBase(shipmentId)}/cancel`, {
        method: 'POST',
        body: { reason },
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-orders'] }),
  });
}

/** A voided shipment's waybill cancelled with the courier OUTSIDE Skydrop
 *  (their portal, a call) — recorded without calling the courier. */
export function useRecordCancelledOutside(): UseMutationResult<
  ActionOutcome,
  Error,
  { shipmentId: string; reason: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ shipmentId, reason }) =>
      client.request<ActionOutcome>(`${opsBase(shipmentId)}/cancelled-outside`, {
        method: 'POST',
        body: { reason },
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-orders'] }),
  });
}

export function useAttachEwaybill(): UseMutationResult<
  ActionOutcome,
  Error,
  { shipmentId: string; invoiceNumber: string; ewaybillNumber: string }
> {
  const client = useApiClient();
  return useMutation({
    mutationFn: ({ shipmentId, ...body }) =>
      client.request<ActionOutcome>(`${opsBase(shipmentId)}/ewaybill`, {
        method: 'POST',
        body,
      }),
  });
}

export function useNdrAction(): UseMutationResult<
  NdrOutcome,
  Error,
  { shipmentId: string; action: 'RE-ATTEMPT' | 'PICKUP_RESCHEDULE' }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ shipmentId, action }) =>
      client.request<NdrOutcome>(`${opsBase(shipmentId)}/ndr-action`, {
        method: 'POST',
        body: { action },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['courier-ops', 'ndr-readiness'] });
      void qc.invalidateQueries({ queryKey: ['admin-ndr-watch'] });
    },
  });
}

// ───────── Pickup requests (D6) ─────────

export interface PickupRequestView {
  readonly id: string;
  readonly courierCode: string;
  readonly warehouseId: string;
  readonly warehouseName: string | null;
  readonly pickupLocationName: string;
  readonly pickupDate: string;
  readonly pickupTime: string;
  readonly expectedPackageCount: number;
  readonly status: 'REQUESTED' | 'FAILED' | 'CLOSED' | 'CANCELLED';
  readonly courierPickupId: string | null;
  readonly courierMessage: string | null;
  readonly createdAt: string;
}

export function usePickupRequests(): UseQueryResult<readonly PickupRequestView[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['courier-pickups', 'list'],
    queryFn: () => client.request<readonly PickupRequestView[]>('/api/admin/courier-ops/pickups'),
  });
}

export function useRaisePickup(): UseMutationResult<
  PickupRequestView,
  Error,
  {
    warehouseId: string;
    /** WHICH courier's van. Omitted means Delhivery, which is what this
     *  screen asked for before the field existed. */
    courierCode?: 'delhivery' | 'shiprocket';
    pickupDate: string;
    pickupTime: string;
    expectedPackageCount: number;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<PickupRequestView>('/api/admin/courier-ops/pickups', {
        method: 'POST',
        body,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['courier-pickups'] }),
  });
}

export function useClosePickup(): UseMutationResult<
  PickupRequestView,
  Error,
  { requestId: string; status: 'CLOSED' | 'CANCELLED' | 'FAILED' }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, status }) =>
      client.request<PickupRequestView>(`/api/admin/courier-ops/pickups/${requestId}`, {
        method: 'PATCH',
        body: { status },
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['courier-pickups'] }),
  });
}

export function useReleasePickupDay(): UseMutationResult<
  { released: boolean },
  Error,
  { requestId: string; reason: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, reason }) =>
      client.request<{ released: boolean }>(
        `/api/admin/courier-ops/pickups/${requestId}/release-day`,
        {
          method: 'POST',
          body: { reason },
        },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['courier-pickups'] }),
  });
}

export interface WarehouseOption {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly status: string;
}

/**
 * SELF-GATING. These three are LOOKUPS — a warehouse picker, a seller
 * picker, a courier-account picker — dropped into pages all over the
 * app, most of which are gated on something else entirely. Asking each
 * of a dozen call sites to remember the permission is how one of them
 * forgets, and the symptom is a 403 on a page that was otherwise fine.
 *
 * So the check lives in the hook. Somebody without the permission gets
 * an empty list and no request, and the dropdown renders with no
 * options — which is the truth: there is nothing here they may choose
 * from. Callers already handle `data === undefined` because that is also
 * the loading state.
 */
export function useWarehouseOptions(): UseQueryResult<readonly WarehouseOption[]> {
  const client = useApiClient();
  const canRead = usePermission('warehouse.view');
  return useQuery({
    enabled: canRead,
    queryKey: ['admin-warehouses', 'options'],
    staleTime: 10 * 60_000,
    queryFn: () => client.request<readonly WarehouseOption[]>('/api/admin/warehouses'),
  });
}

// ───────── Margin report (real courier cost) ─────────

export interface MarginRow {
  readonly shipmentId: string;
  readonly shipmentNumber: string;
  readonly awbNumber: string | null;
  readonly orderId: string | null;
  readonly lane: string;
  readonly billedToSellerInr: string;
  readonly actualCourierCostInr: string;
  readonly marginInr: string;
  readonly marginPercent: string;
  readonly lossMaking: boolean;
  readonly assumedCostInr: string | null;
  readonly assumptionDriftInr: string | null;
}

export interface MarginReport {
  readonly generatedAt: string;
  readonly sampledShipments: number;
  readonly totalBilledInr: string;
  readonly totalActualCostInr: string;
  readonly totalMarginInr: string;
  readonly lossMakingCount: number;
  readonly rows: readonly MarginRow[];
  readonly skipped: readonly { shipmentId: string; reason: string }[];
}

export function useMarginReport(limit: number, enabled: boolean): UseQueryResult<MarginReport> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-margin', 'report', limit],
    // Explicitly opt-in: every row is a live rate-limited courier call,
    // so this must not fire just because a page mounted.
    enabled,
    staleTime: 15 * 60_000,
    queryFn: () =>
      client.request<MarginReport>(`/api/admin/courier-ops/margin-report?limit=${limit}`),
  });
}

/**
 * The same report from costs already recorded.
 *
 * Fires on mount, unlike the live one: it contacts no courier, writes
 * nothing, and reads a column we have been filling in all along. The
 * page opening on "Not run yet" over data it already had was the bug.
 */
export function useStoredMarginReport(limit: number, enabled = true): UseQueryResult<MarginReport> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-margin', 'stored', limit],
    enabled,
    queryFn: () =>
      client.request<MarginReport>(`/api/admin/courier-ops/margin-report/stored?limit=${limit}`),
  });
}

// ───────── One unit's whole history (R4 trace) ─────────

/**
 * Where a single unit has been.
 *
 * The endpoint has existed since R4 and nothing called it, which only
 * started to matter now that a seller can actually switch a SKU to
 * STRICT. It answers the question somebody asks holding a returned item
 * with a barcode on it — has this been dispatched, did it come back
 * before, is it even ours — and no other screen can answer it.
 */
export interface UnitTraceEvent {
  readonly fromStatus: string | null;
  readonly toStatus: string;
  /** Which gate moved it: PICK, PACK, DISPATCH, RTO_RECEIVE, ... */
  readonly gate: string;
  readonly at: string;
  readonly shipmentId: string | null;
  readonly note: string | null;
}

export interface UnitTrace {
  /** null when no unit with that serial belongs to this seller. */
  readonly unit: StuckUnitRow | null;
  readonly events: readonly UnitTraceEvent[];
}

export function useUnitTrace(sellerId: string, serialBarcode: string): UseQueryResult<UnitTrace> {
  const client = useApiClient();
  const serial = serialBarcode.trim();
  return useQuery({
    queryKey: ['admin-units', 'trace', sellerId, serial],
    // Only ask once there is something to ask about: an empty lookup
    // renders "no such unit", which reads as an answer rather than as
    // a question nobody put.
    enabled: sellerId !== '' && serial !== '',
    queryFn: () =>
      client.request<UnitTrace>(
        `/api/admin/stock-units/trace/${sellerId}/${encodeURIComponent(serial)}`,
      ),
  });
}

// ───────── Serialized-unit discrepancies, admin side (R4) ─────────

export interface SellerDiscrepancySummary {
  readonly sellerId: string;
  readonly companyName: string | null;
  readonly stuckUnits: number;
  readonly unresolvedDispatched: number;
  readonly countMismatches: number;
  readonly needsAttention: number;
  readonly thresholds: {
    readonly stuckSlaHours: number;
    readonly dispatchedUnresolvedDays: number;
  };
}

export interface DiscrepancyTriage {
  readonly generatedAt: string;
  readonly sellers: readonly SellerDiscrepancySummary[];
  readonly totalNeedsAttention: number;
  readonly truncated: boolean;
  readonly examined: number;
}

export interface StuckUnitRow {
  readonly stockUnitId: string;
  readonly serialBarcode: string;
  readonly variantId: string;
  readonly skuCode: string | null;
  readonly status: StockUnitStatus;
  readonly warehouseId: string;
  readonly hoursInStatus: number;
  readonly lastScanAt: string | null;
  readonly shipmentId: string | null;
}

export interface UnitCountMismatchRow {
  readonly variantId: string;
  readonly skuCode: string | null;
  readonly warehouseId: string;
  readonly unitsInStock: number;
  readonly qtyOnHand: number;
  readonly delta: number;
}

export interface UnitDiscrepancyReport {
  readonly sellerId: string;
  readonly generatedAt: string;
  readonly thresholds: {
    readonly stuckSlaHours: number;
    readonly dispatchedUnresolvedDays: number;
  };
  readonly stuckUnits: readonly StuckUnitRow[];
  readonly unresolvedDispatched: readonly StuckUnitRow[];
  readonly retiredUnits: readonly StuckUnitRow[];
  readonly countMismatches: readonly UnitCountMismatchRow[];
}

export function useUnitTriage(): UseQueryResult<DiscrepancyTriage> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-units', 'triage'],
    queryFn: () => client.request<DiscrepancyTriage>('/api/admin/stock-units/triage'),
  });
}

export function useSellerUnitReport(
  sellerId: string | null,
): UseQueryResult<UnitDiscrepancyReport> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-units', 'report', sellerId],
    enabled: sellerId !== null,
    queryFn: () =>
      client.request<UnitDiscrepancyReport>(
        `/api/admin/stock-units/discrepancies/${sellerId ?? ''}`,
      ),
  });
}

// ───────── Held-stock reviews, admin side (R5) ─────────

export interface AdminReviewRow {
  readonly id: string;
  readonly sellerId: string;
  readonly orderId: string;
  readonly status: EarlyReservationReviewStatus;
  readonly attemptCount: number;
  readonly heldQty: number;
  readonly note: string | null;
  readonly resolvedAt: string | null;
  readonly createdAt: string;
}

export function useAdminHoldReviews(query: {
  status?: string;
  sellerId?: string;
}): UseQueryResult<readonly AdminReviewRow[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-hold-reviews', 'list', query],
    queryFn: () =>
      client.request<readonly AdminReviewRow[]>(`/api/admin/early-reservation-reviews${qs(query)}`),
  });
}

// ───────── Courier escalation: outbox + write-mode (Phase 3/4) ─────────

export interface OpsQueueItem {
  readonly id: string;
  readonly escalationId: string;
  readonly kind: 'COMMENT' | 'RAISE_TICKET';
  readonly status: 'PENDING' | 'SENDING' | 'SENT_UNCONFIRMED' | 'CONFIRMED' | 'FAILED';
  readonly body: string;
  readonly categoryId: string | null;
  readonly awbNumber: string | null;
  readonly externalTicketId: string | null;
  readonly orderId: string | null;
  readonly sellerId: string | null;
  readonly sellerName: string | null;
  readonly deepLink: string;
  /** The courier that carried the parcel — whose desk this goes to. */
  readonly courierCode: string;
  readonly courierName: string;
  readonly supportPanelUrl: string | null;
  readonly supportEmail: string | null;
  readonly supportEmailSettingKey: string;
  readonly supportHowTo: string;
  readonly claimedByStaffId: string | null;
  readonly claimExpiresAt: string | null;
  readonly createdAt: string;
  readonly lastError: string | null;
}

export interface OpsQueueCounts {
  readonly pending: number;
  readonly sending: number;
  readonly sentUnconfirmed: number;
  readonly confirmedToday: number;
  readonly failedToday: number;
}

export interface CourierChannelView {
  readonly settings: {
    readonly courierCode: string;
    readonly writeMode: 'MANUAL' | 'SUPERVISED' | 'AUTO';
    /** The browser tier's own switch — separate from writeMode by design. */
    readonly portalMode: PortalMode;
    readonly autoCategories: readonly string[];
    readonly pausedUntil: string | null;
    readonly pauseReason: string | null;
    readonly effectivelyPaused: boolean;
    readonly updatedAt: string;
  };
  readonly capabilities: Record<string, boolean>;
  readonly lockedCategoryLabels: readonly string[];
  readonly counts: OpsQueueCounts;
}

export function useCourierOutbox(): UseQueryResult<OpsQueueItem[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['courier-escalation', 'outbox'],
    queryFn: () => client.request<OpsQueueItem[]>('/api/admin/courier-escalation/outbox'),
    // A claim lease is ten minutes; a stale queue shows work someone
    // else already took.
    refetchInterval: 20_000,
  });
}

export function useCourierChannel(): UseQueryResult<CourierChannelView> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['courier-escalation', 'channel'],
    queryFn: () => client.request<CourierChannelView>('/api/admin/courier-escalation/channel'),
    refetchInterval: 30_000,
  });
}

export function useClaimOutboxItem(): UseMutationResult<OpsQueueItem, Error, string> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) =>
      client.request<OpsQueueItem>(`/api/admin/courier-escalation/outbox/${itemId}/claim`, {
        method: 'POST',
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['courier-escalation'] }),
  });
}

export function useMarkOutboxSent(): UseMutationResult<
  { ok: true },
  Error,
  { itemId: string; externalTicketId?: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, externalTicketId }) =>
      client.request<{ ok: true }>(`/api/admin/courier-escalation/outbox/${itemId}/mark-sent`, {
        method: 'POST',
        body: externalTicketId === undefined ? {} : { externalTicketId },
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['courier-escalation'] }),
  });
}

export function useReleaseOutboxItem(): UseMutationResult<{ ok: true }, Error, string> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) =>
      client.request<{ ok: true }>(`/api/admin/courier-escalation/outbox/${itemId}/release`, {
        method: 'POST',
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['courier-escalation'] }),
  });
}

/**
 * Run the outbox reconciler now.
 *
 * A SENT_UNCONFIRMED item is one we handed to Delhivery without learning
 * whether it landed, and the reconciler is what asks them. A BullMQ
 * sweep already does this on a schedule — this is the manual trigger for
 * an operator looking at the Unconfirmed count right now, the same shape
 * as `AwbGenerationJobService.processManifest` being public.
 *
 * `readBackUnavailable` is the field that decides whether the answer
 * means anything: if we could not read state back from Delhivery, then
 * "still unknown" is our own ignorance rather than a fact about them.
 */
export interface ReconcileSummary {
  readonly examined: number;
  readonly confirmed: number;
  readonly returnedToQueue: number;
  readonly stillUnknown: number;
  readonly leasesReclaimed: number;
  readonly readBackUnavailable: boolean;
}

export function useReconcileOutbox(): UseMutationResult<ReconcileSummary, Error, void> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      client.request<ReconcileSummary>('/api/admin/courier-escalation/reconcile', {
        method: 'POST',
      }),
    // It moves items between states, so every count and list on the
    // console is stale the moment it returns.
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['courier-escalation'] }),
  });
}

export function useRequestModeChange(): UseMutationResult<
  { challengeId: string; expiresAt: string },
  Error,
  { writeMode: string; autoCategories: string[]; reason: string }
> {
  const client = useApiClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<{ challengeId: string; expiresAt: string }>(
        '/api/admin/courier-escalation/channel/mode/request',
        { method: 'POST', body },
      ),
  });
}

export function useConfirmModeChange(): UseMutationResult<
  CourierChannelView['settings'],
  Error,
  { challengeId: string; code: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<CourierChannelView['settings']>(
        '/api/admin/courier-escalation/channel/mode/confirm',
        { method: 'POST', body },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['courier-escalation'] }),
  });
}

export function usePauseCourierChannel(): UseMutationResult<
  CourierChannelView['settings'],
  Error,
  { minutes: number; reason: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<CourierChannelView['settings']>(
        '/api/admin/courier-escalation/channel/pause',
        {
          method: 'POST',
          body,
        },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['courier-escalation'] }),
  });
}

/**
 * Turn the browser channel LIVE, or back to SHADOW.
 *
 * The OFF direction is why this exists: `portalMode` had no setter at
 * all, so the only way to stop a browser acting in your name was a
 * database console. A kill switch you cannot reach is not one.
 */
/**
 * The three states of the browser channel.
 *
 * OFF is not a louder SHADOW: SHADOW still signs in and reads in order
 * to prepare work it then withholds, so it keeps a live session against
 * somebody else's portal and keeps failing at 3am about work nobody is
 * waiting for. OFF opens nothing.
 */
export type PortalMode = 'OFF' | 'SHADOW' | 'LIVE';

export function useSetPortalMode(): UseMutationResult<
  CourierChannelView['settings'],
  Error,
  { portalMode: PortalMode; reason: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<CourierChannelView['settings']>(
        '/api/admin/courier-escalation/channel/portal-mode',
        { method: 'POST', body },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['courier-escalation'] }),
  });
}

export function useResumeCourierChannel(): UseMutationResult<
  CourierChannelView['settings'],
  Error,
  void
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      client.request<CourierChannelView['settings']>(
        '/api/admin/courier-escalation/channel/resume',
        { method: 'POST' },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['courier-escalation'] }),
  });
}

// ── courier conversations, the pattern library, and what the portal did ──
//
// Every one of these reads a table that, until these hooks existed, had a
// writer and no reader. A shadow portal run that nobody can look at is not
// a dry run; it is a log file on a server.

export interface CourierThreadMessage {
  readonly id: string;
  readonly direction: 'INBOUND' | 'OUTBOUND';
  readonly channel: string;
  /** VERBATIM. Never rewritten, never translated, never summarised. */
  readonly body: string;
  readonly occurredAt: string;
  readonly state: string | null;
  readonly templateCode: string | null;
  readonly needsReview: boolean;
}

/** Where a person raises a courier's tickets by hand — any courier. */
export interface CourierSupportDesk {
  readonly courierCode: string;
  readonly courierName: string;
  readonly panelUrl: string | null;
  readonly ticketUrl: string | null;
  readonly supportEmail: string | null;
  readonly supportEmailSettingKey: string;
  readonly howTo: string;
  readonly canSendAutomatically: boolean;
}

export interface CourierThread {
  readonly id: string;
  readonly ticketId: string;
  readonly externalTicketId: string | null;
  readonly awbNumber: string | null;
  readonly courierCode: string;
  /** The admin endpoints attach it; absent on older payloads. */
  readonly desk?: CourierSupportDesk;
  readonly state: string | null;
  readonly lastMessageAt: string | null;
  readonly needsReviewAt: string | null;
  readonly pendingOutbound: number;
  readonly messages: readonly CourierThreadMessage[];
}

export interface CourierEscalationRow {
  readonly id: string;
  readonly awbNumber: string | null;
  readonly externalTicketId: string | null;
  readonly courierCode: string;
  readonly courierName: string;
  readonly state: string | null;
  readonly lastMessageAt: string | null;
  readonly needsReviewAt: string | null;
  readonly sellerName: string | null;
  readonly messageCount: number;
}

export interface CourierTemplateCandidate {
  readonly id: string;
  readonly body: string;
  readonly seenCount: number;
  readonly status: string;
  readonly suggestedRegex: string | null;
  readonly suggestedState: string | null;
  readonly firstSeenAt: string;
  readonly lastSeenAt: string;
}

export interface CourierTemplate {
  readonly id: string;
  readonly code: string;
  readonly pattern: string;
  readonly state: string;
  readonly action: string | null;
  readonly priority: number;
  readonly isActive: boolean;
}

export interface CourierPortalRun {
  readonly id: string;
  readonly kind: string;
  readonly mode: string;
  readonly outcome: string;
  readonly detail: string | null;
  readonly startedAt: string;
}

export interface CourierTaxonomyRow {
  readonly externalId: string;
  readonly label: string;
  readonly isHumanOnly: boolean;
  readonly lastSeenAt: string;
}

export function useCourierEscalations(): UseQueryResult<CourierEscalationRow[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['courier-escalation', 'escalations'],
    queryFn: () =>
      client.request<CourierEscalationRow[]>('/api/admin/courier-escalation/escalations'),
    refetchInterval: 30_000,
  });
}

export function useCourierThread(escalationId: string | null): UseQueryResult<CourierThread> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['courier-escalation', 'thread', escalationId],
    queryFn: () =>
      client.request<CourierThread>(
        `/api/admin/courier-escalation/escalations/${escalationId ?? ''}`,
      ),
    enabled: escalationId !== null,
  });
}

export function useReplyToCourierAsStaff(): UseMutationResult<
  { messageId: string; outboxItemId: string | null },
  Error,
  { escalationId: string; body: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ escalationId, body }) =>
      client.request<{ messageId: string; outboxItemId: string | null }>(
        `/api/admin/courier-escalation/escalations/${escalationId}/reply`,
        { method: 'POST', body: { body } },
      ),
    // The reply lands in the thread AND in the outbox — both views move.
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['courier-escalation'] }),
  });
}

/**
 * Record what the courier told us.
 *
 * The other half of the MANUAL channel: outbound is drafted here and
 * sent by hand in Delhivery's own portal, and their answer has to be
 * typed back in or the seller never hears it.
 */
/**
 * The courier conversation for a ticket, or null if none is open.
 *
 * Ops works the TICKET queue, so the conversation has to be reachable
 * from there. Reaching it only from the threads list meant a ticket
 * nobody had opened a thread on had no route to the courier at all.
 */
/** Reply to the seller on a ticket. They read it on their own page. */
export function useReplyToSellerOnTicket(): UseMutationResult<
  { ticketId: string; at: string },
  Error,
  { ticketId: string; note: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ticketId, note }) =>
      client.request<{ ticketId: string; at: string }>(`/api/admin/tickets/${ticketId}/notes`, {
        method: 'POST',
        body: { note },
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-tickets'] }),
  });
}

/**
 * TKT-2 — record that we have passed one of the seller's messages to
 * the courier. The seller sees the same thing change on their own page.
 */
export function useMarkTicketMessageRelayed(): UseMutationResult<
  { ticketEventId: string; relayedAt: string; alreadyRelayed: boolean },
  Error,
  { ticketId: string; eventId: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ticketId, eventId }) =>
      client.request<{ ticketEventId: string; relayedAt: string; alreadyRelayed: boolean }>(
        `/api/admin/tickets/${ticketId}/events/${eventId}/relayed`,
        { method: 'POST' },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-tickets'] }),
  });
}

/** One ticket, in full — for the detail page. */
export function useAdminTicket(ticketId: string): UseQueryResult<TicketView> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-tickets', 'detail', ticketId],
    queryFn: () => client.request<TicketView>(`/api/admin/tickets/${ticketId}`),
  });
}

export function useCourierThreadForTicket(
  ticketId: string | null,
): UseQueryResult<{ id: string; awbNumber: string | null } | null> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['courier-escalation', 'by-ticket', ticketId],
    enabled: ticketId !== null,
    queryFn: () =>
      client.request<{ id: string; awbNumber: string | null } | null>(
        `/api/admin/courier-escalation/by-ticket/${ticketId ?? ''}`,
      ),
  });
}

export function useRecordCourierReply(): UseMutationResult<
  { messageId: string },
  Error,
  { escalationId: string; body: string; occurredAt?: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ escalationId, body, occurredAt }) =>
      client.request<{ messageId: string }>(
        `/api/admin/courier-escalation/escalations/${escalationId}/inbound`,
        { method: 'POST', body: occurredAt === undefined ? { body } : { body, occurredAt } },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['courier-escalation'] }),
  });
}

/** Start a courier conversation on a ticket that has none. Idempotent. */
export function useOpenCourierEscalation(): UseMutationResult<
  { id: string; created: boolean },
  Error,
  { ticketId: string; awbNumber?: string; courierCode?: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ticketId, awbNumber, courierCode }) =>
      client.request<{ id: string; created: boolean }>(
        `/api/admin/courier-escalation/tickets/${ticketId}/open`,
        { method: 'POST', body: { awbNumber, courierCode } },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['courier-escalation'] });
      void qc.invalidateQueries({ queryKey: ['tickets'] });
    },
  });
}

export function useCourierTemplateCandidates(): UseQueryResult<CourierTemplateCandidate[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['courier-escalation', 'template-candidates'],
    queryFn: () =>
      client.request<CourierTemplateCandidate[]>(
        '/api/admin/courier-escalation/template-candidates',
      ),
  });
}

export function useCourierTemplates(): UseQueryResult<CourierTemplate[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['courier-escalation', 'templates'],
    queryFn: () => client.request<CourierTemplate[]>('/api/admin/courier-escalation/templates'),
  });
}

export function usePromoteCandidate(): UseMutationResult<
  CourierTemplate,
  Error,
  {
    candidateId: string;
    code: string;
    pattern: string;
    state: string;
    action?: string;
    priority?: number;
    notes?: string;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ candidateId, ...body }) =>
      client.request<CourierTemplate>(
        `/api/admin/courier-escalation/template-candidates/${candidateId}/promote`,
        { method: 'POST', body },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['courier-escalation'] }),
  });
}

export function useRejectCandidate(): UseMutationResult<
  { ok: true },
  Error,
  { candidateId: string; notes?: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ candidateId, notes }) =>
      client.request<{ ok: true }>(
        `/api/admin/courier-escalation/template-candidates/${candidateId}/reject`,
        { method: 'POST', body: notes === undefined ? {} : { notes } },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['courier-escalation'] }),
  });
}

export function useCourierPortalRuns(): UseQueryResult<CourierPortalRun[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['courier-escalation', 'portal-runs'],
    queryFn: () => client.request<CourierPortalRun[]>('/api/admin/courier-escalation/portal-runs'),
    refetchInterval: 60_000,
  });
}

export function useCourierTaxonomy(): UseQueryResult<CourierTaxonomyRow[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['courier-escalation', 'taxonomy'],
    queryFn: () => client.request<CourierTaxonomyRow[]>('/api/admin/courier-escalation/taxonomy'),
  });
}

// ───────── Wallet top-ups (WAL-2) ─────────

/**
 * The queue where money enters a seller's wallet.
 *
 * WAL-2: a seller declaring a transfer is a claim. Accepting it is the
 * moment the wallet is credited, and it is guarded on PENDING with a
 * UNIQUE wallet_entry_id behind it, so a double-click cannot pay twice.
 *
 * Both these endpoints and the seller's submit side shipped with no
 * caller at all — so a seller could not claim a transfer and nobody
 * could accept one, while COD was the only way a balance could rise.
 */
export interface AdminTopupView {
  readonly id: string;
  readonly sellerId: string;
  readonly sellerName: string | null;
  readonly bankLabel: string;
  readonly bankName: string;
  readonly bankAccountName: string;
  readonly bankAccountNumber: string;
  readonly bankBranchName: string | null;
  readonly sellerCompanyName: string | null;
  readonly reviewedByEmail: string | null;
  readonly currency: string;
  readonly amount: string;
  readonly transactionRef: string | null;
  readonly hasProof: boolean;
  readonly status: string;
  readonly reviewNote: string | null;
  readonly reviewedAt: string | null;
  readonly createdAt: string;
}

export function useAdminTopups(status?: string): UseQueryResult<readonly AdminTopupView[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-topups', status ?? 'all'],
    queryFn: () =>
      client.request<readonly AdminTopupView[]>(
        `/api/admin/wallet/topups${status ? `?status=${encodeURIComponent(status)}` : ''}`,
      ),
  });
}

/** A short-lived link to the uploaded receipt. Fetched on demand rather
 *  than listed: it is a presigned URL and should not sit in a payload. */
export function useTopupProofUrl(): UseMutationResult<{ url: string }, Error, { topupId: string }> {
  const client = useApiClient();
  return useMutation({
    mutationFn: ({ topupId }) =>
      client.request<{ url: string }>(`/api/admin/wallet/topups/${topupId}/proof-url`),
  });
}

export function useAcceptTopup(): UseMutationResult<
  AdminTopupView,
  Error,
  { topupId: string; note?: string }
> {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ topupId, ...body }) =>
      client.request<AdminTopupView>(`/api/admin/wallet/topups/${topupId}/accept`, {
        method: 'POST',
        body,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-topups'] });
      // This one actually moves money.
      void queryClient.invalidateQueries({ queryKey: ['admin-wallet'] });
    },
  });
}

export function useRejectTopup(): UseMutationResult<
  AdminTopupView,
  Error,
  { topupId: string; reason: string }
> {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ topupId, ...body }) =>
      client.request<AdminTopupView>(`/api/admin/wallet/topups/${topupId}/reject`, {
        method: 'POST',
        body,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-topups'] });
    },
  });
}

// ───────── Seller bank-detail change review ─────────

/**
 * The queue where a seller's withdrawal destination is allowed to move.
 *
 * ── WHY IT IS A QUEUE AND NOT AN EDIT ────────────────────────────────
 * Bank details are where a seller's money is sent, so whoever gets into
 * a seller account can redirect the withdrawals by typing six fields. A
 * FIRST add writes straight through — there is nothing to steal yet and
 * making a new seller wait buys nothing. Every EDIT after that becomes
 * a PENDING request that lands here, and the live details are untouched
 * until somebody approves it.
 *
 * Withdrawals CONTINUE to the old account while a request waits. A pending
 * change is not yet a fact, and freezing a seller's money because they
 * asked a question would punish them for asking.
 *
 * ── MASKED ON BOTH SIDES ─────────────────────────────────────────────
 * The account number arrives masked in `current` AND in `proposed` —
 * this screen is a review, not a place to read account numbers out of.
 * The consequence is stated where it bites (see the comparison table):
 * two different accounts can mask identically, so equal masks are not
 * evidence the account is unchanged.
 */
export interface BankDetailsView {
  readonly bankName: string;
  readonly bankBranchName: string;
  readonly bankAccountName: string;
  /** MASKED. Never the real number, on either side of the comparison. */
  readonly bankAccountNumber: string;
  readonly bankRoutingNumber: string;
  readonly bankSwiftCode: string;
}

export interface BankChangeRequestView {
  readonly id: string;
  readonly sellerId: string;
  readonly companyName: string;
  readonly submittedAt: string;
  readonly current: BankDetailsView;
  readonly proposed: BankDetailsView;
}

export interface BankChangeDecisionResult {
  readonly id: string;
  readonly status: 'APPROVED' | 'REJECTED';
}

export function useBankChangeRequests(
  status = 'PENDING',
): UseQueryResult<readonly BankChangeRequestView[]> {
  const client = useApiClient();
  const mayReview = usePermission('sellers.bank_change.approve');
  return useQuery({
    // Nobody who cannot decide these should be spending the round trip
    // to fetch them; the boundary hides the page, this stops the query.
    enabled: mayReview,
    queryKey: ['admin-bank-changes', 'list', status],
    // The endpoint wraps its rows in `{ items }`. Unwrapped here so
    // every consumer holds a list rather than re-deriving the envelope.
    queryFn: async () => {
      const page = await client.request<{ items: readonly BankChangeRequestView[] }>(
        `/api/admin/bank-change-requests${qs({ status })}`,
      );
      return page.items;
    },
  });
}

export function useApproveBankChange(): UseMutationResult<
  BankChangeDecisionResult,
  Error,
  { requestId: string }
> {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId }) =>
      client.request<BankChangeDecisionResult>(
        `/api/admin/bank-change-requests/${requestId}/approve`,
        { method: 'POST' },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-bank-changes'] });
      // Approving is the moment the seller's LIVE details change, so
      // any seller detail pane still showing the old account is stale.
      void queryClient.invalidateQueries({ queryKey: ['admin-sellers'] });
    },
  });
}

export function useRejectBankChange(): UseMutationResult<
  BankChangeDecisionResult,
  Error,
  { requestId: string; reason: string }
> {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, ...body }) =>
      client.request<BankChangeDecisionResult>(
        `/api/admin/bank-change-requests/${requestId}/reject`,
        { method: 'POST', body },
      ),
    // A rejection leaves the live details exactly as they were, so only
    // this queue moves.
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-bank-changes'] }),
  });
}

// ───────── Failed-delivery requests from sellers (NDR) ─────────

export interface AdminDeliveryActionView {
  readonly id: string;
  readonly action: 'REATTEMPT' | 'RECALL' | 'RTO';
  readonly reason: string;
  readonly status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXECUTED' | 'FAILED' | 'EXPIRED';
  readonly decisionNote: string | null;
  readonly executionError: string | null;
  readonly createdAt: string;
  /**
   * A reseller store's ask waiting on SELLER STAFF (2026-09-17). Shown so
   * Skydrop admin can see where it sits; deciding it is the seller's, and
   * the server refuses it here (`DELIVERY_ACTION_HELD_FOR_SELLER`).
   */
  readonly waitingOnSeller: boolean;
  readonly resellerStore: { name: string; displayName: string | null } | null;
  readonly order: { orderNumber: string; status: string; recipientName: string } | null;
  readonly seller: { companyName: string } | null;
  readonly shipment: { shipmentNumber: string; awbNumber: string | null } | null;
}

/** A parcel running out on Delhivery's NDR panel (2026-12-01). */
export interface NdrWatchView {
  readonly shipmentId: string;
  readonly shipmentNumber: string;
  readonly awbNumber: string | null;
  readonly orderId: string | null;
  readonly orderNumber: string | null;
  readonly recipientName: string | null;
  readonly recipientPhone: string | null;
  readonly retryAskedAt: string | null;
  readonly retryStatus: string | null;
  readonly conditions: readonly ('last-attempt' | 'deadline')[];
  readonly attemptsFailed: number | null;
  readonly attemptsMax: number | null;
  readonly deadlineDays: number | null;
  readonly remarkVerified: boolean | null;
  readonly reasonText: string | null;
  readonly readAt: string;
}

/**
 * Parcels with the last delivery attempt left or the NDR deadline within a
 * day, most urgent first. These used to be system issues; the owner moved
 * them here (2026-12-01). Read only.
 */
export function useNdrWatch(): UseQueryResult<readonly NdrWatchView[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-ndr-watch'],
    queryFn: () => client.request<readonly NdrWatchView[]>('/api/admin/delivery-actions/ndr-watch'),
    refetchInterval: 5 * 60_000,
  });
}

export function useDeliveryActionQueue(
  status?: string,
): UseQueryResult<readonly AdminDeliveryActionView[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-delivery-actions', status ?? 'all'],
    queryFn: () =>
      client.request<readonly AdminDeliveryActionView[]>(
        `/api/admin/delivery-actions${status ? `?status=${status}` : ''}`,
      ),
  });
}

export function useDecideDeliveryAction(): UseMutationResult<
  { status: string },
  Error,
  { requestId: string; decision: 'approve' | 'reject'; note?: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, decision, note }) =>
      client.request<{ status: string }>(
        // Both paths written out rather than interpolating the verb. A
        // route composed from a variable is invisible to the frontend
        // route check, which is the thing that catches a call pointing
        // at an endpoint that does not exist.
        decision === 'approve'
          ? `/api/admin/delivery-actions/${requestId}/approve`
          : `/api/admin/delivery-actions/${requestId}/reject`,
        { method: 'POST', body: note === undefined ? {} : { note } },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-delivery-actions'] }),
  });
}

/**
 * Can our courier deliver there — asked with the customer on the line.
 *
 * The last cheap moment: no stock reserved, no AWB bought, and the one
 * person who can fix a bad address is talking to the one who knows it.
 * Advisory only; it never blocks a confirmation, because a refusal an
 * agent cannot act on just strands them mid-call.
 */
export function useServiceabilityCheck(
  pincode: string | null,
  paymentMode: 'COD' | 'PREPAID',
): UseQueryResult<{ serviceable: boolean; reason: string | null; known: boolean }> {
  const client = useApiClient();
  const pin = pincode ?? '';
  return useQuery({
    queryKey: ['admin-serviceability', pin, paymentMode],
    enabled: /^\d{6}$/.test(pin),
    staleTime: 10 * 60 * 1000,
    retry: false,
    queryFn: () =>
      client.request<{ serviceable: boolean; reason: string | null; known: boolean }>(
        `/api/admin/serviceability?pincode=${pin}&paymentMode=${paymentMode}`,
      ),
  });
}

export interface OrderJourneyView {
  readonly orderId: string;
  readonly orderNumber: string;
  readonly orderStatus: string;
  readonly milestones: readonly JourneyMilestoneView[];
  readonly parcels: readonly JourneyParcelView[];
  readonly timeline: readonly JourneyEntryView[];
}

/**
 * Milestones, parcel facts and the merged Skydrop + courier history.
 *
 * One request rather than three: the ladder, the weights and the
 * timeline are all derived from the same read, and splitting them would
 * make the page assemble a story out of three round trips that can
 * disagree about how far the parcel has got.
 */
export function useOrderJourney(id: string): UseQueryResult<OrderJourneyView> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-orders', 'journey', id],
    queryFn: () => client.request<OrderJourneyView>(`/api/admin/orders/${id}/journey`),
    enabled: Boolean(id),
  });
}

export interface ChargesBackfillReport {
  readonly examined: number;
  readonly persisted: number;
  readonly skipped: number;
  readonly failed: number;
  readonly orders: ReadonlyArray<{
    readonly orderNumber: string;
    readonly status: string;
    readonly outcome: string;
  }>;
}

/**
 * Compute charges for orders that never got any.
 *
 * Dry-run by default at the server; the caller opts in to writing.
 */
export function useBackfillCharges(): UseMutationResult<
  ChargesBackfillReport,
  Error,
  { dryRun: boolean }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ dryRun }) =>
      client.request<ChargesBackfillReport>('/api/admin/orders/charges/backfill', {
        method: 'POST',
        body: { dryRun },
      }),
    onSuccess: (_r, vars) => {
      // Only a real run changes anything worth re-reading.
      if (!vars.dryRun) void qc.invalidateQueries({ queryKey: ['admin-orders'] });
    },
  });
}

export interface BillingBackfillReport {
  readonly examined: number;
  readonly billed: number;
  readonly skipped: number;
  readonly failed: number;
  readonly totalInr: string;
  readonly orders: ReadonlyArray<{
    readonly orderNumber: string;
    readonly status: string;
    readonly outcome: string;
  }>;
}

/**
 * Charge delivered/returned orders that were never billed.
 *
 * A REAL debit against a real seller balance — separate from the
 * charge-row backfill, which only records what an order cost.
 */
export function useBillUnbilled(): UseMutationResult<
  BillingBackfillReport,
  Error,
  { dryRun: boolean }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ dryRun }) =>
      client.request<BillingBackfillReport>('/api/admin/wallets/charges/bill-unbilled', {
        method: 'POST',
        body: { dryRun },
      }),
    onSuccess: (_r, vars) => {
      if (!vars.dryRun) {
        // Balances moved: anything showing one is stale.
        void qc.invalidateQueries({ queryKey: ['admin-seller-wallets'] });
        void qc.invalidateQueries({ queryKey: ['admin-orders'] });
      }
    },
  });
}

export interface ReturnRequestResult {
  readonly orderId: string;
  readonly orderNumber: string;
  readonly status: string;
  readonly alreadyRequested: boolean;
  /** The reverse waybill, when the courier took the booking. */
  readonly reverseAwbNumber: string | null;
  /**
   * Set when the order is marked returning but NO collection was
   * booked. Must be surfaced: the goods are with a customer nobody is
   * coming for until somebody arranges it by hand.
   */
  readonly collectionBookingFailed: string | null;
}

/**
 * Raise a customer return on a seller's behalf — the call-centre case,
 * where the customer rings us rather than the seller.
 */
export function useAdminRequestReturn(
  orderId: string,
): UseMutationResult<ReturnRequestResult, Error, { reason: string }> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ reason }) =>
      client.request<ReturnRequestResult>(`/api/admin/orders/${orderId}/return`, {
        method: 'POST',
        body: { reason },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
    },
  });
}

/* ── NSA — Needs Seller Attention ──────────────────────────────────── */

export interface NsaOrderView {
  readonly orderId: string;
  readonly orderNumber: string;
  readonly sellerId: string;
  readonly sellerName: string | null;
  readonly status: string;
  readonly recipientName: string;
  readonly recipientCity: string;
  readonly recipientPhoneE164: string;
  readonly codAmountInr: string | null;
  readonly awbNumber: string | null;
  readonly courierCode: string | null;
  /** Which evening this is — 1 the first night, 2 and 3 after. */
  readonly dayCount: number;
  readonly raisedAt: string;
  readonly outForDeliveryAt: string | null;
  readonly acknowledgedAt: string | null;
  readonly note: string | null;
  /** The staff email of whoever took it. */
  readonly acknowledgedBy: string | null;
  /** The open ticket asking the courier about it, if any. */
  readonly courierTicket: { readonly id: string; readonly number: string } | null;
}

export interface NsaSweepSummary {
  readonly ranAt: string;
  readonly skippedBeforeCutoff: boolean;
  readonly examined: number;
  readonly raised: number;
  readonly escalated: number;
  readonly cleared: number;
}

export function useNsaList(enabled = true): UseQueryResult<readonly NsaOrderView[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-nsa', 'list'],
    enabled,
    queryFn: () => client.request<readonly NsaOrderView[]>('/api/admin/nsa'),
  });
}

export function useAcknowledgeNsa(): UseMutationResult<
  { orderId: string; acknowledgedAt: string },
  Error,
  { orderId: string; note?: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, note }) =>
      client.request<{ orderId: string; acknowledgedAt: string }>(
        `/api/admin/nsa/${orderId}/acknowledge`,
        { method: 'POST', body: note === undefined ? {} : { note } },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-nsa'] }),
  });
}

export interface AskCourierResult {
  readonly created: boolean;
  readonly ticket: { readonly id: string; readonly number: string };
  readonly handling: 'NONE' | 'AUTO' | 'MANUAL';
}

export function useAskCourierNsa(): UseMutationResult<
  AskCourierResult,
  Error,
  { orderId: string; message: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, message }) =>
      client.request<AskCourierResult>(`/api/admin/nsa/${orderId}/ask-courier`, {
        method: 'POST',
        body: { message },
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-nsa'] }),
  });
}

export function useRunNsaSweep(): UseMutationResult<NsaSweepSummary, Error, void> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => client.request<NsaSweepSummary>('/api/admin/nsa/sweep', { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-nsa'] }),
  });
}

/* ── Courier wallet ledger import ─────────────────────────────────── */

export interface WalletImportResult {
  readonly rowsRead: number;
  readonly rowsSkipped: number;
  readonly awbsInFile: number;
  readonly forwardWritten: number;
  readonly rtoWritten: number;
  readonly unchanged: number;
  readonly revised: number;
  readonly unknownAwbs: number;
  readonly sumInr: string;
  readonly statedTotalInr: string | null;
  readonly totalsAgree: boolean | null;
  readonly periodFrom: string | null;
  readonly periodTo: string | null;
  readonly dryRun: boolean;
}

export function useImportWalletLedger(): UseMutationResult<
  WalletImportResult,
  Error,
  { fileBase64: string; dryRun?: boolean; force?: boolean }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<WalletImportResult>('/api/admin/courier/wallet-import/delhivery', {
        method: 'POST',
        body,
      }),
    // The P&L reads the columns this writes.
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-treasury'] }),
  });
}

/**
 * Add or replace fields on an account's EXISTING credential.
 *
 * Merge, not replace: sending only the portal three leaves the API token
 * that is already working exactly as it was. The alternative — creating
 * a second account with the full set — mints a second credential and
 * silently swaps which one authenticates, which on an account that has
 * issued real waybills is not a thing to do casually.
 */
export function useMergeCredentialFields(): UseMutationResult<
  { fieldNames: string[]; added: string[]; replaced: string[] },
  Error,
  { accountId: string; credentialFields: Record<string, string> }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ accountId, credentialFields }) =>
      client.request<{ fieldNames: string[]; added: string[]; replaced: string[] }>(
        `/api/admin/courier-accounts/${accountId}/credential-fields`,
        { method: 'POST', body: { credentialFields } },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-courier-accounts'] }),
  });
}

/* ── System issues — what needs a person ──────────────────────────── */

export interface SystemIssueView {
  readonly id: string;
  readonly kind: string;
  readonly severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  readonly title: string;
  readonly detail: string;
  readonly source: string;
  readonly occurrenceCount: number;
  readonly firstSeenAt: string;
  readonly lastSeenAt: string;
  readonly acknowledgedAt: string | null;
  readonly resolvedAt: string | null;
  readonly resolutionNote: string | null;
  readonly metadata: unknown;
  /** Which list it is on — decided by the server's `issueAudience`. */
  readonly audience?: IssueAudience;
}

/**
 * The two lists the board is split into (2026-12-03): "Needs a person"
 * (operations, money included) and "System issues" (code and config),
 * each behind its own pair of permission keys.
 */
export type IssueAudience = 'OPERATIONS' | 'SYSTEM';

export const ISSUE_LIST_PERMISSIONS = {
  OPERATIONS: { view: 'issues.operations.view', resolve: 'issues.operations.resolve' },
  SYSTEM: { view: 'issues.system.view', resolve: 'issues.system.resolve' },
} as const satisfies Record<IssueAudience, { view: string; resolve: string }>;

export function useSystemIssues(
  includeResolved: boolean,
  enabled = true,
  audience?: IssueAudience,
): UseQueryResult<readonly SystemIssueView[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-system-issues', includeResolved, audience ?? 'ALL'],
    enabled,
    queryFn: () => {
      const q = new URLSearchParams();
      if (includeResolved) q.set('includeResolved', 'true');
      if (audience !== undefined) q.set('audience', audience);
      const qs = q.toString();
      return client.request<readonly SystemIssueView[]>(
        `/api/admin/system-issues${qs === '' ? '' : `?${qs}`}`,
      );
    },
    // These are alarms. A stale one is worse than a slow one.
    refetchInterval: 60_000,
  });
}

export function useAcknowledgeIssue(): UseMutationResult<
  { acknowledgedAt: string },
  Error,
  string
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) =>
      client.request<{ acknowledgedAt: string }>(`/api/admin/system-issues/${id}/acknowledge`, {
        method: 'POST',
        body: {},
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-system-issues'] }),
  });
}

/** Super admin: close ONE issue without solving it. */
export function useForceCloseIssue(): UseMutationResult<
  { closed: true },
  Error,
  { id: string; note: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }) =>
      client.request<{ closed: true }>(`/api/admin/system-issues/${id}/force-close`, {
        method: 'POST',
        body: { note },
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-system-issues'] }),
  });
}

export function useResolveIssue(): UseMutationResult<
  { resolvedAt: string },
  Error,
  { id: string; note: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }) =>
      client.request<{ resolvedAt: string }>(`/api/admin/system-issues/${id}/resolve`, {
        method: 'POST',
        body: { note },
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-system-issues'] }),
  });
}

/**
 * Tell people about open issues nobody was ever told about.
 *
 * Safe to press twice: the dedup key is the issue, so a second run
 * announces nothing. It exists because `raise()` only announces a NEW
 * issue — anything open before notifying was added is otherwise silent
 * forever, and a notify that failed leaves the same silence.
 */
export function useAnnounceUnnotifiedIssues(): UseMutationResult<
  { open: number; announced: number; alreadyAnnounced: number },
  Error,
  void
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      client.request<{ open: number; announced: number; alreadyAnnounced: number }>(
        '/api/admin/system-issues/announce-unnotified',
        { method: 'POST' },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-system-issues'] }),
  });
}

export interface ConsigneeEditability {
  readonly editable: boolean;
  readonly reason: string;
  readonly currentName: string;
  readonly currentPhone: string;
  readonly currentAddressLine1: string;
  readonly city: string;
  readonly stateProvince: string;
  readonly postalCode: string;
}

export interface ConsigneeChangeRow {
  readonly id: string;
  readonly actorType: string;
  readonly nameBefore: string | null;
  readonly nameAfter: string | null;
  readonly phoneBefore: string | null;
  readonly phoneAfter: string | null;
  readonly addressBefore: string | null;
  readonly addressAfter: string | null;
  readonly courierAcceptedAt: string | null;
  readonly courierMessage: string | null;
  readonly verifiedAt: string | null;
  readonly verifiedMatch: boolean | null;
  readonly verificationNote: string | null;
  readonly createdAt: string;
}

export function useConsignee(orderId: string): UseQueryResult<ConsigneeEditability> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin', 'consignee', orderId],
    queryFn: () => client.request<ConsigneeEditability>(`/api/admin/orders/${orderId}/consignee`),
  });
}

export function useConsigneeHistory(
  orderId: string,
): UseQueryResult<readonly ConsigneeChangeRow[]> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin', 'consignee-history', orderId],
    queryFn: () =>
      client.request<readonly ConsigneeChangeRow[]>(
        `/api/admin/orders/${orderId}/consignee/history`,
      ),
  });
}

export function useChangeConsignee(): UseMutationResult<
  { accepted: boolean; changeId: string; message: string | null },
  Error,
  { orderId: string; name?: string; phone?: string; addressLine1?: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, ...body }) =>
      client.request<{ accepted: boolean; changeId: string; message: string | null }>(
        `/api/admin/orders/${orderId}/consignee`,
        { method: 'POST', body },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'consignee'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'consignee-history'] });
    },
  });
}

// ── Print-first picking ───────────────────────────────────────────────

export interface PrintQueueRow {
  shipmentId: string;
  shipmentNumber: string;
  orderId: string;
  orderNumber: string;
  sellerCompanyName: string | null;
  warehouseId: string;
  warehouseName: string;
  courierCode: string;
  courierName: string;
  awbNumber: string | null;
  isManualCourier: boolean;
  destCity: string;
  destPostalCode: string;
  codAmountInr: string | null;
  itemCount: number;
  confirmedAtIso: string | null;
  labelPrintedAtIso: string | null;
  /** How many label sheets have carried this parcel. Above 1 means a
   *  duplicate may physically exist. */
  labelPrintCount: number;
  packCompletedAtIso: string | null;
}

export interface LabelSheetResult {
  pdfBase64: string;
  fileName: string;
  shipmentCount: number;
  pageCount: number;
  failed: Array<{ shipmentId: string; shipmentNumber: string; reason: string }>;
}

export interface PickBatchView {
  id: string;
  batchNumber: string;
  status: 'DRAFT' | 'PRINTED' | 'COMPLETED' | 'CANCELLED';
  warehouseId: string;
  warehouseName: string;
  shipmentCount: number;
  totalUnits: number;
  createdAtIso: string;
  createdByName: string | null;
  printedAtIso: string | null;
  printedByName: string | null;
  /** How many sheets have been produced for this batch. */
  printCount: number;
  shipments: Array<{
    shipmentId: string;
    shipmentNumber: string;
    orderNumber: string;
    awbNumber: string | null;
    /** The lines on the parcel; `quantity` is what the sheet asked for. */
    items: Array<{
      shipmentItemId: string;
      skuCode: string;
      productName: string;
      variantLabel: string | null;
      quantity: number;
    }>;
  }>;
}

export interface PickListResult {
  batchId: string;
  batchNumber: string;
  pdfBase64: string;
  fileName: string;
  lineCount: number;
  strictMode: boolean;
  shortfalls: Array<{ skuCode: string; reason: string }>;
  /** Which print of this sheet this is — 1 the first time. */
  printCount: number;
}

export interface ProductLocationRow {
  variantId: string;
  skuCode: string;
  productName: string;
  variantLabel: string | null;
  barcode: string | null;
  sellerCompanyName: string | null;
  locations: Array<{
    warehouseName: string;
    zoneName: string | null;
    binCode: string;
    binType: string;
    qtyOnHand: number;
    pickable: boolean;
  }>;
}

/**
 * Parcels whose label is printed but which are NOT yet packed.
 *
 * The reprint list. Deliberately excludes a packed parcel: a second
 * label on a sealed box is how two boxes come to carry one waybill, and
 * the server refuses one by name.
 */
export function useLabelReprintQueue(): UseQueryResult<PrintQueueRow[], Error> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin', 'label-reprint-queue'],
    queryFn: () =>
      client.request<PrintQueueRow[]>('/api/admin/warehouse/printing/label-reprint-queue'),
  });
}

export function useReprintLabels(): UseMutationResult<
  LabelSheetResult,
  Error,
  { shipmentIds: string[]; reason: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<LabelSheetResult>('/api/admin/warehouse/printing/labels/reprint', {
        method: 'POST',
        body,
      }),
    onSuccess: () => {
      // The print count moved, and it is on the row.
      void qc.invalidateQueries({ queryKey: ['admin', 'label-reprint-queue'] });
    },
  });
}

export interface WaitingForWaybill {
  readonly orderId: string;
  readonly orderNumber: string;
  readonly courierCode: string | null;
  readonly waitingSinceIso: string;
}

/** Parcels with no waybill yet, so on no sheet. Watched while the page is open. */
export function useWaitingForWaybill(): UseQueryResult<WaitingForWaybill[], Error> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin', 'waiting-for-waybill'],
    queryFn: () =>
      client.request<WaitingForWaybill[]>('/api/admin/warehouse/printing/waiting-for-waybill'),
    refetchInterval: 20_000,
  });
}

export function useLabelQueue(): UseQueryResult<PrintQueueRow[], Error> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin', 'label-queue'],
    queryFn: () => client.request<PrintQueueRow[]>('/api/admin/warehouse/printing/label-queue'),
  });
}

export function usePickPrintQueue(): UseQueryResult<PrintQueueRow[], Error> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin', 'pick-print-queue'],
    queryFn: () => client.request<PrintQueueRow[]>('/api/admin/warehouse/printing/pick-queue'),
  });
}

export function useBuildLabels(): UseMutationResult<LabelSheetResult, Error, string[]> {
  const client = useApiClient();
  return useMutation({
    mutationFn: (shipmentIds) =>
      client.request<LabelSheetResult>('/api/admin/warehouse/printing/labels/build', {
        method: 'POST',
        body: { shipmentIds },
      }),
  });
}

export function useConfirmLabelsPrinted(): UseMutationResult<
  { confirmed: number; alreadyPrinted: number },
  Error,
  string[]
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (shipmentIds) =>
      client.request<{ confirmed: number; alreadyPrinted: number }>(
        '/api/admin/warehouse/printing/labels/confirm-printed',
        { method: 'POST', body: { shipmentIds } },
      ),
    onSuccess: () => {
      // The parcel leaves one tab and appears in the other. Both.
      void qc.invalidateQueries({ queryKey: ['admin', 'label-queue'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'rebooked-label-queue'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'pick-print-queue'] });
    },
  });
}

export function useCreatePickBatch(): UseMutationResult<PickBatchView, Error, string[]> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (shipmentIds) =>
      client.request<PickBatchView>('/api/admin/warehouse/printing/pick-batches', {
        method: 'POST',
        body: { shipmentIds },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'pick-print-queue'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'pick-batches'] });
    },
  });
}

export function useBuildPickList(): UseMutationResult<PickListResult, Error, string> {
  const client = useApiClient();
  return useMutation({
    mutationFn: (batchId) =>
      client.request<PickListResult>(
        `/api/admin/warehouse/printing/pick-batches/${batchId}/build-list`,
        { method: 'POST' },
      ),
  });
}

export function useConfirmPickListPrinted(): UseMutationResult<
  { batchNumber: string; alreadyPrinted: boolean; transitioned: number },
  Error,
  string
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (batchId) =>
      client.request<{ batchNumber: string; alreadyPrinted: boolean; transitioned: number }>(
        `/api/admin/warehouse/printing/pick-batches/${batchId}/confirm-printed`,
        { method: 'POST' },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'pick-batches'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'pick-print-queue'] });
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
    },
  });
}

export function useCancelPickBatch(): UseMutationResult<void, Error, string> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (batchId) =>
      client.request<void>(`/api/admin/warehouse/printing/pick-batches/${batchId}/cancel`, {
        method: 'POST',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'pick-batches'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'pick-print-queue'] });
    },
  });
}

export function usePickBatches(search: string): UseQueryResult<PickBatchView[], Error> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin', 'pick-batches', search],
    queryFn: () => {
      const qs = search.trim() === '' ? '' : `?search=${encodeURIComponent(search.trim())}`;
      return client.request<PickBatchView[]>(`/api/admin/warehouse/printing/pick-batches${qs}`);
    },
  });
}

export function useProductLocations(query: string): UseQueryResult<ProductLocationRow[], Error> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin', 'product-locations', query],
    // Two characters is the server's own floor; asking below it just
    // returns an empty list at the cost of a round trip.
    enabled: query.trim().length >= 2,
    queryFn: () =>
      client.request<ProductLocationRow[]>(
        `/api/admin/warehouse/printing/product-locations?q=${encodeURIComponent(query.trim())}`,
      ),
  });
}

export function useMarkBatchPicked(): UseMutationResult<
  {
    batchNumber: string;
    picked: number;
    skipped: Array<{ shipmentNumber: string; reason: string }>;
  },
  Error,
  string
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (batchId) =>
      client.request<{
        batchNumber: string;
        picked: number;
        skipped: Array<{ shipmentNumber: string; reason: string }>;
      }>(`/api/admin/warehouse/printing/pick-batches/${batchId}/mark-picked`, { method: 'POST' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'pick-batches'] });
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
    },
  });
}

/**
 * A picker found fewer than the sheet asked for. The server only RECORDS
 * it (no stock moves, nothing blocks) and enforces `0 <= found < expected`
 * itself; the answer is what it wrote down.
 */
export function useRecordShortPick(): UseMutationResult<
  { shipmentNumber: string; expected: number; found: number },
  Error,
  { batchId: string; shipmentItemId: string; qtyFound: number }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ batchId, shipmentItemId, qtyFound }) =>
      client.request<{ shipmentNumber: string; expected: number; found: number }>(
        `/api/admin/warehouse/printing/pick-batches/${batchId}/short-pick`,
        { method: 'POST', body: { shipmentItemId, qtyFound } },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
    },
  });
}

export interface HandoverScanResult {
  shipmentId: string;
  shipmentNumber: string;
  orderId: string | null;
  alreadyScanned: boolean;
  /** The scan handed the parcel over — the order is DISPATCHED. */
  dispatched: boolean;
  /** This was the manifest's last parcel, so it closed itself out. */
  manifestDispatched: boolean;
}

export interface ScanBlockView {
  issueId: string;
  title: string;
  detail: string;
  shipmentNumber: string | null;
  raisedAt: string;
}

/**
 * Is this operator stopped by a duplicate scan?
 *
 * Read on load at BOTH benches. The API refuses every scan while a
 * block is open, so the stop is real without this — but an operator
 * whose scanner just stops working, with the reason only visible after
 * they try again, is an operator who reboots the tablet and tries a
 * third time.
 */
export function useScanBlock(): UseQueryResult<ScanBlockView | null, Error> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-scan-block'],
    queryFn: () => client.request<ScanBlockView | null>('/api/admin/courier/scan-block'),
    refetchOnWindowFocus: true,
  });
}

/** One parcel packed and waiting for a van. */
export interface WaitingHandover {
  readonly shipmentId: string;
  readonly shipmentNumber: string;
  readonly awbNumber: string;
  readonly courierCode: string;
  readonly orderNumber: string | null;
  readonly recipientName: string | null;
  readonly orderStatus: string;
  readonly packedAtIso: string | null;
  readonly handoverScannedAtIso: string | null;
}

/**
 * What is still standing at the handover bench.
 *
 * Polls, because parcels arrive from the pack bench while a driver is
 * being loaded, and the question this answers — "is that everything?" —
 * is asked at exactly that moment.
 */
export function useHandoverQueue(courierCode?: string): UseQueryResult<WaitingHandover[], Error> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin', 'handover-queue', courierCode ?? null],
    refetchInterval: 30_000,
    queryFn: () =>
      client
        .request<{
          waiting: WaitingHandover[];
        }>(
          `/api/admin/courier/handover-queue${courierCode === undefined ? '' : `?courierCode=${encodeURIComponent(courierCode)}`}`,
        )
        .then((r) => r.waiting),
  });
}

export function useHandoverScan(): UseMutationResult<HandoverScanResult, Error, string> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (awbNumber) =>
      client.request<HandoverScanResult>('/api/admin/courier/handover-scan', {
        method: 'POST',
        body: { awbNumber },
      }),
    onSuccess: () => {
      // The scan dispatches, so the order lists move too — not just the
      // manifest it belonged to.
      void qc.invalidateQueries({ queryKey: ['admin-manifests'] });
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
      // And the parcel just left the bench's waiting list. Without this
      // it sits there until the poll comes round, and somebody loading a
      // van reads a stale count as parcels they have missed.
      void qc.invalidateQueries({ queryKey: ['admin', 'handover-queue'] });
    },
    onError: () => {
      // A duplicate has just stopped this operator; the banner has to
      // know without waiting for a refetch interval.
      void qc.invalidateQueries({ queryKey: ['admin-scan-block'] });
    },
  });
}

/* ── Courier wallets — the prepaid float at the courier ───────────── */

export interface CourierWalletAccountView {
  readonly courierAccountId: string;
  readonly label: string;
  readonly courierCode: string;
  readonly balanceInr: string | null;
  readonly capturedAt: string | null;
  /** LIVE = the courier's balance API, read every 20 min; NIGHTLY = the night's panel read. */
  readonly balanceSource?: 'LIVE' | 'NIGHTLY' | null;
  readonly statedCreditInr: string | null;
  readonly statedDebitInr: string | null;
  readonly unrecordedCount: number;
  readonly mismatchCount: number;
}

export interface CourierRechargeView {
  readonly id: string;
  readonly courierAccountId: string;
  readonly accountLabel: string;
  readonly externalTxnId: string;
  readonly bankTxnRef: string | null;
  readonly amountInr: string;
  readonly status: string;
  readonly occurredAt: string;
  readonly matchState: 'UNRECORDED' | 'MATCHED' | 'AMOUNT_MISMATCH' | 'RESOLVED';
  readonly bankEntryId: string | null;
  readonly bankAmountInr: string | null;
  readonly bankAccountLabel: string | null;
  readonly resolutionNote: string | null;
  readonly resolvedAt: string | null;
}

export interface UnmatchedCourierPaymentView {
  readonly bankEntryId: string;
  readonly accountLabel: string;
  readonly amountInr: string;
  readonly reference: string | null;
  readonly occurredAt: string;
  readonly note: string | null;
}

export function useCourierWalletAccounts(): UseQueryResult<{
  accounts: readonly CourierWalletAccountView[];
}> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-courier-wallet', 'accounts'],
    queryFn: () =>
      client.request<{ accounts: readonly CourierWalletAccountView[] }>(
        '/api/admin/courier-wallet/accounts',
      ),
    // Balances are read every 20 minutes on the server (2026-12-18); a
    // page left open picks each new reading up within a minute.
    refetchInterval: 60_000,
  });
}

export function useCourierRecharges(
  matchState?: string,
): UseQueryResult<{ recharges: readonly CourierRechargeView[] }> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-courier-wallet', 'recharges', matchState ?? 'all'],
    queryFn: () =>
      client.request<{ recharges: readonly CourierRechargeView[] }>(
        `/api/admin/courier-wallet/recharges${
          matchState === undefined ? '' : `?matchState=${matchState}`
        }`,
      ),
  });
}

export function useUnmatchedCourierPayments(): UseQueryResult<{
  payments: readonly UnmatchedCourierPaymentView[];
}> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-courier-wallet', 'unmatched'],
    queryFn: () =>
      client.request<{ payments: readonly UnmatchedCourierPaymentView[] }>(
        '/api/admin/courier-wallet/unmatched-payments',
      ),
  });
}

export function useRecordRechargeBankSide(): UseMutationResult<
  { bankEntryId: string },
  Error,
  { rechargeId: string; bankAccountId: string; note?: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ rechargeId, ...body }) =>
      client.request<{ bankEntryId: string }>(
        `/api/admin/courier-wallet/recharges/${rechargeId}/record-bank-side`,
        { method: 'POST', body },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-courier-wallet'] });
      // The bank book moved, so every figure derived from it did too.
      void qc.invalidateQueries({ queryKey: ['admin-treasury'] });
    },
  });
}

export function useResolveRecharge(): UseMutationResult<
  { resolved: true },
  Error,
  { rechargeId: string; reason: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ rechargeId, reason }) =>
      client.request<{ resolved: true }>(
        `/api/admin/courier-wallet/recharges/${rechargeId}/resolve`,
        { method: 'POST', body: { reason } },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-courier-wallet'] }),
  });
}

export function useRecordCourierPayment(): UseMutationResult<
  { bankEntryId: string },
  Error,
  {
    bankAccountId: string;
    courierAccountId: string;
    amountInr: string;
    occurredAt: string;
    reference: string;
    note?: string;
    /** Generated once when the form opens; reused on retry. */
    idempotencyKey?: string;
  }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<{ bankEntryId: string }>('/api/admin/courier-wallet/payments', {
        method: 'POST',
        body,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-courier-wallet'] });
      void qc.invalidateQueries({ queryKey: ['admin-treasury'] });
    },
  });
}

/* ── Seller shopfronts, seen and fixed from our side ──────────────── */

export interface AdminStoreView {
  readonly id: string;
  readonly name: string;
  readonly note: string | null;
  readonly isDefault: boolean;
  readonly isActive: boolean;
  readonly orderCount: number;
  readonly createdAt: string;
}

export interface SellerStoresGroupView {
  readonly sellerId: string;
  readonly companyName: string;
  readonly email: string;
  readonly stores: readonly AdminStoreView[];
}

const STORES_KEY = ['admin-seller-stores'] as const;

export function useSellerStores(
  sellerId: string,
  enabled = true,
): UseQueryResult<readonly SellerStoresGroupView[]> {
  const client = useApiClient();
  const qs = sellerId === '' ? '' : `?sellerId=${encodeURIComponent(sellerId)}`;
  return useQuery({
    queryKey: [...STORES_KEY, sellerId],
    queryFn: () =>
      client.request<readonly SellerStoresGroupView[]>(`/api/admin/seller-stores${qs}`),
    enabled,
  });
}

export function useAdminCreateStore(): UseMutationResult<
  AdminStoreView,
  Error,
  { sellerId: string; name: string; note?: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sellerId, ...body }) =>
      client.request<AdminStoreView>(`/api/admin/seller-stores/sellers/${sellerId}`, {
        method: 'POST',
        body,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: STORES_KEY }),
  });
}

export function useAdminRenameStore(): UseMutationResult<
  AdminStoreView,
  Error,
  { sellerId: string; storeId: string; name: string; note?: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sellerId, storeId, ...body }) =>
      client.request<AdminStoreView>(`/api/admin/seller-stores/sellers/${sellerId}/${storeId}`, {
        method: 'PATCH',
        body,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: STORES_KEY }),
  });
}

export function useAdminMakeStoreDefault(): UseMutationResult<
  AdminStoreView,
  Error,
  { sellerId: string; storeId: string }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sellerId, storeId }) =>
      client.request<AdminStoreView>(
        `/api/admin/seller-stores/sellers/${sellerId}/${storeId}/make-default`,
        { method: 'POST' },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: STORES_KEY }),
  });
}

export function useAdminSetStoreActive(): UseMutationResult<
  AdminStoreView,
  Error,
  { sellerId: string; storeId: string; isActive: boolean }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sellerId, storeId, isActive }) =>
      client.request<AdminStoreView>(
        `/api/admin/seller-stores/sellers/${sellerId}/${storeId}/active`,
        { method: 'PATCH', body: { isActive } },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: STORES_KEY }),
  });
}

// ── The nightly courier-cost sync ────────────────────────────────────

export interface WalletSyncRunAccount {
  readonly label: string;
  readonly courierAccountId: string;
  readonly error: string | null;
  /** READ / CHALLENGE / FAILED as the sync recorded it; null on runs before it was sent. */
  readonly outcome?: string | null;
  readonly fileBytes: number | null;
  readonly rowsRead: number | null;
  readonly awbsInFile: number | null;
  readonly unknownAwbs: number | null;
  readonly forwardWritten: number | null;
  readonly rtoWritten: number | null;
  readonly revised: number | null;
  readonly unchanged: number | null;
  readonly sumInr: string | null;
  readonly statedTotalInr: string | null;
  readonly totalsAgree: boolean | null;
  readonly periodFrom: string | null;
  readonly periodTo: string | null;
  readonly coveredDays: number | null;
  readonly rangeApplied: boolean | null;
  readonly dryRun: boolean | null;
  readonly writes: readonly WalletSyncWrite[];
  readonly writesTruncated: number;
  readonly txnsMissing: number;
  /** What was on screen when it failed. Null on a success. */
  readonly failureArtifact: WalletSyncFailureArtifact | null;
}

/**
 * The capture taken when a portal job failed.
 *
 * The urls are PRESIGNED and short-lived — minted per request, never
 * stored — so they must not be cached or passed around; re-read the
 * panel instead.
 */
export interface WalletSyncFailureArtifact {
  readonly url: string | null;
  readonly control: string | null;
  readonly screenshotUrl: string | null;
  readonly pageTextUrl: string | null;
  readonly problem: string | null;
}

export interface WalletSyncWrite {
  readonly awbNumber: string;
  readonly orderNumber: string | null;
  readonly leg: string;
  readonly amountInr: string;
  readonly revised: boolean;
  readonly previousInr: string | null;
}

export interface WalletSyncRun {
  readonly at: string;
  readonly ok: boolean;
  readonly skipped: string | null;
  readonly wrote: boolean;
  readonly windowDays: number | null;
  readonly accounts: readonly WalletSyncRunAccount[];
}

export interface WalletSyncPanel {
  readonly enabled: boolean;
  readonly writesEnabled: boolean;
  readonly windowDays: number;
  readonly schedule: string;
  readonly last: WalletSyncRun | null;
  readonly history: readonly WalletSyncRun[];
  readonly cost: {
    readonly dispatched: number;
    readonly withForwardCost: number;
    readonly returned: number;
    readonly withRtoCost: number;
    readonly forwardTotalInr: string;
    readonly rtoTotalInr: string;
  };
}

export function useWalletSyncPanel(): UseQueryResult<WalletSyncPanel, Error> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-wallet-sync'],
    queryFn: () => client.request<WalletSyncPanel>('/api/admin/courier-portal/wallet-sync'),
  });
}

export interface ReweighRow {
  readonly orderId: string | null;
  readonly orderNumber: string | null;
  readonly awbNumber: string;
  readonly kind: 'RETURN' | 'DELIVERY';
  readonly bookedGrams: number;
  readonly chargedGrams: number;
  readonly beforeInr: string;
  readonly afterInr: string;
  readonly extraInr: string;
  readonly at: string;
}

export interface ReweighListView {
  readonly rows: readonly ReweighRow[];
  readonly returnExtraInr: string;
  readonly deliveryExtraInr: string;
  readonly allExtraInr: string;
  readonly unpricedReturns: ReadonlyArray<{
    readonly orderId: string | null;
    readonly orderNumber: string | null;
    readonly awbNumber: string;
    readonly courierCode: string;
    readonly receivedAt: string;
    readonly deliveryCostInr: string | null;
    readonly charges: ReadonlyArray<{
      readonly kind: 'DEBIT' | 'CREDIT';
      readonly status: string | null;
      readonly amountInr: string;
      readonly at: string;
    }>;
  }>;
}

export function useReweighList(): UseQueryResult<ReweighListView, Error> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-wallet-sync', 'reweighs'],
    queryFn: () =>
      client.request<ReweighListView>('/api/admin/courier-portal/wallet-sync/reweighs'),
  });
}

export function useRunWalletSync(): UseMutationResult<unknown, Error, void> {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      client.request<unknown>('/api/admin/courier-portal/wallet-sync/run', { method: 'POST' }),
    onSuccess: () => {
      // The run IS the new last-run, and it may have moved costs, so the
      // margin figures elsewhere are stale too.
      void queryClient.invalidateQueries({ queryKey: ['admin-wallet-sync'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-margin'] });
    },
  });
}

// ── Shiprocket cost sync ─────────────────────────────────────────────

/** A final bill that disagrees with the cost the wallet ledger recorded. */
export interface ShiprocketBillCheckView {
  readonly awbNumber: string;
  readonly orderNumber: string | null;
  readonly billedInr: string;
  readonly ledgerInr: string;
}

export interface ShiprocketCostAccountResultView {
  readonly label: string;
  readonly courierAccountId: string;
  readonly error: string | null;
  readonly balanceInr: string | null;
  readonly previousBalanceInr: string | null;
  readonly balanceChangeInr: string | null;
  readonly parcelChargeChangeInr: string;
  /** Balance movement our own parcels do not explain. Reported, never booked. */
  readonly unexplainedInr: string | null;
  readonly parcelsRead: number;
  readonly readingsStored: number;
  readonly unreadable: number;
  readonly failed: number;
  readonly finalCount: number;
  readonly provisionalOnly: number;
  /** Final bills equal to the wallet ledger's cost / different / not costed yet. */
  readonly ledgerAgrees: number;
  readonly ledgerDisagrees: number;
  readonly ledgerUncovered: number;
  readonly disagreements: readonly ShiprocketBillCheckView[];
}

export interface ShiprocketCostRunView {
  readonly at: string;
  readonly ok: boolean;
  readonly trigger: string | null;
  readonly skipped: string | null;
  readonly error: string | null;
  readonly accounts: readonly ShiprocketCostAccountResultView[];
}

export interface ShiprocketParcelCostView {
  readonly shipmentId: string;
  readonly orderNumber: string | null;
  readonly awbNumber: string | null;
  readonly theirStatus: string;
  /** Rebuilt from their breakdown — an estimate, shown only. */
  readonly provisionalInr: string | null;
  /** Their FINAL figure — checked against the wallet ledger, never recorded. */
  readonly billedInr: string | null;
  readonly recordedForwardInr: string | null;
  readonly recordedRtoInr: string | null;
  readonly readAt: string;
  readonly readings: number;
}

/** One account's night, as the wallet sync recorded it. */
export interface ShiprocketWalletAccountView {
  readonly courierAccountId: string;
  readonly label: string;
  /** READ, REFUSED (the balance chain broke), SKIPPED, CHALLENGE, NO_LOGIN or FAILED. */
  readonly outcome: string;
  readonly detail: string | null;
  readonly passbookRows: number;
  readonly chainBreaks: number;
  readonly usableBalanceInr: string | null;
  readonly newestBalanceInr: string | null;
  readonly import: {
    readonly txnsNew: number;
    readonly txnsAlreadyHeld: number;
    readonly txnsMutated: number;
    readonly txnsMissing: number;
    readonly forwardWritten: number;
    readonly rtoWritten: number;
    readonly revised: number;
    readonly unknownAwbs: number;
    readonly adjustments: number;
    readonly adjustmentsNetInr: string;
    readonly incompleteHistory: number;
    readonly dryRun: boolean;
  } | null;
  readonly recharges: {
    readonly seen: number;
    readonly newlySeen: number;
    readonly matched: number;
    readonly unrecorded: number;
    readonly amountMismatched: number;
    readonly lowBalance: number;
  } | null;
  readonly ledger: {
    readonly checked: number;
    readonly uncovered: ReadonlyArray<{
      readonly date: string;
      readonly particulars: string;
      readonly amountInr: string;
      readonly description: string;
    }>;
    readonly documents: number;
  } | null;
}

export interface ShiprocketWalletRunView {
  readonly at: string;
  readonly ok: boolean;
  readonly trigger: string | null;
  readonly skipped: string | null;
  readonly wrote: boolean;
  readonly windowDays: number | null;
  readonly accounts: readonly ShiprocketWalletAccountView[];
}

export interface ShiprocketCostPanelView {
  readonly enabled: boolean;
  /** Whether the WALLET sync writes costs — the only thing that does. */
  readonly writesEnabled: boolean;
  readonly stubMode: boolean;
  readonly schedule: string;
  readonly balances: ReadonlyArray<{
    readonly courierAccountId: string;
    readonly label: string;
    readonly balanceInr: string;
    readonly capturedAt: string;
  }>;
  readonly last: ShiprocketCostRunView | null;
  readonly history: readonly ShiprocketCostRunView[];
  readonly parcels: readonly ShiprocketParcelCostView[];
  /** The portal worker's last look at Shiprocket's panel. */
  readonly portalProbe: {
    readonly at: string;
    readonly accounts: ReadonlyArray<{
      readonly courierAccountId: string;
      readonly label: string;
      readonly outcome: string;
      readonly detail: string | null;
      readonly artifactDir: string | null;
      readonly pages: ReadonlyArray<{ readonly tab: string; readonly landedOnLogin: boolean }>;
    }>;
  } | null;
  /** The nightly wallet sync, newest first. */
  readonly walletSyncs: readonly ShiprocketWalletRunView[];
  /** The nightly invoice check, newest first. */
  readonly invoiceChecks: readonly ShiprocketInvoiceRunView[];
  /** How the panel browser reaches Shiprocket, and where it comes out. */
  readonly egress: ShiprocketEgressView;
}

/**
 * The route the Shiprocket panel browser takes, and the address it
 * presents — shown together, because a reading means nothing without the
 * route it is supposed to describe.
 */
export interface ShiprocketEgressView {
  readonly proxy: string | null;
  readonly checked: boolean;
  readonly expectedCountry: string | null;
  readonly status: 'UP' | 'DOWN' | 'NOT_CHECKED';
  readonly publicIp: string | null;
  readonly country: string | null;
  readonly summary: string | null;
  readonly countryMismatch: boolean;
}

/** One Shiprocket invoice, compared line by line with what the wallet charged. */
export interface ShiprocketInvoiceRowView {
  readonly invoiceId: string;
  readonly serviceType: string;
  readonly invoiceDate: string;
  readonly totalInr: string;
  readonly itemizedInr: string | null;
  readonly lines: number;
  readonly totalsAgree: boolean | null;
  readonly status: 'MATCHES' | 'DIFFERS' | 'NOT_ITEMIZED' | 'UNREADABLE';
  readonly differences: ReadonlyArray<{
    readonly service: string;
    readonly orderId: string;
    readonly billedInr: string;
    readonly walletInr: string;
  }>;
  readonly differenceCount: number;
  readonly differenceInr: string;
  readonly beforeRecords: number;
  readonly unknownServices: readonly string[];
  readonly disputeBy: string;
  readonly disputeOpen: boolean;
  readonly problem: string | null;
}

export interface ShiprocketInvoiceAccountView {
  readonly courierAccountId: string;
  readonly label: string;
  /** CHECKED, SKIPPED, CHALLENGE, NO_LOGIN or FAILED. */
  readonly outcome: string;
  readonly detail: string | null;
  readonly invoicesRead: number;
  readonly result: {
    readonly rows: readonly ShiprocketInvoiceRowView[];
    readonly vasUninvoiced: {
      readonly count: number;
      readonly inr: string;
      readonly items: ReadonlyArray<{
        readonly service: string;
        readonly orderId: string;
        readonly chargedInr: string;
        readonly invoicedInr: string;
        readonly lastChargedAt: string;
      }>;
    };
    readonly freightUninvoiced: {
      readonly orders: number;
      readonly inr: string;
      readonly staleCount: number;
      readonly staleInr: string;
    };
    readonly ledgerStart: string | null;
  } | null;
}

export interface ShiprocketInvoiceRunView {
  readonly at: string;
  readonly ok: boolean;
  readonly trigger: string | null;
  readonly skipped: string | null;
  readonly windowDays: number | null;
  readonly accounts: readonly ShiprocketInvoiceAccountView[];
}

export function useShiprocketCostPanel(): UseQueryResult<ShiprocketCostPanelView, Error> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-shiprocket-cost'],
    queryFn: () => client.request<ShiprocketCostPanelView>('/api/admin/courier-cost/shiprocket'),
  });
}

export function useRunShiprocketCost(): UseMutationResult<unknown, Error, void> {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      client.request<unknown>('/api/admin/courier-cost/shiprocket/run', { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-shiprocket-cost'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-margin'] });
    },
  });
}

/**
 * Run the Shiprocket wallet sync now: a real sign-in through the Bangalore
 * tunnel that reads their passbook and writes parcel costs. Queued.
 */
export function useRunShiprocketWalletSync(): UseMutationResult<unknown, Error, void> {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      client.request<unknown>('/api/admin/courier-cost/shiprocket/wallet-sync', {
        method: 'POST',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-shiprocket-cost'] });
    },
  });
}

/**
 * Check Shiprocket's invoices against the wallet now: a real sign-in
 * through the Bangalore tunnel that reads only. Queued.
 */
export function useRunShiprocketInvoiceCheck(): UseMutationResult<unknown, Error, void> {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      client.request<unknown>('/api/admin/courier-cost/shiprocket/invoice-check', {
        method: 'POST',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-shiprocket-cost'] });
    },
  });
}

export function useRunShiprocketPortalProbe(): UseMutationResult<unknown, Error, void> {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      client.request<unknown>('/api/admin/courier-cost/shiprocket/portal-probe', {
        method: 'POST',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-shiprocket-cost'] });
    },
  });
}

// ───────── Shiprocket ops console ─────────
//
// `/delhivery` has been a full console for months and this courier had
// none — while production carries both live and failover reaches
// Shiprocket without anybody choosing it per parcel. The wallet DETAIL
// stays on /cost-sync, which already owns it.

export interface ShiprocketAccountView {
  readonly courierAccountId: string;
  readonly label: string;
  readonly isActive: boolean;
  readonly pickupLocationName: string | null;
  readonly walletBalanceInr: string | null;
  readonly walletBalanceAt: string | null;
}

export interface ShiprocketJobRunView {
  readonly at: string;
  readonly ok: boolean;
}

export interface ShiprocketBookingView {
  readonly shipmentId: string;
  readonly shipmentNumber: string;
  readonly awbNumber: string | null;
  /** WHICH carrier their ranking gave us. Null on a pre-2026-09-19 row. */
  readonly carrierName: string | null;
  readonly status: string;
  readonly bookedAt: string | null;
  readonly createdAt: string;
}

export interface ShiprocketOpsStatusView {
  /** CUR-15's question, and the most important one on the page. */
  readonly liveMode: boolean;
  readonly liveWritesEnabled: boolean;
  readonly intakeEnabled: boolean;
  readonly returnAddressConfigured: boolean;
  readonly accounts: readonly ShiprocketAccountView[];
  readonly lastWalletSync: ShiprocketJobRunView | null;
  readonly lastInvoiceCheck: ShiprocketJobRunView | null;
  readonly recentBookings: readonly ShiprocketBookingView[];
}

export interface ShiprocketConnectivityView {
  readonly reachedLiveApi: boolean;
  readonly stubMode: boolean;
  readonly pickupPincode: string | null;
  readonly deliveryPincode: string | null;
  readonly optionCount: number | null;
  readonly cheapestInr: string | null;
  readonly error: string | null;
}

export function useShiprocketStatus(): UseQueryResult<ShiprocketOpsStatusView> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin-shiprocket', 'status'],
    queryFn: () => client.request<ShiprocketOpsStatusView>('/api/admin/shiprocket/status'),
    // Live operational state: which mode the courier is in and whether
    // writes are armed. A stale reading of either is worse than none.
    refetchInterval: 30_000,
  });
}

export function useShiprocketConnectivity(): UseMutationResult<
  ShiprocketConnectivityView,
  Error,
  { from: string; to: string }
> {
  const client = useApiClient();
  return useMutation({
    // A MUTATION although it reads nothing: it spends a real round trip
    // against a rate-limited courier API, so it fires when somebody
    // asks rather than on every render of the page.
    mutationFn: ({ from, to }) =>
      client.request<ShiprocketConnectivityView>(
        `/api/admin/shiprocket/connectivity?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      ),
  });
}

// ── Courier parcels waiting for collection (2026-12-05) ──────────────

/** One parcel a per-parcel courier (Shiprocket) has not collected. */
export interface WaitingCourierParcel {
  shipmentId: string;
  orderId: string | null;
  orderNumber: string | null;
  sellerOrderRef: string | null;
  recipientName: string;
  awbNumber: string | null;
  codAmountInr: string | null;
  ourStatus: string;
  awbGeneratedAt: string | null;
  warehouseName: string;
  /** The courier's own status, read live; null when unreadable. */
  courierStatus: string | null;
  standing: 'BOOKABLE' | 'ALREADY_BOOKED' | 'NEEDS_REBOOK' | 'COLLECTED' | 'UNKNOWN';
  attention: 'REBOOK' | 'STALE' | 'NOT_BOOKED' | null;
}

export interface CourierWallet {
  courierCode: string;
  accountId: string;
  accountLabel: string;
  balanceInr: string | null;
  warnBelowInr: string;
  averageDailySpendInr: string | null;
  low: boolean;
}

/** Read LIVE from the courier on every load, so it is not refetched on focus. */
export function useWaitingCourierParcels(
  courier = 'shiprocket',
): UseQueryResult<{ parcels: WaitingCourierParcel[]; wallets: CourierWallet[] }> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['courier-pickups', 'parcels', courier],
    queryFn: () =>
      client.request<{ parcels: WaitingCourierParcel[]; wallets: CourierWallet[] }>(
        `/api/admin/courier-ops/pickups/parcels?courier=${encodeURIComponent(courier)}`,
      ),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

export function useRunParcelCheck(): UseMutationResult<
  { queued: boolean; jobId: string | null },
  Error,
  void
> {
  const client = useApiClient();
  return useMutation({
    mutationFn: () =>
      client.request<{ queued: boolean; jobId: string | null }>(
        '/api/admin/courier-ops/pickups/parcels/check',
        { method: 'POST', body: {} },
      ),
  });
}

export interface RebookCarrierOption {
  courierCompanyId: number;
  courierName: string;
  rateInr: number;
  estimatedDays: number | null;
  etd: string | null;
}

export interface RebookPreview {
  shipmentId: string;
  orderNumber: string | null;
  awbNumber: string | null;
  codAmountInr: string | null;
  courierStatus: string | null;
  canRebook: boolean;
  refusal: string | null;
  options: RebookCarrierOption[];
}

export interface RebookResult {
  oldShipmentId: string;
  newShipmentId: string;
  newShipmentNumber: string;
  awbNumber: string | null;
  booking: string;
  bookingMessage: string | null;
  pickup: string | null;
}

export function useRebookPreview(shipmentId: string | null): UseQueryResult<RebookPreview> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['courier-parcels', 'rebook-preview', shipmentId],
    queryFn: () => {
      const id = shipmentId as string;
      return client.request<RebookPreview>(`/api/admin/courier-ops/parcels/${id}/rebook`);
    },
    enabled: shipmentId !== null,
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
}

export function useRebookParcel(): UseMutationResult<
  RebookResult,
  Error,
  { shipmentId: string; courierCompanyId: number | null }
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ shipmentId, courierCompanyId }) =>
      client.request<RebookResult>(`/api/admin/courier-ops/parcels/${shipmentId}/rebook`, {
        method: 'POST',
        body: courierCompanyId === null ? {} : { courierCompanyId },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['courier-pickups'] });
    },
  });
}

// ── Rebooked parcels back through the floor (2026-12-06) ─────────────

/** Rebooked boxes (new waybill after packing) waiting for their NEW label. */
export function useRebookedLabelQueue(): UseQueryResult<PrintQueueRow[], Error> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['admin', 'rebooked-label-queue'],
    queryFn: () =>
      client.request<PrintQueueRow[]>('/api/admin/warehouse/printing/rebooked-label-queue'),
  });
}

/** A rebooked box whose new label is printed, waiting to be put on it. */
export interface RelabelRow {
  shipmentId: string;
  shipmentNumber: string;
  awbNumber: string;
  courierCode: string;
  orderNumber: string;
  recipientName: string;
  oldAwbNumber: string | null;
  labelPrintedAtIso: string;
}

export function useRelabelQueue(): UseQueryResult<RelabelRow[], Error> {
  const client = useApiClient();
  return useQuery({
    queryKey: ['warehouse', 'relabel-queue'],
    queryFn: () => client.request<RelabelRow[]>('/api/warehouse/packs/relabel-queue'),
  });
}

export function useRelabelScan(): UseMutationResult<
  {
    shipmentId: string;
    shipmentNumber: string;
    orderNumber: string | null;
    alreadyRelabelled: boolean;
  },
  Error,
  string
> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (awbNumber) =>
      client.request<{
        shipmentId: string;
        shipmentNumber: string;
        orderNumber: string | null;
        alreadyRelabelled: boolean;
      }>('/api/warehouse/packs/relabel', { method: 'POST', body: { awbNumber } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['warehouse', 'relabel-queue'] });
    },
  });
}

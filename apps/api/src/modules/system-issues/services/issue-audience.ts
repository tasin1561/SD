import { SystemIssueKind } from '@skydrop/db';

/**
 * Which list an issue belongs on — the ONE place that decides it.
 *
 * The board was split by WHO ACTS on 2026-12-03, at the owner's call:
 *
 *  - OPERATIONS ("Needs a person"): what staff clear on the floor, on the
 *    phone or with the courier — returns to receive, handover holds,
 *    escalations and pickups — AND money that does not reconcile, which
 *    the owner put here too ("money is on the operations").
 *  - SYSTEM ("System issues"): what only a code or configuration change
 *    clears — courier sign-in and site changes, failed nightly readers,
 *    API errors, workers that keep throwing, email and tracking outages,
 *    backups, the assistant's budget and safety monitor.
 *
 * Decided from the kind and the raiser rather than stored on the row, so
 * the rule is one function a reader can check against the board, it
 * applies to every row already open, and moving a family of issues from
 * one list to the other is a one-line change here instead of a backfill.
 *
 * The kind alone is not enough: INTEGRATION covers both "the courier
 * returned this parcel and nobody received it" (the warehouse) and "this
 * worker keeps erroring" (code). So INTEGRATION, TRACKING_STALLED and
 * OTHER go by WHO RAISED THEM, and a raiser not named below falls to
 * SYSTEM — the list whose readers can tell an operations job when they
 * see one; the reverse would leave a code failure on the floor's list.
 */
export type IssueAudience = 'OPERATIONS' | 'SYSTEM';

export const ISSUE_AUDIENCES: readonly IssueAudience[] = ['OPERATIONS', 'SYSTEM'];

const BY_KIND: Readonly<Partial<Record<SystemIssueKind, IssueAudience>>> = {
  // A packer scanned the same box twice; a supervisor checks the pile.
  [SystemIssueKind.WAREHOUSE_SCAN]: 'OPERATIONS',
  // The courier desk picks a carrier.
  [SystemIssueKind.COURIER_DECISION]: 'OPERATIONS',
  // Owner's call: reconciliation, recharges, invoices, P&L months.
  [SystemIssueKind.MONEY]: 'OPERATIONS',
  // Whoever may cancel with the courier.
  [SystemIssueKind.LIVE_WAYBILL]: 'OPERATIONS',
  // A person reviews a member store's orders.
  [SystemIssueKind.RESELLER_RISK]: 'OPERATIONS',
  [SystemIssueKind.COURIER_PORTAL_LOGIN]: 'SYSTEM',
  [SystemIssueKind.COURIER_PORTAL_CHALLENGE]: 'SYSTEM',
  [SystemIssueKind.COURIER_COST_SYNC]: 'SYSTEM',
  [SystemIssueKind.COURIER_CREDENTIAL]: 'SYSTEM',
  [SystemIssueKind.API_ERROR]: 'SYSTEM',
};

/**
 * Raisers of the mixed kinds whose issues a person clears by doing the
 * work, not by changing code. Named by the `source` they raise with.
 */
export const OPERATIONS_SOURCES: ReadonlySet<string> = new Set([
  // Returns not received, confirmed orders with no shipment, a return
  // that never started, a waybill with no label, the courier and the
  // order disagreeing about a parcel.
  'OrderAttentionService',
  // A pickup nobody requested, or one the courier did not accept.
  'courier-pickup.auto',
  // Boxes not packed with a rider booked, and parcels no rider will come
  // for: the floor packs, rebooks or cancels them (owner, 2026-12-31).
  'courier-pickup.unpacked',
  'courier-pickup.parcels',
  // The courier will not give a label; another courier may be chosen.
  'AwbWalletRedriveService',
  // The courier and the order disagree, and it would not level itself.
  'CourierCatchUpBackfillService',
  'CourierCatchUpService',
  // A customer return accepted but its collection not booked.
  'ReversePickupBookingService',
  // A client's issue that did not reach the courier.
  'SellerIssueEscalationService',
  // A courier escalation message waiting too long.
  'CourierEscalationWatchService',
  // A courier ticket that has to be raised by hand.
  'PortalDispatcherService',
  // A re-attempt the courier would not take, a return it refused.
  'DeliveryActionService',
  // Shiprocket moved an order to a new waybill.
  'ShiprocketCostSyncService',
  // A warehouse with no returns hold bin.
  'warehouse-rto.receive',
]);

/** Raisers whose mixed-kind issues still mean "fix the code" despite a person-ish title. */
const SYSTEM_DESPITE_SOURCE: ReadonlySet<string> = new Set([
  // "A confirmed order has no shipment" raised the MOMENT it happens is a
  // post-commit hook that failed — a code path to fix. OrderAttention's
  // sweep raises the same fact for the floor to work.
  'OrderPostCommitHooksService',
]);

/**
 * Single issues, by dedupe key, that an operations raiser files but only
 * code fixes.
 */
const SYSTEM_KEYS: ReadonlySet<string> = new Set([
  // OrderAttention's sweep: courier webhooks stored and never processed —
  // a job that did not finish, not a parcel to chase.
  'webhooks-unprocessed',
]);

export function issueAudience(
  kind: SystemIssueKind,
  source: string,
  dedupeKey = '',
): IssueAudience {
  const fixed = BY_KIND[kind];
  if (fixed !== undefined) return fixed;
  if (SYSTEM_DESPITE_SOURCE.has(source) || SYSTEM_KEYS.has(dedupeKey)) return 'SYSTEM';
  return OPERATIONS_SOURCES.has(source) ? 'OPERATIONS' : 'SYSTEM';
}

/** The permission that SEES an audience's list (and marks one as being looked at). */
export const VIEW_PERMISSION = {
  OPERATIONS: 'issues.operations.view',
  SYSTEM: 'issues.system.view',
} as const satisfies Record<IssueAudience, string>;

/** The permission that CLOSES an issue on an audience's list. */
export const RESOLVE_PERMISSION = {
  OPERATIONS: 'issues.operations.resolve',
  SYSTEM: 'issues.system.resolve',
} as const satisfies Record<IssueAudience, string>;

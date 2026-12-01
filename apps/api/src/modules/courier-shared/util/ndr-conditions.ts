/**
 * When a parcel is running out on Delhivery's NDR panel (2026-12-01).
 *
 * Moved here from `courier-portal/services/ndr-panel.service.ts`, which
 * re-exports it unchanged. It moved because the API now reads the same
 * facts for the Failed deliveries screen, and nothing outside
 * `courier-portal` may import from it (`portal-worker-isolation.spec.ts`):
 * one rule, read by the worker that stores the snapshot and by the screen
 * that shows it, so the two can never disagree about which parcels are
 * running out. Pure: no Nest, no Prisma.
 */
import { ShipmentStatus } from '@skydrop/db';

/** A parcel in one of these is done: nothing left to run out of. */
export const NDR_FINAL_STATUSES: readonly ShipmentStatus[] = [
  ShipmentStatus.DELIVERED,
  ShipmentStatus.RTO_DELIVERED,
  ShipmentStatus.CANCELLED,
  ShipmentStatus.LOST,
  ShipmentStatus.DAMAGED,
];

export type NdrAlertCondition = 'last-attempt' | 'deadline';

/** The three panel facts the rule reads. Unread (null) never counts. */
export interface NdrConditionInput {
  readonly attemptsFailed: number | null;
  readonly attemptsMax: number | null;
  readonly deadlineDays: number | null;
}

/** Which conditions this snapshot is in. Unreadable (null) fields never alert. */
export function ndrAlertConditions(n: NdrConditionInput): NdrAlertCondition[] {
  const out: NdrAlertCondition[] = [];
  if (
    n.attemptsFailed !== null &&
    n.attemptsMax !== null &&
    n.attemptsMax >= 2 &&
    n.attemptsFailed >= 1 &&
    n.attemptsFailed >= n.attemptsMax - 1
  ) {
    out.push('last-attempt');
  }
  if (n.deadlineDays !== null && n.deadlineDays <= 1) out.push('deadline');
  return out;
}

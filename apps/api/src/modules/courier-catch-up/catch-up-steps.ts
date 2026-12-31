import { OrderStatus } from '@skydrop/db';

/**
 * The order steps a courier scan skipped, in the order they must be walked.
 *
 * ── WHY THIS EXISTS (owner, 2026-12-27) ──────────────────────────────
 * A courier scan only moves an order from where the matrix expects it:
 * IN_TRANSIT from DISPATCHED, OUT_FOR_DELIVERY from IN_TRANSIT, DELIVERED
 * from OUT_FOR_DELIVERY. Two real gaps broke that chain:
 *
 *   1. A parcel the courier COLLECTED before anybody scanned it at our
 *      pack bench or door. The order sits at PICKED, every scan after it
 *      is skipped, and the stock never leaves the shelf. About 900
 *      orders sat like this on 27 Dec 2026, most of them delivered.
 *   2. A parcel whose in-transit or out-for-delivery scan never arrived.
 *      The order sits at DISPATCHED while the courier says DELIVERED, and
 *      DELIVERED is only reachable from OUT_FOR_DELIVERY.
 *
 * The courier's scan is the evidence in both: a parcel cannot be in
 * transit, delivered or on its way back unless it left with them. So the
 * skipped steps are walked, each through the normal matrix edge, and the
 * scan's own transition then lands as usual.
 *
 * Returns:
 *   - `[]`   nothing to walk: the order is at the target, or the scan's
 *            own transition is already allowed from here;
 *   - steps  the statuses to pass through, in order, before the scan's
 *            own transition (the target itself is never included);
 *   - `null` no honest path: the order is somewhere a courier scan says
 *            nothing about (not picked yet, cancelled, already returned
 *            to us). Those are left for a person, never guessed.
 */
export function catchUpSteps(
  current: OrderStatus,
  target: OrderStatus,
  allowedFrom: readonly OrderStatus[],
): OrderStatus[] | null {
  if (current === target || allowedFrom.includes(current)) return [];

  const steps: OrderStatus[] = [...(BEFORE_HANDOVER[current] ?? [])];
  let at = steps.at(-1) ?? current;
  // At most two road steps (DISPATCHED → IN_TRANSIT → OUT_FOR_DELIVERY);
  // the bound keeps a future matrix change from looping.
  for (let i = 0; i < 3 && !allowedFrom.includes(at); i += 1) {
    const next = ON_THE_ROAD_NEXT[at];
    if (next === undefined || next === target) return null;
    steps.push(next);
    at = next;
  }
  return allowedFrom.includes(at) ? steps : null;
}

/**
 * A parcel still in the warehouse on our books. Only orders that were
 * PICKED (the goods are off the shelf and in a tote) or packed: an order
 * not yet picked has no reservation in hand to fulfil, so a scan for it
 * is a question for a person, not a step to take.
 */
export const BEFORE_HANDOVER: Readonly<Partial<Record<OrderStatus, readonly OrderStatus[]>>> = {
  [OrderStatus.PICKED]: [OrderStatus.PACKED, OrderStatus.DISPATCHED],
  [OrderStatus.PACKED]: [OrderStatus.DISPATCHED],
  [OrderStatus.PENDING_DISPATCH]: [OrderStatus.DISPATCHED],
};

/** One step further along the road, as the matrix allows it. */
const ON_THE_ROAD_NEXT: Readonly<Partial<Record<OrderStatus, OrderStatus>>> = {
  [OrderStatus.DISPATCHED]: OrderStatus.IN_TRANSIT,
  [OrderStatus.IN_TRANSIT]: OrderStatus.OUT_FOR_DELIVERY,
  // A failed attempt is followed by another try at the door.
  [OrderStatus.DELIVERY_FAILED]: OrderStatus.OUT_FOR_DELIVERY,
};

/** How far along the road a status is, for "is the courier ahead of us?". */
const PROGRESS: Readonly<Partial<Record<OrderStatus, number>>> = {
  [OrderStatus.DISPATCHED]: 1,
  [OrderStatus.IN_TRANSIT]: 2,
  [OrderStatus.OUT_FOR_DELIVERY]: 3,
  [OrderStatus.DELIVERY_FAILED]: 4,
  [OrderStatus.RTO_INITIATED]: 5,
  [OrderStatus.RTO_IN_TRANSIT]: 6,
  [OrderStatus.DELIVERED]: 7,
  [OrderStatus.LOST_IN_TRANSIT]: 7,
};

/** True when the scan's status is further along than the order's. */
export function courierIsAhead(current: OrderStatus, target: OrderStatus): boolean {
  return (PROGRESS[target] ?? 0) > (PROGRESS[current] ?? 0);
}

/** Every order status the catch-up can start from. */
export const CATCH_UP_FROM: readonly OrderStatus[] = [
  OrderStatus.PICKED,
  OrderStatus.PACKED,
  OrderStatus.PENDING_DISPATCH,
  OrderStatus.DISPATCHED,
  OrderStatus.IN_TRANSIT,
  OrderStatus.OUT_FOR_DELIVERY,
  OrderStatus.DELIVERY_FAILED,
  OrderStatus.RTO_INITIATED,
];

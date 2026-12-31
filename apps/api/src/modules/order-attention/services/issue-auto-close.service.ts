import { Injectable, Logger } from '@nestjs/common';
import {
  OrderStatus,
  ShipmentStatus,
  TicketStatus,
  WalletEntryDirection,
  WithdrawalRequestStatus,
} from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TEST_ORDER_NUMBER_PREFIX } from '../../warehouse-rto/services/rto-receipt.service';
import { SystemIssueService } from '../../system-issues/services/system-issue.service';

const HOUR_MS = 3_600_000;

/** The courier has the parcel, or had it: the order caught up. */
const WITH_COURIER_OR_PAST: readonly OrderStatus[] = [
  OrderStatus.DISPATCHED,
  OrderStatus.IN_TRANSIT,
  OrderStatus.OUT_FOR_DELIVERY,
  OrderStatus.DELIVERED,
  OrderStatus.DELIVERY_FAILED,
  OrderStatus.RTO_INITIATED,
  OrderStatus.RTO_IN_TRANSIT,
  OrderStatus.RTO_RECEIVED,
  OrderStatus.RTO_RESTOCKED,
  OrderStatus.RTO_DAMAGED,
  OrderStatus.LOST_IN_TRANSIT,
];

/** A refused send-back that stopped being a question. */
const RETURN_SETTLED: readonly OrderStatus[] = [
  OrderStatus.DELIVERED,
  OrderStatus.RTO_INITIATED,
  OrderStatus.RTO_IN_TRANSIT,
  OrderStatus.RTO_RECEIVED,
  OrderStatus.RTO_RESTOCKED,
  OrderStatus.RTO_DAMAGED,
  OrderStatus.LOST_IN_TRANSIT,
  OrderStatus.CANCELLED,
  OrderStatus.CANCELLED_BY_ADMIN,
];

const NOT_YET_COLLECTED: readonly ShipmentStatus[] = [
  ShipmentStatus.CREATED,
  ShipmentStatus.AWB_PENDING,
  ShipmentStatus.AWB_GENERATED,
  ShipmentStatus.FAILED_AT_CREATION,
];

const LIVE_TICKET: readonly TicketStatus[] = [TicketStatus.OPEN, TicketStatus.NEGOTIATING];

/** Solved ids, each with the sentence that goes on the closed issue. */
type Solved = ReadonlyMap<string, string>;

/**
 * Alerts about something that HAPPENED rather than something that IS.
 * There is no row to ask "is it fixed?", so the evidence is that it has not
 * happened again for this long; one that comes back opens a new issue.
 * `job-failed:` is deliberately not here: that work did not happen, and
 * silence does not mean somebody did it.
 */
export const QUIET_AFTER_MS: Readonly<Record<string, number>> = {
  'worker-error:': 24 * HOUR_MS,
  'email-failover:': 48 * HOUR_MS,
  'api-error:': 72 * HOUR_MS,
  'external-tracking-shape:': 7 * 24 * HOUR_MS,
};

/**
 * An issue closes by itself once its problem is gone (owner, 2026-12-31:
 * "the issues should be removed automatically when solved").
 *
 * Most raisers already close their own on the success path. These are the
 * ones whose raiser never looks back — it fires once, from a request or a
 * refusal, and the fix happens somewhere else. Each is re-asked here from
 * what the database says NOW.
 *
 * The rule: close only on EVIDENCE that the problem is over, and leave
 * anything unclear open. It reads other modules' rows and writes nothing
 * but the issue itself; it never touches an order, a parcel or money.
 */
@Injectable()
export class IssueAutoCloseService {
  private readonly logger = new Logger(IssueAutoCloseService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly issues: SystemIssueService,
  ) {}

  /** Prefix (the id follows it) → which of those ids are solved. */
  private checks(now: Date): ReadonlyArray<readonly [string, (ids: string[]) => Promise<Solved>]> {
    return [
      ['rto-unreceived:', (ids) => this.returns(ids)],
      ['duplicate-scan:PACK:', (ids) => this.heldParcels(ids)],
      ['duplicate-scan:HANDOVER:', (ids) => this.heldParcels(ids)],
      ['courier-catch-up:', (ids) => this.caughtUp(ids)],
      ['courier-decision-timeout:', (ids) => this.collected(ids)],
      ['courier-raise-manual:', (ids) => this.tickets(ids)],
      ['seller-issue-not-escalated:', (ids) => this.tickets(ids)],
      ['reattempt-escalation-failed:', (ids) => this.tickets(ids)],
      ['seller-rto-refused:', (ids) => this.refusedReturns(ids)],
      ['reverse-pickup-failed:', (ids) => this.reversePickups(ids)],
      ['remittance-withdrawal-unclosed:', (ids) => this.paidWithdrawals(ids)],
      ['return-fee-unpriced:', (ids) => this.returnFees(ids)],
      ['assistant-budget:', (ids) => Promise.resolve(pastMonths(ids, now))],
    ];
  }

  async sweep(now: Date = new Date()): Promise<{ closed: number }> {
    let closed = 0;
    for (const [prefix, check] of this.checks(now)) {
      try {
        const ids = (await this.issues.openDedupeKeys(prefix)).map((k) => k.slice(prefix.length));
        if (ids.length === 0) continue;
        for (const [id, note] of await check(ids)) {
          closed += await this.issues.resolveByKey(`${prefix}${id}`, note);
        }
      } catch (err) {
        // One check failing must not leave the others' issues open.
        this.logger.warn(
          { prefix, err: err instanceof Error ? err.message : String(err) },
          'issue auto-close: one check failed',
        );
      }
    }
    closed += await this.closeQuiet(now);
    if (closed > 0) this.logger.log({ closed }, 'issues closed: their problem is solved');
    return { closed };
  }

  private async closeQuiet(now: Date): Promise<number> {
    let closed = 0;
    for (const [prefix, quietMs] of Object.entries(QUIET_AFTER_MS)) {
      try {
        const rows = await this.prisma.client.systemIssue.findMany({
          where: {
            dedupeKey: { startsWith: prefix },
            resolvedAt: null,
            lastSeenAt: { lt: new Date(now.getTime() - quietMs) },
          },
          select: { dedupeKey: true },
        });
        for (const r of rows) {
          closed += await this.issues.resolveByKey(
            r.dedupeKey,
            `It has not happened again for ${quietMs / HOUR_MS} hours.`,
          );
        }
      } catch (err) {
        this.logger.warn(
          { prefix, err: err instanceof Error ? err.message : String(err) },
          'issue auto-close: the quiet check failed',
        );
      }
    }
    return closed;
  }

  /**
   * The hourly sweep only looks at parcels still marked returned, so one
   * that left that set kept its alert for good.
   */
  private async returns(ids: string[]): Promise<Solved> {
    const rows = await this.prisma.client.shipment.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        status: true,
        rtoReceivedAt: true,
        deletedAt: true,
        supersededAt: true,
        orderShipments: {
          take: 1,
          orderBy: { shipmentSequence: 'asc' },
          select: { order: { select: { orderNumber: true } } },
        },
      },
    });
    const out = new Map<string, string>();
    for (const r of rows) {
      if (r.rtoReceivedAt !== null) out.set(r.id, 'The return was received at the warehouse.');
      else if (r.deletedAt !== null || r.supersededAt !== null)
        out.set(r.id, 'This parcel was cancelled or replaced, so there is nothing to receive.');
      else if (r.status !== ShipmentStatus.RTO_DELIVERED)
        out.set(r.id, 'The courier no longer says this parcel is back with us.');
      else if (r.orderShipments[0]?.order.orderNumber.startsWith(TEST_ORDER_NUMBER_PREFIX) === true)
        out.set(r.id, 'This is a seeded test order, so there is no parcel to receive.');
    }
    return out;
  }

  /**
   * A box scanned twice. Once the courier has delivered it, or it is back
   * and received, or it was cancelled, there is no parcel left to hold.
   * Releasing is safe: a second box with the same label is refused again
   * the moment it is scanned.
   */
  private async heldParcels(ids: string[]): Promise<Solved> {
    const rows = await this.prisma.client.shipment.findMany({
      where: {
        id: { in: ids },
        OR: [
          { status: { in: [ShipmentStatus.DELIVERED, ShipmentStatus.CANCELLED] } },
          { rtoReceivedAt: { not: null } },
          { deletedAt: { not: null } },
        ],
      },
      select: { id: true, status: true, rtoReceivedAt: true },
    });
    return new Map(
      rows.map((r) => [
        r.id,
        r.status === ShipmentStatus.DELIVERED
          ? 'The courier delivered this parcel, so there is nothing left to hold.'
          : r.rtoReceivedAt !== null
            ? 'This parcel came back and was received, so there is nothing left to hold.'
            : 'This parcel was cancelled, so there is nothing left to hold.',
      ]),
    );
  }

  private async caughtUp(ids: string[]): Promise<Solved> {
    const rows = await this.prisma.client.order.findMany({
      where: { id: { in: ids }, status: { in: [...WITH_COURIER_OR_PAST] } },
      select: { id: true },
    });
    return new Map(rows.map((r) => [r.id, 'The order caught up with its parcel.']));
  }

  /** "We chose the courier for you" can be acted on only until collection. */
  private async collected(ids: string[]): Promise<Solved> {
    const rows = await this.prisma.client.shipment.findMany({
      where: {
        id: { in: ids },
        OR: [
          { status: { notIn: [...NOT_YET_COLLECTED] } },
          { deletedAt: { not: null } },
          { supersededAt: { not: null } },
        ],
      },
      select: { id: true },
    });
    return new Map(
      rows.map((r) => [r.id, 'The parcel has left or was cancelled; the choice is made.']),
    );
  }

  private async tickets(ids: string[]): Promise<Solved> {
    const rows = await this.prisma.client.ticket.findMany({
      where: {
        id: { in: ids },
        OR: [
          { status: { notIn: [...LIVE_TICKET] } },
          { courierEscalation: { is: { externalTicketId: { not: null } } } },
        ],
      },
      select: { id: true, status: true },
    });
    return new Map(
      rows.map((r) => [
        r.id,
        LIVE_TICKET.includes(r.status)
          ? 'The ticket is with the courier now.'
          : 'The ticket is closed.',
      ]),
    );
  }

  private async refusedReturns(ids: string[]): Promise<Solved> {
    const rows = await this.prisma.client.orderDeliveryActionRequest.findMany({
      where: { id: { in: ids }, order: { status: { in: [...RETURN_SETTLED] } } },
      select: { id: true },
    });
    return new Map(
      rows.map((r) => [r.id, 'The order was delivered, is coming back, or was cancelled.']),
    );
  }

  private async reversePickups(ids: string[]): Promise<Solved> {
    const rows = await this.prisma.client.shipment.findMany({
      where: { id: { in: ids }, reverseAwbNumber: { not: null } },
      select: { id: true },
    });
    return new Map(rows.map((r) => [r.id, 'The collection is booked.']));
  }

  /** Paid is paid only when a request carries THIS remittance. */
  private async paidWithdrawals(ids: string[]): Promise<Solved> {
    const rows = await this.prisma.client.withdrawalRequest.findMany({
      where: { linkedRemittanceId: { in: ids }, status: WithdrawalRequestStatus.PAID },
      select: { linkedRemittanceId: true },
    });
    const out = new Map<string, string>();
    for (const r of rows)
      if (r.linkedRemittanceId !== null)
        out.set(r.linkedRemittanceId, 'The withdrawal request is marked paid.');
    return out;
  }

  private async returnFees(ids: string[]): Promise<Solved> {
    const rows = await this.prisma.client.sellerWalletEntry.findMany({
      where: {
        linkedOrderId: { in: ids },
        direction: { in: [WalletEntryDirection.RTO_FEE, WalletEntryDirection.CUSTOMER_RETURN_FEE] },
      },
      select: { linkedOrderId: true },
    });
    const out = new Map<string, string>();
    for (const r of rows)
      if (r.linkedOrderId !== null) out.set(r.linkedOrderId, 'The return fee was charged.');
    return out;
  }
}

/** `2026-11:80` — a budget alert is over when its month is. */
function pastMonths(ids: readonly string[], now: Date): Solved {
  const month = now.toISOString().slice(0, 7);
  return new Map(
    ids
      .filter((id) => id.slice(0, 7) < month)
      .map((id) => [id, 'That month is over; the budget started again.']),
  );
}

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  DeliveryActionKind,
  DeliveryActionStatus,
  OrderStatus,
  ShipmentStatus,
  SystemIssueKind,
  SystemIssueSeverity,
} from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../../auth-common/services/audit-log.service';
import { NotificationLedgerService } from '../../notifications/services/notification-ledger.service';
import { EnvService } from '../../../config/env.service';
import {
  Currency,
  NotificationCategory,
  NotificationChannel,
  NotificationRecipientType,
} from '@skydrop/db';
import { NotificationDispatchService } from '../../notification-audience/services/notification-dispatch.service';

/**
 * The in-app topic the needs-attention alert is carried on since
 * 2026-09-20, when its email leg was retired
 * (`RETIRED_EMAIL_TEMPLATES`). Addressed by `orders.view` — the people
 * who can open the order it is about.
 */
export const ORDER_NEEDS_ATTENTION_TOPIC = 'seller.order_needs_attention';
import { TEST_ORDER_NUMBER_PREFIX } from '../../warehouse-rto/services/rto-receipt.service';
import { SystemIssueService } from '../../system-issues/services/system-issue.service';
import { TrackingStatusMappingService } from '../../tracking-events/services/tracking-status-mapping.service';
import { OrderReadService } from '../../order/services/order-read.service';
import { FEE_CURRENCY_KEY } from '../../pricing/services/pricing-engine.service';
import { OrderWriteService } from '../../order/services/order-write.service';
import {
  RESELLER_MONEY_STALE_KEY_PREFIX,
  shipmentMissingIssueKey,
} from '../../order/services/order-post-commit-hooks.service';
import { AwbGenerationJobService } from '../../courier-awb/services/awb-generation-job.service';
import { TrackingEventAppendService } from '../../tracking-events/services/tracking-event-append.service';
import { AwbLabelRecoveryService } from '../../courier-awb/services/awb-label-recovery.service';

/** Where the parcels are. The cutoff is an hour of the DELIVERY day. */
const DELIVERY_TIMEZONE = 'Asia/Kolkata';

/**
 * Any state that means the return is genuinely under way. RTO_RECEIVED
 * and beyond are included deliberately: a parcel can be back on the
 * bench before the scan that says it is travelling ever lands, and
 * alarming about a return that has already arrived is worse than
 * useless.
 */
/** Every pre-dispatch status where a parcel exists and is expected to
 *  carry a waybill. Pick and pack do not check for one, so an order can
 *  travel all the way to PACKED unbooked; the sweep has to look at the
 *  whole stretch rather than only where the booking was first attempted. */
/**
 * How many refusals before we stop asking the courier and just say so.
 *
 * Each retry that fails supersedes the shipment, so an uncapped loop is
 * a live courier call every few hours, forever, on a parcel whose
 * answer is not going to change (CUR-13: a refusal is an opinion about
 * the parcel, not a wobble). Three is enough evidence.
 */
const MAX_AWB_RETRY_SUPERSEDES = 3;

const AWB_EXPECTED_STATUSES: ReadonlySet<OrderStatus> = new Set([
  OrderStatus.CONFIRMED,
  OrderStatus.PENDING_PICK,
  OrderStatus.PICKED,
  OrderStatus.PACKED,
  OrderStatus.PENDING_DISPATCH,
]);

/**
 * Statuses in which an order MUST have a live shipment: confirmed, and not
 * yet anywhere a missing shipment could be explained. PICKED and later
 * cannot be reached without one; these three can, when the provision at
 * CONFIRMED failed (the per-seller courier lookup, a missing setting).
 */
const SHIPMENT_EXPECTED_STATUSES: readonly OrderStatus[] = [
  OrderStatus.CONFIRMED,
  OrderStatus.AWAITING_COURIER,
  OrderStatus.PENDING_PICK,
];

/** Per sweep — a backlog drains over the hourly runs. */
const SHIPMENTLESS_SWEEP_LIMIT = 50;
/** How many failed re-pricings one run asks about again. Bounded for the
 *  same reason every other sweep is: an hourly job must finish. */
const RESELLER_MONEY_SWEEP_LIMIT = 50;

const RTO_UNDERWAY: ReadonlySet<OrderStatus> = new Set([
  OrderStatus.RTO_INITIATED,
  OrderStatus.RTO_IN_TRANSIT,
  OrderStatus.RTO_RECEIVED,
  OrderStatus.RTO_RESTOCKED,
  OrderStatus.RTO_DAMAGED,
  // Terminal ends where a return is no longer the question.
  OrderStatus.DELIVERED,
  OrderStatus.LOST_IN_TRANSIT,
  OrderStatus.CANCELLED_BY_ADMIN,
]);

const SETTING_ENABLED = 'ops.nsa_enabled';
const SETTING_CUTOFF_HOUR = 'ops.nsa_cutoff_hour';
const SETTING_MAX_DAYS = 'ops.nsa_max_days';

/**
 * Shipment statuses meaning the parcel is no longer "out for delivery and
 * late": delivered, on its way back / back, lost, damaged or cancelled.
 * Shared with the seller's failed-attempts list.
 */
export const NSA_PARCEL_GONE_STATUSES: ReadonlySet<ShipmentStatus> = new Set([
  ShipmentStatus.DELIVERED,
  ShipmentStatus.RTO_INITIATED,
  ShipmentStatus.RTO_IN_TRANSIT,
  ShipmentStatus.RTO_DELIVERED,
  ShipmentStatus.LOST,
  ShipmentStatus.DAMAGED,
  ShipmentStatus.CANCELLED,
]);

/** The gone statuses plus a failed attempt: not "out for delivery and late". */
export const NSA_NOT_OVERDUE_STATUSES: ReadonlySet<ShipmentStatus> = new Set([
  ...NSA_PARCEL_GONE_STATUSES,
  ShipmentStatus.DELIVERY_ATTEMPTED,
]);

export interface NsaOrderView {
  readonly orderId: string;
  readonly orderNumber: string;
  readonly sellerId: string;
  readonly sellerName: string | null;
  readonly status: OrderStatus;
  readonly recipientName: string;
  readonly recipientCity: string;
  readonly recipientPhoneE164: string;
  readonly codAmountInr: string | null;
  readonly awbNumber: string | null;
  readonly courierCode: string | null;
  /** Which evening this is — 1 the first night, 2 and 3 after. */
  readonly dayCount: number;
  readonly raisedAt: Date;
  readonly outForDeliveryAt: Date | null;
  readonly acknowledgedAt: Date | null;
  readonly note: string | null;
}

export interface NsaSweepSummary {
  readonly ranAt: Date;
  readonly skippedBeforeCutoff: boolean;
  readonly examined: number;
  readonly raised: number;
  readonly escalated: number;
  readonly cleared: number;
  /** Returns the seller asked for that the courier has not started. */
  readonly stalledReturns: number;
  /** Confirmed orders still carrying no waybill after the grace window. */
  readonly awbless: number;
  /** Confirmed orders with NO live shipment that could not be re-provisioned. */
  readonly shipmentless: number;
  /** Parcels whose courier scans cannot move the order — the model has
   *  no route from where the order is to where the courier says it is. */
  readonly strandedTracking: number;
  /** Returns the courier handed back that nobody has received. */
  readonly unreceivedReturns: number;
  /** Voided shipments of cancelled orders whose waybill is still live
   *  with the courier past the grace window. */
  readonly liveWaybills: number;
  /** Pre-dispatch waybills still without a stored label after an hour,
   *  having been asked for again on this run. */
  readonly labelless: number;
  /** Courier webhooks accepted and never processed — scans that were
   *  dropped, and which nothing else in the estate looks at. */
  readonly stuckWebhooks: number;
  /** Reseller orders whose money is still not re-worked-out after this
   *  run asked again — the ones a person will have to look at. */
  readonly staleResellerMoney: number;
  /** 1 when a fee's FX rate is too old to price with confidence. */
  readonly staleFeeFxRate: number;
}

/** One issue per voided shipment; the suffix is the shipment id. */
const LIVE_WAYBILL_KEY_PREFIX = 'live-waybill:';

/** One issue per shipment whose waybill has no stored label. */
const LABEL_MISSING_KEY_PREFIX = 'awb-label-missing:';
/** The AWB job retries its own label leg for ~20s; ten minutes is well
 *  clear of that, so the sweep never races a job still in flight. */
const LABEL_RETRY_AFTER_MS = 10 * 60_000;
/** Raised only once the label has been missing this long — a courier
 *  whose download link lags a minute is not an incident. */
const LABEL_ALERT_AFTER_MS = 60 * 60_000;
/** Per run; the sweep is hourly and a backlog drains over a few runs. */
const LABEL_SWEEP_LIMIT = 50;

/**
 * A webhook that arrived, authenticated, and was never processed.
 *
 * TRK-2's master gate is `courier_webhooks.status !== RECEIVED`, so a
 * row only ever leaves RECEIVED when its BullMQ job runs. When that job
 * dies for good — its retries exhausted, or the process restarted with
 * the job lost — the row sits at RECEIVED forever and NOTHING looks at
 * it again. A scan the courier told us about is simply dropped, in
 * silence, which is the one failure mode the whole ingest ledger exists
 * to make impossible.
 *
 * It is not hypothetical: on 2026-09-29 production held SEVEN Shiprocket
 * webhooks stuck at RECEIVED since 12–13 September, from the window when
 * their day-first timestamps became an Invalid Date and failed the job
 * (TRK-3). The parser was fixed; those seven scans were never applied
 * and nothing anywhere said so. Found by counting rows, which is not a
 * thing anybody does on a schedule.
 *
 * This RAISES rather than re-queues, deliberately. A stuck row means the
 * processor could not handle that payload, and re-queueing it on a timer
 * is how one bad body becomes a job that fails forever; the useful act
 * is to name it once and stop. It clears itself the moment the rows
 * leave RECEIVED.
 */
const STUCK_WEBHOOK_KEY = 'webhooks-unprocessed';
/** Two BullMQ retry windows and a restart's worth of slack. */
const STUCK_WEBHOOK_AFTER_MS = 60 * 60_000;

/**
 * NSA — Needs Seller Attention.
 *
 * ── WHAT IT MEANS ────────────────────────────────────────────────────
 * A parcel went out for delivery and was STILL out for delivery when the
 * evening came. The van did not reach the customer, and — unlike an NDR
 * — the courier has not said why. Nobody finds out unless somebody asks,
 * and that is the whole point: the seller calls us or we call the
 * courier.
 *
 * ── WHY A FLAG AND NOT A STATUS ──────────────────────────────────────
 * The parcel is still genuinely out for delivery. `status` answers WHERE
 * IT IS and has to keep saying so, because a DELIVERED scan at 8pm needs
 * somewhere to go — the mapping only accepts DELIVERED from
 * OUT_FOR_DELIVERY. An NSA status would need an edge to every terminal
 * it could reach, on each of days 1, 2 and 3, and one missing edge
 * strands the order silently. That is not hypothetical: a missing
 * DELIVERY_FAILED → IN_TRANSIT edge did exactly this to a live parcel
 * for twelve hours in the same week this was written.
 *
 * So: status says where the parcel is, NSA says whether we need to act,
 * and the two cannot contradict each other.
 *
 * ── THE FLAG IS LIVE ONLY WHILE THE PARCEL IS ────────────────────────
 * Every read requires `nsa_cleared_at IS NULL` AND the order still being
 * OUT_FOR_DELIVERY. A parcel that gets delivered overnight stops being
 * flagged the moment its status moves, whether or not the sweep has run
 * since — a stale alarm on a delivered parcel is how people learn to
 * ignore the list.
 */
/** One open issue for "the fee rate is old", not one per currency. */
export function staleFeeFxRateKey(): string {
  return 'fee-fx-rate-stale';
}

@Injectable()
export class OrderAttentionService {
  private readonly logger = new Logger(OrderAttentionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly ledger: NotificationLedgerService,
    private readonly env: EnvService,
    private readonly issues: SystemIssueService,
    private readonly awbJob: AwbGenerationJobService,
    private readonly mapping: TrackingStatusMappingService,
    private readonly orders: OrderReadService,
    // The courier's own scan times (TRK-3) — see reachedStatusAt for why
    // `shipments.updatedAt` cannot answer "how long has this waited".
    private readonly trackingEvents: TrackingEventAppendService,
    // CUR-6 — asks again for a label the AWB job gave up on.
    private readonly labels: AwbLabelRecoveryService,
    // The order WRITE facade — only to re-provision a confirmed order's
    // missing shipment through the same post-commit path (idempotent).
    private readonly orderWrite: OrderWriteService,
    // The needs-attention alert's inbox leg (NOTIF-14). APPENDED, not
    // slotted in beside the ledger it belongs with: the unit specs build
    // this service positionally, so inserting an argument in the middle
    // silently shifts every dependency after it — which presents as
    // `this.issues.raise is not a function`, nowhere near the change.
    private readonly dispatch: NotificationDispatchService,
  ) {}

  /**
   * Which day of an order's out-for-delivery run a given moment falls
   * on, counted in CALENDAR DAYS at the delivery timezone.
   *
   * Calendar days, not elapsed hours: "still out at 6pm on the second
   * evening" is the question, and a parcel that went out at 11pm would
   * otherwise reach "day 2" seven hours later at 6am.
   *
   * Returns 0 before the first cutoff has passed.
   */
  static evenings(outForDeliveryAt: Date, now: Date, cutoffHour: number): number {
    const dayOf = (d: Date): string =>
      new Intl.DateTimeFormat('en-CA', {
        timeZone: DELIVERY_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(d);
    const hourOf = (d: Date): number =>
      Number(
        new Intl.DateTimeFormat('en-GB', {
          timeZone: DELIVERY_TIMEZONE,
          hour: '2-digit',
          hour12: false,
        }).format(d),
      );

    const start = Date.parse(`${dayOf(outForDeliveryAt)}T00:00:00Z`);
    const today = Date.parse(`${dayOf(now)}T00:00:00Z`);
    const wholeDays = Math.floor((today - start) / 86_400_000);
    if (wholeDays < 0) return 0;
    // Today only counts once its own cutoff has passed.
    return hourOf(now) >= cutoffHour ? wholeDays + 1 : wholeDays;
  }

  /**
   * Raise, escalate and tidy up. Idempotent per evening: running it
   * twice in one night changes nothing, because the day number it
   * computes is the same both times.
   */
  async sweep(now: Date = new Date()): Promise<NsaSweepSummary> {
    // Global keys, read straight from system_settings: none of them is
    // seller-overridable, and the resolver is the per-seller path
    // (SET-1). Each falls back to its seeded default rather than
    // refusing to run — a missing row must not stop the floor being told
    // about a stuck parcel.
    const [enabled, cutoffHour, maxDays] = await Promise.all([
      this.globalBool(SETTING_ENABLED, true),
      this.globalInt(SETTING_CUTOFF_HOUR, 18),
      this.globalInt(SETTING_MAX_DAYS, 3),
    ]);

    const summary = {
      ranAt: now,
      skippedBeforeCutoff: false,
      examined: 0,
      raised: 0,
      escalated: 0,
      cleared: 0,
      stalledReturns: 0,
      awbless: 0,
      shipmentless: 0,
      strandedTracking: 0,
      unreceivedReturns: 0,
      liveWaybills: 0,
      labelless: 0,
      staleResellerMoney: 0,
      staleFeeFxRate: 0,
      stuckWebhooks: 0,
    };

    // Runs even when the NSA half is switched off, and before the
    // enabled check: this is not an NSA flag, it is a courier that
    // accepted a cancellation and then did nothing. Gating it behind an
    // unrelated switch is how it would come to be silently off.
    summary.stalledReturns = await this.checkStalledReturns(now);

    // Also unconditional, and for the same reason: an order that has no
    // waybill is not moving, whatever the NSA switch says.
    summary.awbless = await this.checkAwblessConfirmed(now);

    // Also unconditional, and first-class for the same reason: a
    // confirmed order with NO shipment is invisible to the AWB booking,
    // to printing and to the pick list alike — every one of them selects
    // on a shipment row. The check above could not see it either.
    summary.shipmentless = await this.checkShipmentlessConfirmed();

    // Also unconditional: a parcel whose scans cannot move its order is
    // silently misreporting to a seller, whatever the NSA switch says.
    summary.strandedTracking = await this.checkStrandedTracking(now);

    // Also unconditional: a return sitting at our own door, unreceived,
    // is a seller being told their goods are still travelling.
    summary.unreceivedReturns = await this.checkUnreceivedReturns(now);

    // Also unconditional: a cancelled order's waybill left live with the
    // courier is a booking charge not credited back, whatever NSA says.
    summary.liveWaybills = await this.checkLiveWaybills(now);

    // Also unconditional: a parcel with a waybill and no label cannot be
    // scanned at the pack bench, whatever the NSA switch says.
    summary.labelless = await this.checkLabellessAwbs(now);

    // Also unconditional: a reseller order whose money was never
    // re-worked-out after it changed will pay out the stale figure, and
    // the seller and the store split it between them. Nothing to do with
    // NSA, so nothing to do with its switch.
    summary.staleResellerMoney = await this.checkStaleResellerMoney();

    // Also unconditional, and for the same reason: since 2026-09-20 the
    // delivery and RTO fees are AGREED IN TAKA and converted at charge
    // time, so a stale rate is no longer a display problem — it silently
    // decides what every seller is billed.
    summary.staleFeeFxRate = await this.checkStaleFeeFxRate(now);

    // Also unconditional: a courier scan we accepted and never applied
    // is a parcel whose timeline is wrong on every screen that reads it,
    // and nothing else in the estate looks at an unprocessed webhook.
    summary.stuckWebhooks = await this.checkUnprocessedWebhooks(now);

    if (!enabled) return summary;

    // Tidy first, and unconditionally: a parcel that moved on should
    // stop being flagged even on a night the raise half is skipped.
    summary.cleared = await this.clearMoved();

    const candidates = await this.prisma.client.order.findMany({
      where: { status: OrderStatus.OUT_FOR_DELIVERY, deletedAt: null },
      select: {
        id: true,
        sellerId: true,
        orderNumber: true,
        nsaDayCount: true,
        nsaRaisedAt: true,
        nsaClearedAt: true,
        orderShipments: {
          select: { shipment: { select: { status: true } } },
          orderBy: { shipmentSequence: 'desc' },
          take: 1,
        },
      },
    });
    summary.examined = candidates.length;

    for (const order of candidates) {
      try {
        // The order row can lag its parcel: one whose shipment is already
        // delivered, returning, lost or failed-attempt is not overdue, and
        // re-raising it would also undo clearMoved's tidy.
        const shipStatus = order.orderShipments?.[0]?.shipment.status;
        if (shipStatus !== undefined && NSA_NOT_OVERDUE_STATUSES.has(shipStatus)) continue;
        const outAt = await this.outForDeliveryAt(order.id);
        if (outAt === null) continue;
        const evening = OrderAttentionService.evenings(outAt, now, cutoffHour);
        if (evening < 1) continue;
        // Escalation stops climbing at the cap, but the flag STAYS
        // raised — a parcel stuck five nights has not stopped needing
        // attention just because we ran out of numbers for it.
        const day = Math.min(evening, maxDays);
        // The stored count belongs to the silence it was raised for. A
        // parcel that got an answer and is stuck AGAIN starts over: kept,
        // an old count of 3 meant no later night could ever exceed it, and
        // the parcel never came back to the list.
        const first = order.nsaRaisedAt === null || order.nsaRaisedAt < outAt;
        const told = first ? 0 : order.nsaDayCount;
        const reopened = order.nsaClearedAt !== null;
        if (!reopened && day <= told) continue;

        // Guarded on the day count we read, so two sweeps racing at the
        // cutoff cannot both raise: the second updates nothing.
        const claimed = await this.prisma.client.order.updateMany({
          where: {
            id: order.id,
            nsaDayCount: order.nsaDayCount,
            nsaClearedAt: reopened ? { not: null } : null,
          },
          data: {
            nsaDayCount: day,
            nsaClearedAt: null,
            // Whoever chased the last silence is not chasing this one; what
            // they wrote stays on the audit trail.
            ...(first
              ? {
                  nsaRaisedAt: now,
                  nsaAcknowledgedAt: null,
                  nsaAcknowledgedByStaffId: null,
                  nsaNote: null,
                }
              : {}),
          },
        });
        if (claimed.count === 0) continue;

        if (first || reopened) summary.raised += 1;
        else summary.escalated += 1;
        // Back on the list on a night the seller already heard about.
        if (day <= told) continue;

        // Tell the seller, once per evening.
        //
        // Best-effort and AFTER the flag is durable: the flag is the
        // fact, the email is a reflection of it, and a mail server
        // having a bad minute must not mean nobody is told there is a
        // stuck parcel (NOTIF-1's discipline, applied outside M11's own
        // listener). The eventId carries the DAY, so re-running the
        // sweep the same evening dedups on NOTIF-2's composite key
        // while tomorrow's escalation is a genuinely new message.
        await this.notifySeller(order.id, day, outAt).catch((err: unknown) => {
          this.logger.warn(
            { err: err instanceof Error ? err.message : String(err), orderId: order.id },
            'NSA raised but the seller could not be told',
          );
        });

        await this.audit.log({
          actorType: 'SYSTEM',
          actorId: null,
          sellerId: order.sellerId,
          action: 'order.nsa_raised',
          entityType: 'order',
          entityId: order.id,
          severity: day >= maxDays ? 'HIGH' : 'MEDIUM',
          metadata: {
            orderNumber: order.orderNumber,
            dayCount: day,
            outForDeliveryAt: outAt.toISOString(),
          },
        });
      } catch (err) {
        // One order's problem must not stop the rest being flagged —
        // the same fan-out discipline as the manifest and AWB sagas.
        this.logger.error(
          { err: err instanceof Error ? err.message : String(err), orderId: order.id },
          'NSA sweep failed for one order; continuing',
        );
      }
    }

    this.logger.log({ ...summary, cutoffHour }, 'NSA sweep complete');
    return summary;
  }

  /**
   * Stamp `nsa_cleared_at` on anything flagged that is no longer out for
   * delivery. Bookkeeping rather than enforcement — the reads already
   * require the order to be OUT_FOR_DELIVERY, so a parcel that moves is
   * off the list immediately whether or not this has run.
   */
  /**
   * A return the seller asked for that never started.
   *
   * The seller clicks "send it back", Delhivery accepts the
   * cancellation, and then — sometimes — nothing. No RTO scan, and the
   * order sits in OUT_FOR_DELIVERY while the seller believes their
   * goods are on the way back. Nothing else in the system notices:
   * the request row says EXECUTED because the courier really did accept
   * it, and every downstream step is waiting on a scan that is not
   * coming.
   *
   * So this is the one check that the RTO chain cannot make for itself,
   * and it is why "we told the courier" is not the same fact as "the
   * parcel is coming back".
   *
   * Clears itself once the order reaches any RTO state — including
   * RTO_RECEIVED, for a parcel that came back faster than a scan did.
   */
  /**
   * A confirmed order that still has no waybill.
   *
   * The AWB is generated at confirmation (CUR-2b) by a listener on the
   * lifecycle bus, which fires ONCE, on ENTRY to CONFIRMED. If that
   * attempt and its BullMQ retries all fail, nothing ever asks again:
   * the order is already CONFIRMED so the listener will not re-fire, and
   * the manifest-close job only reaches parcels that got picked and
   * packed — which this one cannot be, because a picker works from a
   * queue it is in, and it is, but nobody is watching whether it moves.
   *
   * SD-2026-26-000003 sat exactly there for a day: reserved stock, a
   * shipment, no waybill, no error anywhere a person looks. The order
   * had not failed. It had simply stopped, quietly, and the only symptom
   * was its absence from a list.
   *
   * So this does two things, in this order:
   *
   *   1. ASKS AGAIN. `processOrder` is idempotent and gated on
   *      `awbNumber` (CUR-9), so a retry never doubles a real booking or
   *      a real charge. If the original failure was transient this just
   *      fixes it. If the courier refuses, the refusal now routes the
   *      order to manual placement (CUR-13/CUR-14) — which is the whole
   *      point: the retry is what DELIVERS that routing to an order that
   *      was already past the moment it would otherwise have happened.
   *
   *   2. RAISES an issue if it is still stuck afterwards. That is the
   *      case where asking again is not the answer and a person is
   *      needed — and it is now a card on /system-issues rather than a
   *      row nobody queries.
   *
   * Clears itself once the order has a waybill or has moved on.
   */
  private async checkAwblessConfirmed(now: Date): Promise<number> {
    const hours = await this.globalInt('ops.awb_stall_alert_hours', 6);
    const cutoff = new Date(now.getTime() - hours * 3_600_000);

    // The LIVE shipment only: a superseded one carries `supersededAt`
    // and has a CREATED successor (CUR-7), so filtering on status alone
    // would keep re-flagging a parcel that was already retired.
    //
    // Every pre-dispatch status, not just CONFIRMED (2026-09-03). Pick
    // and pack do not check for a waybill, so an order whose
    // confirmation-time booking failed can be picked and packed anyway
    // and end up boxed with nothing to scan at the handover bench. That
    // used to be caught by manifest close re-running the AWB job; now
    // that the bench dispatches directly, a manifest may never be
    // closed, and this sweep is the only thing left asking.
    const links = await this.prisma.client.orderShipment.findMany({
      where: {
        order: { status: { in: [...AWB_EXPECTED_STATUSES] }, deletedAt: null },
        shipment: {
          status: ShipmentStatus.CREATED,
          awbNumber: null,
          supersededAt: null,
          deletedAt: null,
          createdAt: { lt: cutoff },
        },
      },
      select: {
        orderId: true,
        shipmentId: true,
        order: { select: { orderNumber: true, sellerId: true } },
      },
    });
    if (links.length === 0) return 0;

    let stuck = 0;
    for (const link of links) {
      const key = `awb-stalled:${link.orderId}`;

      // 1. Ask again — but not forever.
      //
      // A courier that has REFUSED a parcel several times has formed an
      // opinion, and it will be the same opinion next time (CUR-13).
      // Asking again is then a real write against a live account for
      // nothing, and it supersedes the shipment each time, so the
      // retries also hide themselves: see the settled check below.
      // SD-2026-26-000001 was doing exactly this on a seven-hour cycle
      // — refused, superseded, clock reset, refused again — with no
      // issue ever raised and nobody aware of it.
      const priorAttempts = await this.prisma.client.orderShipment.count({
        where: { orderId: link.orderId, shipment: { supersededAt: { not: null } } },
      });
      const exhausted = priorAttempts >= MAX_AWB_RETRY_SUPERSEDES;
      if (!exhausted) {
        // Per-order isolation: one courier throwing must not stop the
        // others being retried, the same fan-out discipline as the AWB
        // job's own loop (CUR-2).
        try {
          await this.awbJob.processOrder(link.orderId);
        } catch (err) {
          this.logger.warn(
            { orderId: link.orderId, err: (err as Error).message },
            'AWB retry for a stalled order threw — falling through to the issue',
          );
        }
      }

      // 2. Did that settle it? Re-read rather than trusting the result:
      //    a refusal routes the ORDER (to PENDING_MANUAL_PLACEMENT) and
      //    supersedes the SHIPMENT, so the answer lives in the rows, not
      //    in the return value.
      const after = await this.prisma.client.order.findUnique({
        where: { id: link.orderId },
        select: { status: true },
      });
      // Ask about the order's CURRENT live shipment, not the one this
      // loop started with.
      //
      // `supersededAt !== null` used to count as settled here, on the
      // reasoning that a refusal routes the order away and retires the
      // shipment. That holds when the routing happens. When it does not
      // — a refusal on an order already past CONFIRMED — the supersede
      // is not a resolution at all: it is the identical problem wearing
      // a new row, and treating it as success meant every retry CLOSED
      // the issue it should have raised. An order refused four times
      // over two days therefore never appeared anywhere.
      const live = await this.prisma.client.orderShipment.findFirst({
        where: { orderId: link.orderId, shipment: { supersededAt: null, deletedAt: null } },
        orderBy: { shipmentSequence: 'desc' },
        select: { shipment: { select: { awbNumber: true } } },
      });
      const settled =
        after === null ||
        !AWB_EXPECTED_STATUSES.has(after.status) ||
        live === null ||
        live.shipment.awbNumber !== null;

      if (settled) {
        await this.issues.resolveByKey(
          key,
          `Sorted — the order is now ${(after?.status ?? 'gone').toString().toLowerCase().replaceAll('_', ' ')}.`,
        );
        continue;
      }

      stuck += 1;
      await this.issues.raise({
        kind: SystemIssueKind.INTEGRATION,
        severity: SystemIssueSeverity.HIGH,
        title: exhausted
          ? `${link.order.orderNumber}: the courier has refused this parcel ${priorAttempts} times`
          : `${link.order.orderNumber}: no waybill ${hours}h after its parcel was created`,
        detail: exhausted
          ? `The courier has been asked ${priorAttempts} times and refused every time, so we have ` +
            'stopped asking: a refusal is an opinion about this parcel and it will be the same ' +
            'opinion tomorrow. Nothing else will move this order.\n\n' +
            'Open it, read the last AWB error on the shipment, and either fix what the courier ' +
            'objected to or place it with another courier by hand. Until then the client ' +
            'believes it is on its way.'
          : 'This order was confirmed and its stock reserved, but no courier has issued a ' +
            'waybill for it and a retry just now did not get one either. Nothing downstream ' +
            'will move it, and if it has already been picked and packed it will sit at the ' +
            'handover bench with no label to scan — the confirmation-time attempt does not ' +
            'repeat on its own.\n\n' +
            'The client believes this order is on its way. Open the order, read the last AWB ' +
            'error on the shipment, and either fix what the courier objected to or place it ' +
            'manually.',
        source: 'OrderAttentionService',
        dedupeKey: key,
        metadata: {
          orderId: link.orderId,
          orderNumber: link.order.orderNumber,
          shipmentId: link.shipmentId,
          sellerId: link.order.sellerId,
          refusals: priorAttempts,
          retriesExhausted: exhausted,
        },
      });
    }
    return stuck;
  }

  /**
   * A confirmed order with no live shipment at all.
   *
   * `checkAwblessConfirmed` starts from shipment rows, so an order whose
   * provision at CONFIRMED failed (the per-seller default-courier lookup
   * fails CLOSED on purpose, CUR-19) was invisible to it, to the AWB
   * listener (`NO_LIVE_SHIPMENT`, silently) and to the pick queue. This
   * re-provisions it through the same post-commit path the transition
   * uses — idempotent under the provision's per-order lock, so a hook
   * running at the same moment cannot produce a second parcel — asks for
   * its waybill, and raises only if it still has none. Clears the
   * `shipment-missing:<orderId>` issue the hook raised once it works.
   *
   * Never throws: one order's failure must not cost the rest their retry.
   */
  private async checkShipmentlessConfirmed(): Promise<number> {
    let orders: Array<{ id: string; orderNumber: string; sellerId: string; status: OrderStatus }>;
    try {
      orders = await this.prisma.client.order.findMany({
        where: {
          status: { in: [...SHIPMENT_EXPECTED_STATUSES] },
          deletedAt: null,
          orderShipments: { none: { shipment: { deletedAt: null, supersededAt: null } } },
        },
        orderBy: { createdAt: 'asc' },
        take: SHIPMENTLESS_SWEEP_LIMIT,
        select: { id: true, orderNumber: true, sellerId: true, status: true },
      });
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Shipment-less order check failed this run; the rest of the sweep continues',
      );
      return 0;
    }

    let stuck = 0;
    for (const o of orders) {
      const key = shipmentMissingIssueKey(o.id);
      try {
        await this.orderWrite.reprovisionShipment(o.id);
      } catch (err) {
        stuck += 1;
        const error = err instanceof Error ? err.message : String(err);
        await this.issues.raise({
          kind: SystemIssueKind.INTEGRATION,
          severity: SystemIssueSeverity.HIGH,
          title: `${o.orderNumber}: confirmed with no shipment — nothing can book, print or pick it`,
          detail:
            `This order is ${o.status.toLowerCase().replaceAll('_', ' ')} but has no live ` +
            `shipment, and creating one just now failed: ${error}\n\n` +
            'Every queue that moves a parcel selects on a shipment, so this order is invisible ' +
            'to all of them while the client believes it is on its way. This retries every ' +
            "hour; fix the cause (usually the client's ops.default_courier_code override or the " +
            'default warehouse setting) and it clears itself.',
          source: 'OrderAttentionService',
          dedupeKey: key,
          metadata: { orderId: o.id, orderNumber: o.orderNumber, sellerId: o.sellerId, error },
        });
        continue;
      }
      // The shipment exists now; ask for its waybill as the confirmation
      // would have (CUR-2b). A failure here is the AWB sweep's to raise,
      // on its next run, with the parcel named.
      try {
        await this.awbJob.processOrder(o.id);
      } catch (err) {
        this.logger.warn(
          { orderId: o.id, err: (err as Error).message },
          'Waybill request after re-provisioning threw — the AWB-less check will follow it up',
        );
      }
      await this.issues.resolveByKey(key, 'The order has a shipment now.');
    }
    return stuck;
  }

  /**
   * A reseller order changed, and the money behind it was never
   * re-worked-out (2026-09-19).
   *
   * ── WHAT THIS CATCHES ────────────────────────────────────────────────
   * `OrderPostCommitHooksService.runForMoneyAffectingEdit` re-prices a
   * reseller order's credits after its COD, contents or payment mode
   * move. It runs POST-COMMIT and swallows its own failure on purpose —
   * the edit is the durable fact and the money is its reflection (the
   * visible-vs-silent rule). Until now the only trace was a HIGH audit
   * row, and nothing reads audit rows: the order said one figure, the
   * plan behind it another, and the STALE one is what would be paid to
   * the store and the seller weeks later.
   *
   * ── THE OPEN ISSUES ARE THE WORKLIST ─────────────────────────────────
   * Nothing on the order records "this still needs re-pricing", and a
   * column for it would be a second source of truth for what the issue
   * already states. So the sweep asks the issue tracker which orders are
   * still flagged and re-runs the SAME hook on each — a success clears
   * the issue, a failure bumps it, and a failure that turns out to be
   * unrecoverable (a credit already paid) swaps it for the divergence,
   * which is never retried because asking again cannot change the
   * answer.
   *
   * Bounded per run, and every order isolated: one order that cannot be
   * priced must not stop the next from being.
   */
  /**
   * A fee agreed in a foreign currency is only as right as the rate.
   *
   * Nothing fetches rates automatically (M16 deferred that to Phase 1B),
   * so `fx_rates` moves only when somebody sets it by hand — and on the
   * day the fees became taka-denominated the stored BDT→INR rate was 27
   * days old. Before that this was cosmetic: a stale rate made a display
   * figure slightly wrong. Now it decides what every seller is charged
   * on every parcel, and a rate nobody has touched in a month is a
   * systematic mis-pricing that no other check would ever mention.
   *
   * MEDIUM, not HIGH: the charge is not wrong in a way that needs
   * somebody at 3am, and raising louder for something that will be true
   * every day until a human updates a number is how an alert gets
   * ignored. It clears itself the moment the rate is set.
   */
  private async checkStaleFeeFxRate(now: Date): Promise<number> {
    /*
      WAS a hard-coded `const STALE_DAYS = 7`, justified as "widening it
      only delays an alarm, and one more tunable earns less than it costs
      here". That reasoning assumed the rate gets refreshed every week or
      two, so a week of silence was a nudge somebody would act on.

      Skydrop's actual pricing policy (owner, 2026-10-24) is a FIXED rate,
      held deliberately until a material FX move, because re-pricing on
      every wiggle is worse for a client than the drift is. Under that
      policy an age-based alarm is permanent BY CONSTRUCTION — this one
      had raised 820 times and would have raised hourly for ever. The
      note under this method's own MEDIUM severity says that an alert
      which "will be true every day until a human updates a number is how
      an alert gets ignored"; left alone, this became exactly that, and a
      board carrying permanent noise is what trains somebody to skim past
      the alert that does matter.

      So the POLICY is now expressible rather than the check deleted.
      `ops.fee_fx_rate_review_days` is how long a rate may stand before
      anybody is asked to look at it, and **0 means never ask** — the
      fixed-rate policy, stated. The check itself is untouched and an
      operator who does track the market gets the alarm back by setting a
      number.

      WHY THE DEFAULT IS 0 AND NOT 7: the fallback has to match the house
      policy, because a default nobody has set is what every environment
      runs on, and this one would otherwise re-create the noise in every
      fresh database. It is a deliberate answer, not a silenced defect —
      and the distinction is real, because the system CANNOT detect the
      event the policy actually waits for: nothing fetches rates (M16
      deferred that to Phase 1B), so age is the only signal available and
      it is not the one that should trigger a re-price.
    */
    const STALE_DAYS = await this.globalInt('ops.fee_fx_rate_review_days', 0);
    if (STALE_DAYS <= 0) {
      await this.issues.resolveByKey(
        staleFeeFxRateKey(),
        'Fee exchange rates are held fixed by policy and reviewed when the market moves, not on a timer (ops.fee_fx_rate_review_days = 0).',
      );
      return 0;
    }
    // Read from the pricing engine's own map rather than restated here.
    // A fourth fee then joins this sweep by existing, and there is no
    // second list to drift — the CNS-2 / BIN-1 discipline.
    const currencyKeys = Object.values(FEE_CURRENCY_KEY);
    const rows = await this.prisma.client.systemSetting.findMany({
      where: { key: { in: currencyKeys } },
      select: { key: true, valueString: true },
    });
    // Only a NON-rupee fee depends on a rate at all.
    const foreign = [
      ...new Set(
        rows
          .map((r) => (r.valueString ?? 'INR').toUpperCase())
          .filter((c) => c !== 'INR' && c !== ''),
      ),
    ];
    if (foreign.length === 0) {
      // Every fee is back in rupees, so the rate no longer prices
      // anything — close the issue rather than leave it open forever.
      await this.issues.resolveByKey(
        staleFeeFxRateKey(),
        'Every fee is agreed in INR again, so no exchange rate is used to price one.',
      );
      return 0;
    }

    const stale: string[] = [];
    for (const currency of foreign) {
      const pair = [
        { fromCurrency: currency as Currency, toCurrency: Currency.INR },
        { fromCurrency: Currency.INR, toCurrency: currency as Currency },
      ];
      const rate = await this.prisma.client.fxRate.findFirst({
        where: { OR: pair },
        select: { updatedAt: true },
        orderBy: { updatedAt: 'desc' },
      });
      const ageDays =
        rate === null
          ? Number.POSITIVE_INFINITY
          : (now.getTime() - rate.updatedAt.getTime()) / 86_400_000;
      if (ageDays > STALE_DAYS) {
        stale.push(
          rate === null
            ? `${currency}: no rate at all`
            : `${currency}: last set ${Math.floor(ageDays)} days ago`,
        );
      }
    }
    if (stale.length === 0) {
      await this.issues.resolveByKey(
        staleFeeFxRateKey(),
        'The exchange rate behind the fees has been updated.',
      );
      return 0;
    }

    await this.issues.raise({
      kind: SystemIssueKind.MONEY,
      severity: SystemIssueSeverity.MEDIUM,
      title: 'A fee is priced from a stale exchange rate',
      detail:
        `The delivery and/or return fee is agreed in a currency whose rate has not been ` +
        `updated recently, so every parcel is being charged from it: ${stale.join('; ')}.\n\n` +
        'Nothing fetches rates automatically, so this only changes when somebody sets it on ' +
        'the FX screen. Until then clients are billed at the old rate — not wrong exactly, ' +
        'but not current either. This clears itself once the rate is updated.',
      source: 'OrderAttentionService',
      dedupeKey: staleFeeFxRateKey(),
      metadata: { stale, staleAfterDays: STALE_DAYS },
    });
    return 1;
  }

  private async checkStaleResellerMoney(): Promise<number> {
    let keys: readonly string[];
    try {
      keys = await this.issues.openDedupeKeys(RESELLER_MONEY_STALE_KEY_PREFIX);
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Stale reseller-money check could not read its own issues this run; the sweep continues',
      );
      return 0;
    }

    let stuck = 0;
    for (const key of keys.slice(0, RESELLER_MONEY_SWEEP_LIMIT)) {
      const orderId = key.slice(RESELLER_MONEY_STALE_KEY_PREFIX.length);
      if (orderId === '') continue;
      try {
        const outcome = await this.orderWrite.retryResellerMoneyRecalculation(orderId);
        if (outcome.refusal !== null) stuck += 1;
      } catch (err) {
        // The hook never throws; this is the belt to its braces.
        stuck += 1;
        this.logger.warn(
          { orderId, err: err instanceof Error ? err.message : String(err) },
          'Re-pricing a reseller order threw on retry; its issue stays open',
        );
      }
    }
    return stuck;
  }

  /**
   * The courier is telling us something the order model cannot express.
   *
   * ── WHAT THIS CATCHES ────────────────────────────────────────────────
   * The tracking processor advances the SHIPMENT from a scan and then
   * asks the order to follow. When the order's current status is not in
   * the mapping's `allowedFromOrderStatuses`, the monotonic-forward
   * guard (TRK-4) skips the transition — correctly, most of the time: a
   * stale scan arriving after DELIVERED, or two scans landing out of
   * order, must not drag an order backwards.
   *
   * But the SAME skip, on the SAME parcel, over and over, is not a
   * stale scan. It is a hole in the model, and it is invisible: the
   * skip is logged at debug, the webhook is marked PROCESSED, and the
   * timeline fills in correctly while the order status quietly lies to
   * the seller.
   *
   * SD-TEST-523902 and SD-TEST-524086 sat in DELIVERY_FAILED for two
   * days while twenty-four RTO_IN_TRANSIT scans arrived and were
   * dropped, because RTO_IN_TRANSIT was reachable only from
   * RTO_INITIATED and Delhivery had not sent that scan. Both sellers
   * were told delivery had failed while their goods were most of the
   * way home. Nothing anywhere said so; it was found by a person
   * noticing an order looked wrong.
   *
   * ── HOW A REAL GAP IS TOLD FROM A STALE SCAN ─────────────────────────
   * By asking whether the order has EVER been where the scan says it
   * is. A stale scan names somewhere the order has already been —
   * `order_events` proves it, and the skip is correct. A gap names
   * somewhere the order has never reached and now cannot: the scan is
   * ahead, not behind, and no amount of waiting fixes it.
   *
   * NO RETRY, deliberately, unlike the AWB sweep: asking again cannot
   * help when the refusal is the matrix saying there is no such edge.
   * The fix is a code change, so the useful act is to say so — loudly,
   * once, with the parcel named.
   */
  private async checkStrandedTracking(now: Date): Promise<number> {
    const hours = await this.globalInt('ops.tracking_stranded_alert_hours', 6);
    const cutoff = new Date(now.getTime() - hours * 3_600_000);

    const links = await this.prisma.client.orderShipment.findMany({
      where: {
        shipment: {
          supersededAt: null,
          deletedAt: null,
          // Something the courier told us, long enough ago that a
          // momentarily out-of-order pair of scans would have settled.
          updatedAt: { lt: cutoff },
          trackingEvents: { some: {} },
        },
        order: { deletedAt: null },
      },
      select: {
        orderId: true,
        shipmentId: true,
        shipment: { select: { status: true, shipmentNumber: true, updatedAt: true } },
        order: { select: { status: true, orderNumber: true, sellerId: true } },
      },
    });

    let stranded = 0;
    for (const link of links) {
      const key = `tracking-stranded:${link.shipmentId}`;

      // What SHOULD the order be, given where the courier says the
      // parcel is? Asked of the one mapping that owns that question
      // (TRK-5) rather than restated here, so this cannot drift from
      // the rule the processor actually applies.
      const decision = this.mapping.mapScan(link.shipment.status);
      const target =
        decision.kind === 'TRANSITION' || decision.kind === 'DELIVERY_ATTEMPT'
          ? decision.targetOrderStatus
          : null;
      const allowedFrom =
        decision.kind === 'TRANSITION' || decision.kind === 'DELIVERY_ATTEMPT'
          ? decision.allowedFromOrderStatuses
          : [];

      // A TERMINAL order has deliberately stopped following its parcel:
      // an order cancelled while the box was already moving will keep
      // receiving transit scans forever, and none of them should move
      // it. Flagging those would bury the real ones — and a watchdog
      // that cries wolf gets muted. Asked of the state machine rather
      // than a list here, so a new terminal status is covered the day
      // it is added.
      const settled =
        target === null ||
        this.orders.isTerminalStatus(link.order.status) ||
        link.order.status === target ||
        allowedFrom.includes(link.order.status);
      if (settled) {
        await this.issues.resolveByKey(key, 'The order caught up with its parcel.');
        continue;
      }

      // Has the order ALREADY been where this scan says? Then the scan
      // is behind, the skip is right, and there is nothing to report.
      const beenThere = await this.prisma.client.orderEvent.count({
        where: { orderId: link.orderId, toStatus: target },
      });
      if (beenThere > 0) continue;

      stranded += 1;
      await this.issues.raise({
        kind: SystemIssueKind.TRACKING_STALLED,
        severity: SystemIssueSeverity.HIGH,
        title: `${link.order.orderNumber}: the courier says ${link.shipment.status}, the order says ${link.order.status}`,
        detail:
          `The courier has moved ${link.shipment.shipmentNumber} to ${link.shipment.status}, but ` +
          `the order is ${link.order.status} and there is no route between them — so every scan ` +
          `arriving for this parcel is being dropped, and the client is being told something ` +
          `that is no longer true.\n\n` +
          `This is not a stale scan: the order has never been ${target}. It is a missing edge ` +
          `between the tracking mapping (TrackingStatusMappingService) and the order state ` +
          `machine, which must agree exactly (F6). Waiting will not fix it and neither will a ` +
          `retry — add the edge to both, then move this order on with a manual scan.`,
        source: 'OrderAttentionService',
        dedupeKey: key,
        metadata: {
          orderId: link.orderId,
          orderNumber: link.order.orderNumber,
          shipmentId: link.shipmentId,
          shipmentNumber: link.shipment.shipmentNumber,
          sellerId: link.order.sellerId,
          orderStatus: link.order.status,
          shipmentStatus: link.shipment.status,
          expectedOrderStatus: target,
        },
      });
    }
    return stranded;
  }

  private async checkStalledReturns(now: Date): Promise<number> {
    const hours = await this.globalInt('ops.rto_stall_alert_hours', 48);
    const cutoff = new Date(now.getTime() - hours * 3_600_000);

    const executed = await this.prisma.client.orderDeliveryActionRequest.findMany({
      where: {
        action: DeliveryActionKind.RTO,
        status: DeliveryActionStatus.EXECUTED,
        executedAt: { lt: cutoff },
      },
      select: { id: true, orderId: true, executedAt: true, sellerId: true },
    });
    if (executed.length === 0) return 0;

    const orders = await this.prisma.client.order.findMany({
      where: { id: { in: executed.map((r) => r.orderId) } },
      select: { id: true, orderNumber: true, status: true },
    });
    const byId = new Map(orders.map((o) => [o.id, o]));

    let stalled = 0;
    for (const req of executed) {
      const order = byId.get(req.orderId);
      if (order === undefined) continue;
      const key = `rto-stalled:${req.id}`;

      if (RTO_UNDERWAY.has(order.status)) {
        // It started after all. Say so rather than leaving a card that
        // a person has to work out is stale.
        await this.issues.resolveByKey(key, `The return started — order is ${order.status}.`);
        continue;
      }
      stalled += 1;
      const since = req.executedAt ?? cutoff;
      await this.issues.raise({
        kind: SystemIssueKind.INTEGRATION,
        severity: SystemIssueSeverity.HIGH,
        title: `${order.orderNumber}: the courier accepted a return that never started`,
        detail:
          `The client asked for this parcel back on ${since.toISOString().slice(0, 16)} and the ` +
          `courier accepted, but ${hours}h later there is still no return scan — the order is ` +
          `${order.status.toLowerCase().replaceAll('_', ' ')}.\n\n` +
          'The client believes their goods are coming back. Either the parcel was already too ' +
          'far along to stop and is still being delivered, or the cancellation was accepted and ' +
          'dropped. Check the AWB in the courier portal and tell the client which it is.',
        source: 'OrderAttentionService',
        dedupeKey: key,
        metadata: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          sellerId: req.sellerId,
          orderStatus: order.status,
          requestedAt: since.toISOString(),
        },
      });
    }
    return stalled;
  }

  /**
   * The courier handed it back and nobody received it.
   *
   * The mirror image of `checkStalledReturns`, which watches for a
   * return that never STARTED. This watches for one that finished and
   * then stopped: the parcel is at our door, the order still says
   * RTO_IN_TRANSIT, and the seller is being told their goods are on
   * their way back.
   *
   * TRK-6 makes the wait correct — only a person at the bench may say a
   * parcel is physically back, because a webhook driving RTO_RECEIVED
   * would let a bad scan trigger the restock/write-off chain with
   * nobody having seen the goods. What was missing is anybody being
   * TOLD. SD-TEST-524086 sat this way for five days and was found by a
   * person noticing an order looked wrong.
   *
   * Clears itself the moment the parcel is received, so a warehouse
   * working through the queue is not also tidying up after it.
   */
  private async checkUnreceivedReturns(now: Date): Promise<number> {
    const hours = await this.globalInt('ops.rto_receipt_alert_hours', 48);
    const cutoff = new Date(now.getTime() - hours * 3_600_000);

    // Candidates by STATUS only — the age is decided below, from the
    // courier's own scan. Filtering on `updatedAt` here was the
    // original shape and was wrong for the same reason the worklist's
    // display was: it is `@updatedAt`, so any unrelated write to the
    // row pushes a long-waiting parcel back below the cutoff and the
    // alert never fires. Silent, and permanent.
    const landed = await this.prisma.client.shipment.findMany({
      where: {
        deletedAt: null,
        status: ShipmentStatus.RTO_DELIVERED,
        supersededAt: null,
      },
      select: {
        id: true,
        shipmentNumber: true,
        awbNumber: true,
        rtoReceivedAt: true,
        awbGeneratedAt: true,
        updatedAt: true,
        orderShipments: {
          orderBy: { shipmentSequence: 'asc' },
          take: 1,
          select: {
            order: { select: { id: true, orderNumber: true, status: true, sellerId: true } },
          },
        },
      },
    });

    const scanAt = await this.trackingEvents.reachedStatusAt(
      landed.map((s) => s.id),
      [ShipmentStatus.RTO_DELIVERED],
    );

    let unreceived = 0;
    for (const ship of landed) {
      const order = ship.orderShipments[0]?.order;
      if (order === undefined) continue;
      // Same rule as the RTO station, which hides these: an alert for a
      // parcel no screen lists can never be worked.
      if (order.orderNumber.startsWith(TEST_ORDER_NUMBER_PREFIX)) continue;
      const key = `rto-unreceived:${ship.id}`;

      if (ship.rtoReceivedAt !== null) {
        await this.issues.resolveByKey(key, 'The return was received at the warehouse.');
        continue;
      }

      // A parcel we never sent cannot come back to us.
      //
      // `awbGeneratedAt` is stamped by the two places that BOOK a
      // waybill — the AWB saga (CUR-2b) and manual placement (CUR-8,
      // which stamps it too, so this does not quietly exclude a manual
      // courier's parcel). A shipment sitting at RTO_DELIVERED without
      // it never had a waybill of ours: nothing was picked, packed or
      // handed over against it, so there is no stock of ours in it and
      // nothing for the RTO bench to receive. The same discriminator
      // that CLAUDE.md already draws for counting real bookings and
      // missing labels — saga-booked waybills, never every row with an
      // AWB.
      //
      // On production this is the tracking-seed fixtures
      // (`scripts/seed-tracking-test-orders.mjs` and the Shiprocket
      // import), which carry real waybills off the business's own
      // pre-Skydrop parcels and were written straight to their courier
      // status. Every one of the eight shipments that has ever reached
      // RTO_DELIVERED is one of them — no real parcel has yet come back
      // — and five were raising HIGH every hour, 924 occurrences
      // between them by 30 September 2026. Resolving one by hand does
      // not help: `raise` only bumps an OPEN row, so the next sweep an
      // hour later opens a fresh issue under the same key. The question
      // has to stop being asked AND the issue it already asked has to
      // be closed, which is why this resolves rather than only
      // skipping.
      if (ship.awbGeneratedAt === null) {
        await this.issues.resolveByKey(
          key,
          'This waybill was never booked through Skydrop, so no parcel of ours went out in it ' +
            'and there is nothing for the warehouse to receive back.',
        );
        continue;
      }

      // No scan means the status was set by hand; the row's own
      // timestamp is then the best thing available and is honest,
      // because nothing else has touched it either.
      const returnedAt = scanAt.get(ship.id) ?? ship.updatedAt;
      if (returnedAt >= cutoff) continue;

      unreceived += 1;
      await this.issues.raise({
        kind: SystemIssueKind.INTEGRATION,
        severity: SystemIssueSeverity.HIGH,
        title: `${order.orderNumber}: the courier returned this parcel and nobody has received it`,
        detail:
          `${ship.awbNumber ?? ship.shipmentNumber} was marked returned by the courier on ` +
          `${returnedAt.toISOString().slice(0, 16)}, and ${hours}h later it still has not ` +
          `been received at the warehouse — so the order is stuck at ` +
          `${order.status.toLowerCase().replaceAll('_', ' ')} and the client is being told their ` +
          'goods are still on their way back.\n\n' +
          'Nothing moves this on its own: a return becomes RTO_RECEIVED only when somebody ' +
          'receives it at the bench, deliberately, because that is what starts the restock or ' +
          'write-off. Receive it on the RTO station — or, if it never physically arrived, chase ' +
          'the courier, because their scan says it did.',
        source: 'OrderAttentionService',
        dedupeKey: key,
        metadata: {
          shipmentId: ship.id,
          awbNumber: ship.awbNumber,
          orderId: order.id,
          orderNumber: order.orderNumber,
          sellerId: order.sellerId,
          orderStatus: order.status,
          returnedAt: returnedAt.toISOString(),
        },
      });
    }
    return unreceived;
  }

  /**
   * A cancelled order whose waybill is still live with the courier.
   *
   * A waybill is booked, and charged, at confirmation (CUR-2b). When the
   * order is then cancelled or rejected, `voidForOrder` retires the
   * shipment HERE — status CANCELLED, `deletedAt` set — but nothing tells
   * the courier. They credit the booking charge back only once the
   * waybill is cancelled with them, and a live waybill can still be
   * collected and manifested. Every such waybill was money left on the
   * courier account with nothing anywhere to say so.
   *
   * ── IT NEVER CALLS THE COURIER ───────────────────────────────────────
   * CUR-10: a lifecycle transition is a forbidden trigger for a courier
   * write, and a sweep acting on one is the same thing one step removed.
   * This names the waybill and stops; an operator cancels it from the
   * order's courier panel, which stamps `courier_cancelled_at`.
   *
   * The age is read from `deletedAt`, which `voidForOrder` sets once at
   * the void and nothing else writes — never `updatedAt` (rule 4b).
   * A MANUAL courier waybill is excluded: there is no courier account
   * for us to cancel it on or to be credited from, so an issue about it
   * could never be cleared through the system.
   *
   * Clears itself when the waybill is cancelled with the courier, or the
   * shipment stops being voided.
   */
  private async checkLiveWaybills(now: Date): Promise<number> {
    const hours = await this.globalInt('ops.cancelled_waybill_alert_hours', 2);
    const cutoff = new Date(now.getTime() - hours * 3_600_000);

    const live = await this.prisma.client.shipment.findMany({
      where: {
        status: ShipmentStatus.CANCELLED,
        awbNumber: { not: null },
        isManualCourier: false,
        courierCancelledAt: null,
      },
      select: {
        id: true,
        shipmentNumber: true,
        awbNumber: true,
        courierCode: true,
        deletedAt: true,
        updatedAt: true,
        orderShipments: {
          take: 1,
          select: {
            order: { select: { id: true, orderNumber: true, status: true, sellerId: true } },
          },
        },
      },
    });
    const liveIds = new Set(live.map((s) => s.id));

    // Clear what dropped out of the candidate set. Reached through the
    // open issues rather than the shipments, because a cancelled waybill
    // is no longer in the query above.
    const openKeys = await this.issues.openDedupeKeys(LIVE_WAYBILL_KEY_PREFIX);
    const gone = openKeys
      .map((k) => k.slice(LIVE_WAYBILL_KEY_PREFIX.length))
      .filter((id) => !liveIds.has(id));
    if (gone.length > 0) {
      const rows = await this.prisma.client.shipment.findMany({
        where: { id: { in: gone } },
        select: { id: true, courierCancelledAt: true },
      });
      const cancelledAt = new Map(rows.map((r) => [r.id, r.courierCancelledAt]));
      for (const id of gone) {
        const at = cancelledAt.get(id) ?? null;
        await this.issues.resolveByKey(
          `${LIVE_WAYBILL_KEY_PREFIX}${id}`,
          at !== null
            ? `The waybill was cancelled with the courier on ${at.toISOString().slice(0, 16)}.`
            : 'The shipment is no longer voided.',
        );
      }
    }

    let raised = 0;
    for (const ship of live) {
      const voidedAt = ship.deletedAt ?? ship.updatedAt;
      if (voidedAt >= cutoff) continue;
      const order = ship.orderShipments[0]?.order ?? null;
      const label = order?.orderNumber ?? ship.shipmentNumber;
      const awb = ship.awbNumber ?? '';

      raised += 1;
      await this.issues.raise({
        kind: SystemIssueKind.LIVE_WAYBILL,
        severity: SystemIssueSeverity.HIGH,
        title: `${label}: cancelled, but ${ship.courierCode} waybill ${awb} is still live`,
        detail:
          `${order === null ? 'This order' : `The order (now ${order.status.toLowerCase().replaceAll('_', ' ')})`} ` +
          `was called off and its shipment ${ship.shipmentNumber} voided on ` +
          `${voidedAt.toISOString().slice(0, 16)}, but waybill ${awb} was never cancelled with ` +
          `${ship.courierCode}. The courier charged it when it was booked at confirmation and ` +
          'credits it back only once it is cancelled with them — until then it is money on the ' +
          'courier account, and a live waybill can still be collected.\n\n' +
          'Skydrop cancels it with the courier automatically every 10 minutes; still open means ' +
          'that cancel did not go through (courier refused, live writes off, or the courier says it ' +
          'already has the parcel). Open the order, expand the courier panel on the voided shipment ' +
          'and cancel the waybill by hand. This clears itself once the courier accepts.',
        source: 'OrderAttentionService',
        dedupeKey: `${LIVE_WAYBILL_KEY_PREFIX}${ship.id}`,
        metadata: {
          orderId: order?.id ?? null,
          orderNumber: order?.orderNumber ?? null,
          sellerId: order?.sellerId ?? null,
          orderStatus: order?.status ?? null,
          shipmentId: ship.id,
          shipmentNumber: ship.shipmentNumber,
          awbNumber: ship.awbNumber,
          courierCode: ship.courierCode,
          voidedAt: voidedAt.toISOString(),
        },
      });
    }
    return raised;
  }

  /**
   * A waybill in the building with no shipping label stored (CUR-6).
   *
   * The AWB job fetches the label once and, on failure, retries for about
   * twenty seconds before BullMQ gives up — filing one generic per-worker
   * issue and never asking for that label again. So a courier whose
   * download link lagged, or a Spaces blip, left a booked parcel with no
   * label for good, and nothing named the parcel.
   *
   * This ASKS AGAIN first (a label fetch is a read: it books nothing,
   * CUR-10 is not engaged), through the same label-only path the operator
   * backfill uses, which refuses to book a waybill. Only a label still
   * missing an hour after its waybill raises. Pre-dispatch only — that is
   * where a missing label stops work; a parcel already with the courier is
   * the backfill's business. Clears itself once the label is stored or
   * the parcel stops needing one.
   *
   * Never throws: a failed label check must not cost the NSA half its run.
   */
  /** Of these shipments, the ones that now have a current label or are no
   *  longer a live pre-dispatch waybill — safe to clear unexamined. */
  private async labelsNoLongerMissing(ids: readonly string[]): Promise<Set<string>> {
    const stillMissing = await this.prisma.client.shipment.findMany({
      where: {
        id: { in: [...ids] },
        awbNumber: { not: null },
        deletedAt: null,
        supersededAt: null,
        status: ShipmentStatus.CREATED,
        awbLabels: { none: { isCurrent: true } },
      },
      select: { id: true },
    });
    const missing = new Set(stillMissing.map((s) => s.id));
    return new Set(ids.filter((id) => !missing.has(id)));
  }

  private async checkLabellessAwbs(now: Date): Promise<number> {
    try {
      const { results, sawEverything } = await this.labels.retryMissing({
        scope: 'PRE_DISPATCH',
        limit: LABEL_SWEEP_LIMIT,
        olderThan: new Date(now.getTime() - LABEL_RETRY_AFTER_MS),
      });
      const pending = results.filter((r) => r.outcome.status === 'PENDING');
      const pendingIds = new Set(pending.map((r) => r.missing.shipmentId));
      const examined = new Set(results.map((r) => r.missing.shipmentId));

      // Clear only what this run LOOKED AT (and did not leave pending), or
      // — when it could not have seen everything — what verifiably no
      // longer needs a label. `sawEverything` is judged on the RAW row
      // count of a query that already excludes what the leg would skip,
      // so a full page of permanently-skipped rows can no longer pass for
      // "saw everything" and clear issues it never examined.
      const open = await this.issues.openDedupeKeys(LABEL_MISSING_KEY_PREFIX);
      const unexamined = open
        .map((key) => key.slice(LABEL_MISSING_KEY_PREFIX.length))
        .filter((id) => !examined.has(id) && !pendingIds.has(id));
      const settled =
        sawEverything || unexamined.length === 0
          ? new Set(unexamined)
          : await this.labelsNoLongerMissing(unexamined);
      for (const key of open) {
        const id = key.slice(LABEL_MISSING_KEY_PREFIX.length);
        if (pendingIds.has(id)) continue;
        if (!examined.has(id) && !settled.has(id)) continue;
        await this.issues.resolveByKey(
          key,
          'The label is stored now, or the parcel no longer needs one here.',
        );
      }

      let raised = 0;
      for (const { missing: m, outcome } of pending) {
        const since = m.awbGeneratedAt ?? m.createdAt;
        if (now.getTime() - since.getTime() < LABEL_ALERT_AFTER_MS) continue;
        const error = outcome.status === 'PENDING' ? outcome.errorMessage : null;
        const label = m.orderNumber ?? m.shipmentNumber;
        raised += 1;
        await this.issues.raise({
          kind: SystemIssueKind.INTEGRATION,
          severity: SystemIssueSeverity.HIGH,
          title: `${label}: ${m.courierCode} waybill ${m.awbNumber} has no shipping label stored`,
          detail:
            `Shipment ${m.shipmentNumber} was booked with ${m.courierCode} on ` +
            `${since.toISOString().slice(0, 16)} and no label was ever stored for it, so the ` +
            'pack bench has nothing to print or scan. The label was asked for again just now and ' +
            `failed: ${error ?? 'no reason given'}.\n\n` +
            'This retries every hour and clears itself once a label is stored. To try at once, ' +
            'POST /admin/courier/awb-labels/backfill with {"dryRun":false}. Nothing here books a ' +
            'waybill.',
          source: 'OrderAttentionService',
          dedupeKey: `${LABEL_MISSING_KEY_PREFIX}${m.shipmentId}`,
          metadata: {
            orderId: m.orderId,
            orderNumber: m.orderNumber,
            shipmentId: m.shipmentId,
            shipmentNumber: m.shipmentNumber,
            awbNumber: m.awbNumber,
            courierCode: m.courierCode,
            awbSince: since.toISOString(),
            lastError: error,
          },
        });
      }
      return raised;
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Label watchdog failed this run; the rest of the sweep continues',
      );
      return 0;
    }
  }

  /**
   * Webhooks that authenticated and never processed (see
   * `STUCK_WEBHOOK_KEY`).
   *
   * ONE issue for the estate, not one per row: a processor that has
   * stopped handling a shape produces many at once, and a list that
   * grows a row per webhook is a list people stop reading — the same
   * argument `SystemIssue.dedupeKey` is built on. The oldest few are
   * named in the detail so somebody has somewhere to start.
   */
  private async checkUnprocessedWebhooks(now: Date): Promise<number> {
    try {
      const stuck = await this.prisma.client.courierWebhook.findMany({
        where: {
          status: 'RECEIVED',
          receivedAt: { lt: new Date(now.getTime() - STUCK_WEBHOOK_AFTER_MS) },
        },
        select: {
          id: true,
          courierCode: true,
          awbNumber: true,
          receivedAt: true,
          retryCount: true,
          errorMessage: true,
        },
        orderBy: { receivedAt: 'asc' },
        take: 20,
      });
      if (stuck.length === 0) {
        await this.issues.resolveByKey(
          STUCK_WEBHOOK_KEY,
          'Every webhook that arrived has been processed.',
        );
        return 0;
      }

      const byCourier = new Map<string, number>();
      for (const w of stuck) byCourier.set(w.courierCode, (byCourier.get(w.courierCode) ?? 0) + 1);
      const oldest = stuck[0];
      const lines = stuck
        .slice(0, 5)
        .map(
          (w) =>
            `  ${w.receivedAt.toISOString().slice(0, 16)} ${w.courierCode} ` +
            `${w.awbNumber ?? '(no waybill in the row)'} — ${w.errorMessage ?? 'no error recorded'}`,
        )
        .join('\n');

      await this.issues.raise({
        kind: SystemIssueKind.INTEGRATION,
        severity: SystemIssueSeverity.HIGH,
        title:
          `${stuck.length === 20 ? '20+' : stuck.length} courier webhook(s) were accepted and ` +
          'never processed',
        detail:
          'These arrived, passed their HMAC and were stored, and their processing job never ' +
          'finished. Each one is a courier scan that was DROPPED: the order did not move, the ' +
          'public timeline does not have it, and nothing else in the system looks at an ' +
          'unprocessed webhook.\n\n' +
          `Oldest: ${oldest?.receivedAt.toISOString().slice(0, 16) ?? 'unknown'}. By courier: ` +
          `${[...byCourier].map(([c, n]) => `${c} ${n}`).join(', ')}.\n\n${lines}\n\n` +
          'Read `error_message` on those rows for why the job failed. A payload the processor ' +
          'cannot handle is a parser bug, not something to retry — this names it once and does ' +
          'not re-queue anything. It clears itself when the rows are processed.',
        source: 'OrderAttentionService',
        dedupeKey: STUCK_WEBHOOK_KEY,
        metadata: {
          count: stuck.length,
          truncated: stuck.length === 20,
          byCourier: Object.fromEntries(byCourier),
          oldestReceivedAt: oldest?.receivedAt.toISOString() ?? null,
          webhookIds: stuck.map((w) => w.id),
        },
      });
      return stuck.length;
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Unprocessed-webhook watchdog failed this run; the rest of the sweep continues',
      );
      return 0;
    }
  }

  private async clearMoved(): Promise<number> {
    const res = await this.prisma.client.order.updateMany({
      where: {
        nsaRaisedAt: { not: null },
        nsaClearedAt: null,
        status: { not: OrderStatus.OUT_FOR_DELIVERY },
      },
      data: { nsaClearedAt: new Date() },
    });

    // Self-healing for a LAGGING order row: still OUT_FOR_DELIVERY while
    // its latest shipment is delivered / returning / lost / cancelled /
    // failed-attempt (TRK-4 skips a scan whose edge the order has not
    // reached). The latest shipment cannot be expressed in an updateMany,
    // so the ids are chosen here and the write re-asserts the flag and the
    // status, so a parcel that went back out in between is not cleared.
    const flagged = await this.prisma.client.order.findMany({
      where: {
        nsaRaisedAt: { not: null },
        nsaClearedAt: null,
        status: OrderStatus.OUT_FOR_DELIVERY,
      },
      select: {
        id: true,
        orderShipments: {
          select: { shipment: { select: { status: true } } },
          orderBy: { shipmentSequence: 'desc' },
          take: 1,
        },
      },
    });
    const stale = flagged
      .filter((o) => {
        const st = o.orderShipments?.[0]?.shipment.status;
        return st !== undefined && NSA_NOT_OVERDUE_STATUSES.has(st);
      })
      .map((o) => o.id);
    if (stale.length === 0) return res.count;
    const healed = await this.prisma.client.order.updateMany({
      where: {
        id: { in: stale },
        nsaRaisedAt: { not: null },
        nsaClearedAt: null,
        status: OrderStatus.OUT_FOR_DELIVERY,
      },
      data: { nsaClearedAt: new Date() },
    });
    return res.count + healed.count;
  }

  /** How many nights, said the way a person would say it. */
  private static dayPhrase(day: number): string {
    if (day <= 1) return 'since yesterday';
    return `for ${day} days now`;
  }

  private async notifySeller(orderId: string, day: number, since: Date): Promise<void> {
    // The run is part of the key: a parcel stuck a second time is news,
    // and its first night must not be dropped as last week's.
    const run = since.toISOString().slice(0, 10);
    const order = await this.prisma.client.order.findUnique({
      where: { id: orderId },
      select: {
        orderNumber: true,
        sellerId: true,
        recipientName: true,
        recipientCity: true,
        seller: { select: { companyName: true, email: true } },
        orderShipments: {
          select: { shipment: { select: { awbNumber: true, courierCode: true } } },
          orderBy: { shipmentSequence: 'desc' },
          take: 1,
        },
      },
    });
    if (order === null) return;
    const ship = order.orderShipments[0]?.shipment ?? null;

    // The inbox leg — the channel this alert arrives on now. Its key
    // carries the day for exactly the reason the email's does.
    try {
      await this.dispatch.dispatch({
        topic: ORDER_NEEDS_ATTENTION_TOPIC,
        category: NotificationCategory.OPERATIONAL,
        title: `${order.orderNumber} needs attention`,
        body:
          `${OrderAttentionService.dayPhrase(day)} — ${order.orderNumber} to ` +
          `${order.recipientName} has not moved and needs somebody to look at it.`,
        channels: [NotificationChannel.IN_APP],
        audience: [
          { kind: 'SELLER_PERMISSION', sellerId: order.sellerId, permission: 'orders.view' },
        ],
        triggerEvent: `order.nsa_raised.day_${day}`,
        orderId,
        eventId: `nsa:${orderId}:${run}:${day}:inapp`,
      });
    } catch (err) {
      this.logger.warn(
        { orderId, day, err: err instanceof Error ? err.message : err },
        'Could not put the needs-attention alert in anybody’s inbox',
      );
    }

    await this.ledger.enqueue({
      // The day is part of the key on purpose: two sweeps on one
      // evening are the same message and dedup, while the second
      // night's escalation is a different one and must get through.
      eventId: `nsa:${orderId}:${run}:${day}`,
      recipientType: NotificationRecipientType.SELLER,
      recipientId: order.sellerId,
      channel: NotificationChannel.EMAIL,
      templateCode: 'seller.order_needs_attention.email',
      locale: 'en',
      toEmail: order.seller?.email ?? null,
      orderId,
      triggerEvent: `order.nsa_raised.day_${day}`,
      variables: {
        company_name: order.seller?.companyName ?? '',
        order_number: order.orderNumber,
        recipient_name: order.recipientName,
        recipient_city: order.recipientCity,
        awb_number: ship?.awbNumber ?? '—',
        courier_name: ship?.courierCode ?? '—',
        nsa_day_phrase: OrderAttentionService.dayPhrase(day),
        app_url: this.env.sellerAppUrl,
      },
    });
  }

  private async globalInt(key: string, fallback: number): Promise<number> {
    const row = await this.prisma.client.systemSetting.findUnique({
      where: { key },
      select: { valueInt: true },
    });
    return row?.valueInt ?? fallback;
  }

  private async globalBool(key: string, fallback: boolean): Promise<boolean> {
    const row = await this.prisma.client.systemSetting.findUnique({
      where: { key },
      select: { valueBoolean: true },
    });
    return row?.valueBoolean ?? fallback;
  }

  /**
   * Since when each order's parcel has been OUT FOR DELIVERY without the
   * courier reporting anything (`outForDeliverySince`).
   *
   * ── WHY NOT `order_events.created_at` ────────────────────────────
   * That is when WE RECORDED the scan, which is not when the courier
   * made it. The two agree on a healthy evening and part company in
   * exactly the cases this sweep exists for: a webhook queue stuck for
   * a day and then drained writes today's order event for a scan from
   * yesterday, and a scan backfilled by hand
   * (`ManualTrackingService.recordScan`, TRK-9) writes one dated now
   * for a scan that may be a week old. Either way the clock restarts
   * from zero, so the parcels whose scans were themselves late — the
   * ones most likely to be genuinely stuck — are the ones never
   * flagged. Silent, and the same shape as the returns worklist's
   * `shipments.updatedAt` bug (rule 4b).
   *
   * `tracking_events.eventAt` is the courier's own scan time and is the
   * authority TRK-3 names, read through `outForDeliverySince` for the whole
   * set at once rather than per row — `list()` did one query per order
   * against the tracking HYPERTABLE, which is how a worklist that opens
   * instantly with three parcels times out with three hundred.
   *
   * The order event SURVIVES as the fallback for a parcel with no such
   * scan at all — a status somebody set by hand — because then nothing
   * better exists and the recording time is honest about itself. An
   * order with neither is ABSENT from the map rather than dated now.
   *
   * Across an order's shipments the LATEST start is taken: a replacement
   * parcel has been out only since it went out itself. Within ONE shipment
   * it is the first silent scan, not the newest.
   */
  private async outForDeliveryAtMany(
    orderIds: readonly string[],
  ): Promise<ReadonlyMap<string, Date>> {
    const out = new Map<string, Date>();
    if (orderIds.length === 0) return out;

    const links = await this.prisma.client.orderShipment.findMany({
      where: { orderId: { in: [...orderIds] } },
      select: { orderId: true, shipmentId: true },
    });
    const scanAt = await this.trackingEvents.outForDeliverySince(links.map((l) => l.shipmentId));
    for (const link of links) {
      const at = scanAt.get(link.shipmentId);
      if (at === undefined) continue;
      const seen = out.get(link.orderId);
      if (seen === undefined || at.getTime() > seen.getTime()) out.set(link.orderId, at);
    }

    const unscanned = orderIds.filter((id) => !out.has(id));
    if (unscanned.length > 0) {
      const events = await this.prisma.client.orderEvent.groupBy({
        by: ['orderId'],
        where: { orderId: { in: unscanned }, toStatus: OrderStatus.OUT_FOR_DELIVERY },
        _max: { createdAt: true },
      });
      for (const ev of events) {
        if (ev._max.createdAt !== null) out.set(ev.orderId, ev._max.createdAt);
      }
    }
    return out;
  }

  /** Since when this order has been out for delivery without a word. */
  private async outForDeliveryAt(orderId: string): Promise<Date | null> {
    return (await this.outForDeliveryAtMany([orderId])).get(orderId) ?? null;
  }

  /** The open worklist. `sellerId` scopes it to one seller's own. */
  async list(sellerId?: string): Promise<readonly NsaOrderView[]> {
    const rows = await this.prisma.client.order.findMany({
      where: {
        ...(sellerId === undefined ? {} : { sellerId }),
        deletedAt: null,
        // Live-only, both halves. See the class comment.
        status: OrderStatus.OUT_FOR_DELIVERY,
        nsaRaisedAt: { not: null },
        nsaClearedAt: null,
      },
      orderBy: [{ nsaDayCount: 'desc' }, { nsaRaisedAt: 'asc' }],
      select: {
        id: true,
        orderNumber: true,
        sellerId: true,
        status: true,
        recipientName: true,
        recipientCity: true,
        recipientPhoneE164: true,
        codAmountInr: true,
        nsaDayCount: true,
        nsaRaisedAt: true,
        nsaAcknowledgedAt: true,
        nsaNote: true,
        seller: { select: { companyName: true } },
        orderShipments: {
          select: {
            shipment: { select: { awbNumber: true, courierCode: true, status: true } },
          },
          orderBy: { shipmentSequence: 'desc' },
          take: 1,
        },
      },
    });

    // ONE lookup for the whole page (see outForDeliveryAtMany): this
    // loop used to ask per row, against the tracking hypertable.
    const outAt = await this.outForDeliveryAtMany(rows.map((r) => r.id));
    const out: NsaOrderView[] = [];
    for (const r of rows) {
      const ship = r.orderShipments[0]?.shipment ?? null;
      // The order status can LAG the parcel (a scan whose edge the order
      // had not reached yet is skipped, TRK-4). A parcel that is already
      // delivered, coming back, lost or cancelled is not overdue, whatever
      // the order row still says.
      if (ship?.status !== undefined && NSA_NOT_OVERDUE_STATUSES.has(ship.status)) continue;
      out.push({
        orderId: r.id,
        orderNumber: r.orderNumber,
        sellerId: r.sellerId,
        sellerName: r.seller?.companyName ?? null,
        status: r.status,
        recipientName: r.recipientName,
        recipientCity: r.recipientCity,
        recipientPhoneE164: r.recipientPhoneE164,
        codAmountInr: r.codAmountInr === null ? null : r.codAmountInr.toFixed(2),
        awbNumber: ship?.awbNumber ?? null,
        courierCode: ship?.courierCode ?? null,
        dayCount: r.nsaDayCount,
        // Non-null by the query's own filter.
        raisedAt: r.nsaRaisedAt ?? new Date(0),
        outForDeliveryAt: outAt.get(r.id) ?? null,
        acknowledgedAt: r.nsaAcknowledgedAt,
        note: r.nsaNote,
      });
    }
    return out;
  }

  /**
   * Somebody is on it.
   *
   * Recorded so two people do not ring the same courier about the same
   * parcel, which is the failure a shared worklist invites. It does NOT
   * clear the flag: the parcel is still stuck, and the only thing that
   * un-sticks it is the parcel moving.
   */
  async acknowledge(
    orderId: string,
    staffId: string,
    note: string | null,
  ): Promise<{ orderId: string; acknowledgedAt: Date }> {
    const now = new Date();
    const claimed = await this.prisma.client.order.updateMany({
      where: { id: orderId, nsaRaisedAt: { not: null }, nsaClearedAt: null },
      data: {
        nsaAcknowledgedAt: now,
        nsaAcknowledgedByStaffId: staffId,
        ...(note === null ? {} : { nsaNote: note }),
      },
    });
    if (claimed.count === 0) {
      throw new NotFoundException({
        code: 'NSA_NOT_RAISED',
        message: 'This order has no open NSA flag — it may have moved on already',
      });
    }
    await this.audit.log({
      actorType: 'STAFF',
      actorId: staffId,
      action: 'order.nsa_acknowledged',
      entityType: 'order',
      entityId: orderId,
      severity: 'LOW',
      metadata: { note },
    });
    return { orderId, acknowledgedAt: now };
  }
}

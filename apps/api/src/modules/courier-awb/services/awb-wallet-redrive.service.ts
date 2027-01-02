import { Injectable, Logger } from '@nestjs/common';
import { OrderStatus, ShipmentStatus, SystemIssueKind } from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { CourierOpsDispatchService } from '../../courier-ops/services/courier-ops-dispatch.service';
import { SystemIssueService } from '../../system-issues/services/system-issue.service';
import { AwbGenerationQueue } from '../queue/awb-generation.queue';
import { AwbGenerationJobService } from './awb-generation-job.service';
import { isWalletEmpty, walletFallbackMinutes } from './wallet-fallback';

/** A rough booking cost per parcel, for the top-up the alert asks for. */
export const WALLET_TOPUP_PER_PARCEL_INR = 100;
const WALLET_ALERT_KEY_PREFIX = 'courier-wallet-short:';

/**
 * A topped-up courier wallet books the parcels that waited on it
 * (owner, 2026-12-17).
 *
 * A prepaid courier with an empty wallet refuses every booking. That
 * refusal is TRANSIENT (couriers.md, SHIPROCKET WALLET): the order stays
 * CONFIRMED with a shipment and no waybill, and nothing asks again until
 * the stalled-order sweep's hours have passed. So after a top-up the
 * warehouse still had no labels until the next day.
 *
 * Every minute this looks for live shipments with no waybill on a
 * courier that HAS a wallet (`readWalletBalance` answers only for those;
 * every other courier is left to the stall sweep), reads that account's
 * balance once, and when it can pay for a booking asks for each waybill
 * again through the same job the confirmation used. No waiting parcel:
 * one indexed query and no courier call. A wallet still too low: one
 * balance read and nothing booked.
 *
 * Bounded on purpose. Only parcels at least a minute old whose
 * confirmation-time job is finished (`isOrderBusy`) and at most a week old (older
 * is the stall sweep's and a person's), at most MAX_PER_ACCOUNT a run, and
 * a run stops booking on an account after REDRIVE_MAX_FAILURES failures
 * (at once when the wallet ran dry), so a courier that is down costs three
 * calls, not forty — while ONE parcel that keeps failing no longer blocks
 * every label behind it (2026-12-31). A refusal is handled inside the job exactly as at
 * confirmation (fail over, or a person places it); this never retries a
 * parcel the job has retired.
 */
export const REDRIVE_MIN_AGE_MS = 60_000;
/** Asked every minute while this young; after it, every fifth minute. */
export const REDRIVE_EVERY_MINUTE_MS = 30 * 60_000;
/** Failures on one account before a run gives up on it. */
export const REDRIVE_MAX_FAILURES = 3;
/** Still no label after this long: a person is told, with the reason. */
export const LATE_LABEL_ALERT_MS = 5 * 60_000;
const LATE_LABEL_KEY_PREFIX = 'awb-late:';
export const REDRIVE_MAX_AGE_MS = 7 * 24 * 3_600_000;
/** Enough for a booking at the highest rate seen; below it nothing is tried. */
export const REDRIVE_MIN_BALANCE_INR = 150;
export const REDRIVE_MAX_PER_ACCOUNT = 40;

const AWB_EXPECTED_STATUSES: readonly OrderStatus[] = [
  OrderStatus.CONFIRMED,
  OrderStatus.PENDING_PICK,
  OrderStatus.PICKED,
  OrderStatus.PACKED,
  OrderStatus.PENDING_DISPATCH,
];

export interface WalletRedriveResult {
  readonly waiting: number;
  readonly accountsTooLow: number;
  readonly tried: number;
  readonly booked: number;
}

@Injectable()
export class AwbWalletRedriveService {
  private readonly logger = new Logger(AwbWalletRedriveService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly opsDispatch: CourierOpsDispatchService,
    private readonly awbJob: AwbGenerationJobService,
    private readonly issues: SystemIssueService,
    private readonly awbQueue: AwbGenerationQueue,
  ) {}

  async sweep(now: Date = new Date()): Promise<WalletRedriveResult> {
    const links = await this.prisma.client.orderShipment.findMany({
      where: {
        order: { status: { in: [...AWB_EXPECTED_STATUSES] }, deletedAt: null },
        shipment: {
          status: ShipmentStatus.CREATED,
          awbNumber: null,
          supersededAt: null,
          deletedAt: null,
          courierCode: { in: [...this.opsDispatch.pickupCourierCodes()] },
          courierAccountId: { not: null },
          createdAt: {
            lt: new Date(now.getTime() - REDRIVE_MIN_AGE_MS),
            gte: new Date(now.getTime() - REDRIVE_MAX_AGE_MS),
          },
        },
      },
      select: {
        orderId: true,
        shipment: {
          select: { courierCode: true, courierAccountId: true, createdAt: true },
        },
        order: { select: { orderNumber: true } },
      },
      orderBy: { shipment: { createdAt: 'asc' } },
      take: 500,
    });
    if (links.length === 0) {
      await this.clearWalletAlerts(new Set());
      await this.clearLateLabels(new Set());
      return { waiting: 0, accountsTooLow: 0, tried: 0, booked: 0 };
    }
    const fallbackMinutes = await walletFallbackMinutes(this.prisma);

    // One balance read per account, oldest parcels first within it.
    const byAccount = new Map<
      string,
      {
        courierCode: string;
        accountId: string;
        orders: string[];
        overdue: string[];
        old: Set<string>;
      }
    >();
    const fifthMinute = now.getUTCMinutes() % 5 === 0;
    for (const l of links) {
      const code = l.shipment?.courierCode;
      const account = l.shipment?.courierAccountId;
      if (code === undefined || code === null || account === undefined || account === null)
        continue;
      const key = `${code}:${account}`;
      const group = byAccount.get(key) ?? {
        courierCode: code,
        accountId: account,
        orders: [],
        overdue: [],
        old: new Set<string>(),
      };
      if (!group.orders.includes(l.orderId)) group.orders.push(l.orderId);
      const waited = now.getTime() - (l.shipment?.createdAt ?? now).getTime();
      if (waited >= REDRIVE_EVERY_MINUTE_MS) group.old.add(l.orderId);
      if (
        fallbackMinutes !== null &&
        waited >= fallbackMinutes * 60_000 &&
        !group.overdue.includes(l.orderId)
      ) {
        group.overdue.push(l.orderId);
      }
      byAccount.set(key, group);
    }

    let accountsTooLow = 0;
    let tried = 0;
    let booked = 0;
    const short = new Set<string>();
    const failed = new Map<string, string>();
    for (const g of byAccount.values()) {
      const balance = await this.opsDispatch
        .readWalletBalance(g.courierCode, g.accountId)
        .catch(() => null);
      // No wallet (a courier billed by invoice) or an unreadable one:
      // not this sweep's parcel.
      if (balance === null) continue;
      if (balance < REDRIVE_MIN_BALANCE_INR) {
        accountsTooLow++;
        short.add(`${WALLET_ALERT_KEY_PREFIX}${g.courierCode}:${g.accountId}`);
        await this.raiseWalletAlert(g, balance, fallbackMinutes);
        // Waited past the window: book them on the alternate courier now
        // (the job fails a wallet refusal over once it is old enough —
        // AwbGenerationService). Younger ones keep waiting for a top-up.
        for (const orderId of g.overdue.slice(0, REDRIVE_MAX_PER_ACCOUNT)) {
          if (await this.awbQueue.isOrderBusy(orderId)) continue;
          tried++;
          const r = await this.awbJob.processOrder(orderId).catch(() => null);
          if (r !== null && (r.result === 'GENERATED' || r.result === 'ALREADY_HAS_AWB')) booked++;
          if (r === null || r.result === 'ERROR') break;
        }
        continue;
      }
      let failures = 0;
      // A parcel refused for half an hour is not a blip: it steps back to
      // every fifth minute, so it cannot use up the tries of a new one.
      const due = g.orders.filter((id) => fifthMinute || !g.old.has(id));
      for (const orderId of due.slice(0, REDRIVE_MAX_PER_ACCOUNT)) {
        if (await this.awbQueue.isOrderBusy(orderId)) continue;
        tried++;
        const r = await this.awbJob.processOrder(orderId).catch((err: unknown) => {
          this.logger.warn(
            { orderId, err: err instanceof Error ? err.message : String(err) },
            'wallet re-drive: AWB job threw',
          );
          failed.set(orderId, err instanceof Error ? err.message : String(err));
          return null;
        });
        if (r !== null && (r.result === 'GENERATED' || r.result === 'ALREADY_HAS_AWB')) {
          booked++;
          continue;
        }
        // Refused-and-routed (SUPERSEDED) or paused for a person's
        // choice is the job doing its work; carry on with the next.
        if (r !== null && r.result !== 'ERROR') continue;
        // A failure. A dry wallet refuses everything after it; anything
        // else may be this one parcel, so the ones behind it still get
        // their turn until it looks like the courier itself.
        if (r !== null) failed.set(orderId, r.error ?? 'the courier gave no reason');
        failures++;
        if (isWalletEmpty(r?.error) || failures >= REDRIVE_MAX_FAILURES) break;
      }
    }
    await this.clearWalletAlerts(short);
    await this.raiseLateLabels(links, failed, now);
    const result = { waiting: links.length, accountsTooLow, tried, booked };
    if (tried > 0) this.logger.log(result, 'wallet re-drive');
    return result;
  }

  /**
   * The wallet is too low to book what is waiting: say so on the Needs a
   * person board, with the amount, and when the parcels move on. One
   * issue per account, bumped every run while it stays short.
   */
  private async raiseWalletAlert(
    g: { courierCode: string; accountId: string; orders: string[]; overdue: string[] },
    balance: number,
    fallbackMinutes: number | null,
  ): Promise<void> {
    const need = Math.max(
      0,
      Math.ceil((g.orders.length * WALLET_TOPUP_PER_PARCEL_INR - balance) / 100) * 100,
    );
    const name = g.courierCode.charAt(0).toUpperCase() + g.courierCode.slice(1);
    try {
      await this.issues.raise({
        kind: SystemIssueKind.MONEY,
        severity: 'HIGH',
        source: 'AwbWalletRedriveService',
        dedupeKey: `${WALLET_ALERT_KEY_PREFIX}${g.courierCode}:${g.accountId}`,
        title: `${name} wallet is too low: ${g.orders.length} parcel(s) cannot get a label`,
        detail:
          `The ${name} wallet has ₹${balance.toFixed(2)}, and ${g.orders.length} parcel(s) are ` +
          `waiting for a waybill and label. Top up about ₹${need} to book them all with ${name}. ` +
          (fallbackMinutes === null
            ? 'Moving them to another courier is turned off, so they wait for the top-up.'
            : `Any parcel still waiting after ${fallbackMinutes} minutes is booked with the ` +
              `alternate courier instead (Delhivery), so the warehouse is not held up. If the client ` +
              `chose ${name} for the order, it goes to manual placement instead.`),
        metadata: {
          courierCode: g.courierCode,
          courierAccountId: g.accountId,
          balanceInr: balance,
          waiting: g.orders.length,
          suggestedTopUpInr: need,
        },
      });
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'wallet re-drive: could not raise the low-wallet alert',
      );
    }
  }

  /**
   * A parcel the courier keeps refusing "for now": say so on the Needs a
   * person board after five minutes, in the courier's own words. Before
   * this the first anybody heard was six hours later, when the day's
   * picking sheet had long been printed without it.
   */
  private async raiseLateLabels(
    links: ReadonlyArray<{
      orderId: string;
      order?: { orderNumber: string } | null;
      shipment: { courierCode: string | null; createdAt: Date } | null;
    }>,
    failed: ReadonlyMap<string, string>,
    now: Date,
  ): Promise<void> {
    const live = new Set<string>();
    for (const l of links) {
      const why = failed.get(l.orderId);
      // An empty wallet has its own alert, with the amount to top up.
      if (why === undefined || isWalletEmpty(why) || l.shipment === null) continue;
      const waitedMs = now.getTime() - l.shipment.createdAt.getTime();
      const key = `${LATE_LABEL_KEY_PREFIX}${l.orderId}`;
      if (waitedMs < LATE_LABEL_ALERT_MS || live.has(key)) continue;
      live.add(key);
      try {
        await this.issues.raise({
          kind: SystemIssueKind.INTEGRATION,
          severity: 'HIGH',
          source: 'AwbWalletRedriveService',
          dedupeKey: key,
          title: `${l.order?.orderNumber ?? 'An order'}: no label after ${Math.floor(waitedMs / 60_000)} minutes`,
          detail:
            `${l.shipment.courierCode ?? 'The courier'} would not give a waybill: "${why}". ` +
            `It is asked again every minute, then every five. Until it has a label it is on no picking sheet; ` +
            `if they keep refusing for half an hour, the other courier is tried and then it goes to Manual placement by itself.`,
          metadata: { orderId: l.orderId, courierCode: l.shipment.courierCode, reason: why },
        });
      } catch (err) {
        this.logger.warn(
          { err: err instanceof Error ? err.message : String(err) },
          'could not raise the late-label alert',
        );
      }
    }
    // Still waiting but not asked THIS run (stepped back, or the run stopped
    // early) is still late: only a parcel that left the list is closed.
    await this.clearLateLabels(new Set(links.map((l) => `${LATE_LABEL_KEY_PREFIX}${l.orderId}`)));
  }

  /** Close a late-label alert once the parcel is booked or gone. */
  private async clearLateLabels(stillLate: ReadonlySet<string>): Promise<void> {
    try {
      for (const key of await this.issues.openDedupeKeys(LATE_LABEL_KEY_PREFIX)) {
        if (stillLate.has(key)) continue;
        await this.issues.resolveByKey(key, 'The label is made, or the order no longer needs one.');
      }
    } catch {
      // A stale open alert is cleared by the next run.
    }
  }

  /** Close every low-wallet alert whose account is no longer short. */
  private async clearWalletAlerts(stillShort: ReadonlySet<string>): Promise<void> {
    try {
      const open = await this.issues.openDedupeKeys(WALLET_ALERT_KEY_PREFIX);
      for (const key of open) {
        if (stillShort.has(key)) continue;
        await this.issues.resolveByKey(
          key,
          'The wallet can pay again, or nothing is waiting on it any more.',
        );
      }
    } catch {
      // A stale open alert is cleared by the next run.
    }
  }
}

import {
  CourierOpsDispatchService,
  type ParcelPickupOutcome,
} from './courier-ops-dispatch.service';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ActorType,
  OrderStatus,
  PickupRequestStatus,
  Prisma,
  SystemIssueKind,
  SystemIssueSeverity,
  WarehouseStatus,
  ShipmentStatus,
} from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../../auth-common/services/audit-log.service';
import { SystemIssueService } from '../../system-issues/services/system-issue.service';
import type { ClientInfoPayload } from '../../../common/decorators/client-info.decorator';
import { courierActor } from '../../courier-shared/services/courier-credential.service';

/**
 * Where "which courier by default" lives — ONE key, CUR-19's.
 *
 * There was a `const COURIER_CODE = 'delhivery'` here that served as
 * BOTH the default for a caller who named no courier AND the value every
 * per-courier decision in this file was then made against. Splitting the
 * two was the fix; hard-coding the remaining half would have left a
 * second answer to a question `ops.default_courier_code` already
 * answers, and the two drift the day somebody changes that setting and
 * this screen carries on asking Delhivery for vans.
 *
 * Read GLOBALLY (no seller): a van comes to a BUILDING, and the parcels
 * in it belong to many sellers, so a seller's own override is the wrong
 * grain here — which is also why this reads the row rather than going
 * through `SettingsResolverService`.
 */
const DEFAULT_COURIER_SETTING = 'ops.default_courier_code';

/** "Out for pickup" longer than this since the AWB means the van is not coming. */
const STALE_PICKUP_DAYS = 2;

const DAY_MS = 24 * 60 * 60 * 1000;

/** How far back a parcel still counts as waiting for its pickup. Shiprocket
 *  auto-cancels after 10 days; 30 keeps a cancelled one visible until a
 *  person has rebooked it. */
const WAITING_WINDOW_DAYS = 30;

/**
 * Where a courier's registered pickup location name is kept.
 *
 * PER COURIER, like every other `courier.<code>_*` switch, and for the
 * same reason (CLAUDE.md's per-courier switches note): a name registered
 * with Delhivery means nothing to Shiprocket, who keep their own list
 * and cannot see each other's.
 *
 * This was a CONSTANT — `courier.delhivery_pickup_location` — used for
 * every courier. So a Shiprocket pickup either sent DELHIVERY'S
 * warehouse name to Shiprocket, or (with no account-level name) was
 * refused by a message naming a Delhivery setting that has nothing to
 * do with it. CLAUDE.md already claimed the per-courier form; this
 * makes the claim true.
 */
function pickupLocationSettingKey(courierCode: string): string {
  return `courier.${courierCode}_pickup_location`;
}

/**
 * What a packed box's pickup check came to. Every value that is not
 * REQUESTED or ALREADY_REQUESTED_TODAY means NO van was asked for, and
 * each of those is recorded somewhere a person will see it — see
 * `raiseIfDue`.
 */
export type AutoPickupReason =
  /** Manual courier — nobody to ask. Skipped before this is reached. */
  | 'NO_ADAPTER'
  /** `courier.<code>_auto_pickup_enabled` is off — an operator's choice. */
  | 'AUTO_PICKUP_DISABLED'
  /** A van is already booked for this (courier, warehouse, day). */
  | 'ALREADY_REQUESTED_TODAY'
  /** The day's request FAILED earlier; left for a human, never retried. */
  | 'DAY_FAILED'
  /** The courier did not accept the request (row kept, marked FAILED). */
  | 'COURIER_FAILED'
  /** We could not even ask — configuration, warehouse, or a fault. */
  | 'NOT_RAISED'
  | 'REQUESTED';

export interface AutoPickupOutcome {
  readonly fired: boolean;
  readonly reason: AutoPickupReason;
  readonly requestId: string | null;
  /** The code behind a NOT_RAISED / COURIER_FAILED, for the log line. */
  readonly detail?: string;
}

/** One parcel a per-parcel courier has not collected, for the Pickups screen. */
export interface WaitingParcelView {
  readonly shipmentId: string;
  readonly orderId: string | null;
  readonly orderNumber: string | null;
  readonly sellerOrderRef: string | null;
  readonly recipientName: string;
  readonly awbNumber: string | null;
  readonly codAmountInr: string | null;
  /** OUR status: AWB_GENERATED, or HANDED_TO_COURIER after our dock scan. */
  readonly ourStatus: string;
  readonly awbGeneratedAt: string | null;
  readonly warehouseName: string;
  /** The courier's own status, read live; null when it could not be read. */
  readonly courierStatus: string | null;
  readonly standing: 'BOOKABLE' | 'ALREADY_BOOKED' | 'NEEDS_REBOOK' | 'COLLECTED' | 'UNKNOWN';
  /**
   * What a person should do, if anything:
   * - REBOOK      cancelled / excepted at the courier: nobody is coming.
   * - STALE       "out for pickup" for more than STALE_PICKUP_DAYS.
   * - NOT_BOOKED  waiting with no pickup booked for over a day.
   */
  readonly attention: 'REBOOK' | 'STALE' | 'NOT_BOOKED' | null;
}

/** A courier wallet as the Pickups screen shows it. */
export interface CourierWalletView {
  readonly courierCode: string;
  readonly accountId: string;
  readonly accountLabel: string;
  readonly balanceInr: string | null;
  /** The level below which bookings are at risk (floor or 3 days of spend). */
  readonly warnBelowInr: string;
  readonly averageDailySpendInr: string | null;
  readonly low: boolean;
}

export interface PickupRequestView {
  readonly id: string;
  readonly courierCode: string;
  readonly warehouseId: string;
  readonly warehouseName: string | null;
  readonly pickupLocationName: string;
  readonly pickupDate: string;
  readonly pickupTime: string;
  readonly expectedPackageCount: number;
  readonly status: PickupRequestStatus;
  readonly courierPickupId: string | null;
  readonly courierMessage: string | null;
  readonly createdAt: Date;
}

export interface RaisePickupInput {
  readonly warehouseId: string;
  /**
   * Which courier is being asked to collect. Defaults to Delhivery so
   * every existing caller is unchanged; the one-open-request-per-
   * (courier, warehouse, day) unique already had the courier in it, so
   * a Delhivery van and a Shiprocket van on the same day at the same
   * warehouse were always two separate rows — which is correct, because
   * they are two separate vans.
   */
  readonly courierCode?: string;
  /** Which of that courier's accounts. Delhivery ignores it. */
  readonly courierAccountId?: string | null;
  /** YYYY-MM-DD, local to the warehouse. */
  readonly pickupDate: string;
  /** HH:mm:ss. */
  readonly pickupTime: string;
  readonly expectedPackageCount: number;
}

const UNPACKED_ISSUE_PREFIX = 'pickup-unpacked:';
/** A booked parcel not packed after this long is told to a person. */
const UNPACKED_ALERT_HOURS = 4;

/**
 * Asking the courier to send a van.
 *
 * ── THE GRAIN ────────────────────────────────────────────────────────
 * A pickup is raised against a WAREHOUSE for a DAY, not against a
 * parcel. Twenty shipments leaving the same building need one request;
 * one per parcel would summon a fleet. That is why this does not hang
 * off manifest close, where the natural instinct puts it.
 *
 * ── WHY THERE IS A TABLE AND NOT JUST A CALL ─────────────────────────
 * Delhivery accepts only one OPEN request per location per day. Without
 * a record we cannot tell "already asked" from "never asked", so a retry
 * after a network timeout either books a second van or earns a
 * rejection nobody can interpret later. A PARTIAL unique on
 * (courier, warehouse, date) WHERE status IN ('requested','failed')
 * makes the courier's rule a database fact: two supervisors clicking at
 * once cannot both succeed.
 *
 * The partial matters. Delhivery permits a second request "only when the
 * existing pickup request is closed", so a CLOSED morning collection must
 * NOT block an afternoon van — a warehouse that gets more parcels ready
 * after the first van leaves is an ordinary day, not an edge case. An
 * unconditional unique enforced something stricter than the courier
 * does, which is its own kind of wrong.
 *
 * A FAILED attempt still occupies the day, deliberately. When the call
 * failed we do NOT know whether Delhivery registered it — the timeout
 * could have come after they accepted — and quietly freeing the slot is
 * exactly how two vans arrive. Freeing it is a conscious act
 * (`releaseDay`), taken by someone who has checked the One panel.
 *
 * ── ORDERING ─────────────────────────────────────────────────────────
 * The row is claimed BEFORE the courier is called (visible-vs-silent):
 * a crash mid-call leaves a REQUESTED row that overstates what we did,
 * which is the safe direction — it prompts someone to check rather than
 * letting a second request through. The reverse ordering would let a
 * successful call leave no trace.
 */
@Injectable()
export class CourierPickupService {
  private readonly logger = new Logger(CourierPickupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly opsDispatch: CourierOpsDispatchService,
    private readonly issues: SystemIssueService,
  ) {}

  /**
   * Ask for today's van the moment a parcel is ready for one — IF an
   * operator has explicitly enabled it for this courier.
   *
   * ── WHY THIS EXISTS BEHIND A SWITCH, NOT ON BY DEFAULT ──────────────
   * CUR-10 keeps a physical-world courier call operator-triggered unless
   * a runner's write channel has been explicitly turned on — the same
   * carve-out already used for the nightly NDR batch. Packing a box
   * completing is not a lifecycle transition on the ORDER in the sense
   * CUR-10 forbids (that half of the rule is about firing a courier
   * write FROM an order-status change with nobody having decided to);
   * it is closer to the NDR runner's shape — a recurring operational
   * fact the warehouse already produces, gated behind its own switch,
   * its own kill switch (the live-write guard underneath `raise` is
   * untouched), and its own audit trail naming it a runner action.
   *
   * `courier.<code>_auto_pickup_enabled`, default OFF. Until an operator
   * turns it on, packing a box changes nothing here and the Pickups
   * screen is the only way a van gets asked for — today's behaviour,
   * unchanged.
   *
   * ── THE GRAIN STAYS PER WAREHOUSE PER DAY ───────────────────────────
   * One box closing does not mean one van: if a request already exists
   * for (courier, warehouse, today) this is a no-op, because that
   * request already covers this parcel along with everything else
   * packed today. Only the FIRST box of the day for a given courier at
   * a given warehouse actually calls the courier — every later one
   * finds the day already claimed.
   *
   * A FAILED day is left for a human. Retrying automatically on every
   * subsequent box close would turn one bad response from the courier
   * into a call fired on every parcel packed for the rest of the day —
   * the Pickups screen's release-day / retry flow is where that gets
   * resolved.
   *
   * ── NOTHING HERE FAILS QUIETLY (2026-09-12) ─────────────────────────
   * The first version returned a reason nobody read and let every
   * pre-claim refusal (no pickup location, an inactive warehouse) escape
   * as a throw the caller turned into one warn line. A packed box that
   * summons no van is exactly the failure nobody notices until the
   * parcel is still on the bench tomorrow, so every "no van was asked
   * for" outcome other than the operator's own switch now raises a HIGH
   * INTEGRATION issue keyed on (courier, warehouse) — the same problem
   * on the next box bumps it rather than opening another — and a
   * successful request clears it. A pre-claim refusal also writes its own
   * audit row, because no request row exists to carry one.
   *
   * Best-effort by construction: this is called from `PackService`'s
   * post-commit hook and must never be allowed to fail a pack, so it
   * NEVER throws — a fault anywhere inside becomes a NOT_RAISED outcome
   * with an issue behind it, rather than a throw that the caller can
   * only log.
   */
  async raiseIfDue(input: {
    warehouseId: string;
    courierCode: string;
    courierAccountId: string | null;
    /** Named for the audit trail — WHICH parcel prompted the check. */
    triggeredByShipmentId: string;
  }): Promise<AutoPickupOutcome> {
    // Only a courier with an adapter can be asked for a van at all.
    // ASKED of the dispatcher rather than restated here: this used to
    // be `!== 'delhivery' && !== 'shiprocket'`, which is the
    // dispatcher's own switch written out a second time and drifts the
    // moment a third courier lands on one side and not the other.
    if (!this.opsDispatch.pickupCourierCodes().includes(input.courierCode)) {
      return { fired: false, reason: 'NO_ADAPTER', requestId: null };
    }
    try {
      return await this.raiseIfDueInner(input);
    } catch (err) {
      // Anything that escaped the inner method is a fault we did not
      // anticipate (the database blinked mid-check). Still a box with
      // no van behind it, so it is said out loud like the rest.
      const code = errorCode(err) ?? 'AUTO_PICKUP_FAULT';
      await this.reportNotRaised(input, null, code, errorMessage(err));
      return { fired: false, reason: 'NOT_RAISED', requestId: null, detail: code };
    }
  }

  private async raiseIfDueInner(input: {
    warehouseId: string;
    courierCode: string;
    courierAccountId: string | null;
    triggeredByShipmentId: string;
  }): Promise<AutoPickupOutcome> {
    // The switch is an operator's deliberate choice, recorded where it
    // was made (the settings audit), so a box packed while it is off is
    // not a problem to announce — and auditing every box would bury the
    // table under rows that all say the same thing.
    if (!(await this.autoPickupEnabled(input.courierCode))) {
      return { fired: false, reason: 'AUTO_PICKUP_DISABLED', requestId: null };
    }

    const pickupTime = await this.defaultPickupTime();
    // A box closed after today's van time is asking for TOMORROW's van:
    // a request for 18:00 today sent at 19:30 is a request for the past,
    // which the courier refuses, and a refused day is not retried.
    const pickupDate = pickupDateFor(pickupTime, new Date());

    // BOTH open states: a FAILED day is still claimed (see the class
    // doc). It used to be looked up as REQUESTED only, so every later
    // box re-tried the insert and was stopped by the partial unique —
    // correct by accident, and invisible.
    const existing = await this.prisma.client.courierPickupRequest.findFirst({
      where: {
        courierCode: input.courierCode,
        warehouseId: input.warehouseId,
        pickupDate: parseDate(pickupDate),
        status: { in: [PickupRequestStatus.REQUESTED, PickupRequestStatus.FAILED] },
      },
      select: { id: true, status: true, courierMessage: true },
    });
    // ── A PER-PARCEL COURIER IS ASKED FOR EVERY PARCEL (5 Dec 2026) ──
    // The day claim below is right for Delhivery, whose one request
    // covers the warehouse for the day. Shiprocket books a pickup PER
    // PARCEL, so "already requested today" meant only the first box of
    // the day was ever booked: every later parcel sat "Ready to ship",
    // the pickup man's app called its label "Invalid AWB", and after 10
    // days Shiprocket cancelled the booking. Once the day exists, each
    // further parcel is booked on its own.
    if (existing !== null && this.opsDispatch.pickupSchedulesPerParcel(input.courierCode)) {
      return this.bookThisParcel(input, existing.id, pickupDate, pickupTime);
    }
    if (existing !== null && existing.status === PickupRequestStatus.FAILED) {
      // Never retried automatically (CUR-10 #3) — but the parcel that
      // just got packed is one more with no van, so the issue is
      // re-stated (a bump, not a second row) in case somebody closed it
      // without releasing the day.
      await this.reportCourierFailed(input, existing.id, pickupDate, existing.courierMessage);
      return { fired: false, reason: 'DAY_FAILED', requestId: existing.id };
    }
    if (existing !== null) {
      // A van IS booked for this building today, so an earlier "no van"
      // issue is no longer true — say so rather than leave it open.
      await this.clearAutoPickupIssue(
        input.courierCode,
        input.warehouseId,
        `A pickup is already requested for ${pickupDate}.`,
      );
      return { fired: false, reason: 'ALREADY_REQUESTED_TODAY', requestId: existing.id };
    }

    // How many parcels a van should expect — the same query the manual
    // Shiprocket path already uses to decide who it schedules, reused
    // here as a headcount rather than as a scheduling list. At least 1:
    // the parcel that triggered this call is itself one of them, even
    // in the unlikely case it has already moved on by the time this
    // query runs.
    const waiting = await this.awaitingPickup(input.warehouseId, input.courierCode);
    const expectedPackageCount = Math.max(1, waiting.length);

    let view: PickupRequestView;
    try {
      view = await this.raise(
        null,
        {
          warehouseId: input.warehouseId,
          courierCode: input.courierCode,
          courierAccountId: input.courierAccountId,
          pickupDate,
          pickupTime,
          expectedPackageCount,
        },
        { ipAddress: null, userAgent: null, requestId: null },
      );
    } catch (err) {
      const code = errorCode(err);
      if (code === 'PICKUP_ALREADY_REQUESTED') {
        // Two boxes closed at once and the other one claimed the day —
        // the partial unique doing its job. One van, as intended.
        await this.clearAutoPickupIssue(
          input.courierCode,
          input.warehouseId,
          `A pickup is already requested for ${pickupDate}.`,
        );
        return { fired: false, reason: 'ALREADY_REQUESTED_TODAY', requestId: null };
      }
      if (code === 'PICKUP_REQUEST_FAILED') {
        // The row exists, marked FAILED, and `raise` audited it.
        await this.reportCourierFailed(input, null, pickupDate, errorMessage(err));
        return { fired: false, reason: 'COURIER_FAILED', requestId: null, detail: code };
      }
      // Refused before any row was claimed: no pickup location, an
      // inactive warehouse. Nothing else will ever record this.
      await this.reportNotRaised(input, pickupDate, code ?? 'AUTO_PICKUP_FAULT', errorMessage(err));
      return {
        fired: false,
        reason: 'NOT_RAISED',
        requestId: null,
        detail: code ?? 'AUTO_PICKUP_FAULT',
      };
    }

    if (view.status === PickupRequestStatus.FAILED) {
      await this.reportCourierFailed(input, view.id, pickupDate, view.courierMessage);
      return { fired: false, reason: 'COURIER_FAILED', requestId: view.id };
    }
    // `raise` has already cleared the issue on its success.
    return { fired: true, reason: 'REQUESTED', requestId: view.id };
  }

  /** The "no van" issue for this courier and building is no longer true. */
  private async clearAutoPickupIssue(
    courierCode: string,
    warehouseId: string,
    note: string,
  ): Promise<void> {
    try {
      await this.issues.resolveByKey(autoPickupIssueKey(courierCode, warehouseId), note);
    } catch {
      // resolveByKey swallows its own failures; a stale open issue is
      // cleared by the next success.
    }
  }

  /** Could not ask at all. Audit (no request row exists) + issue. */
  /**
   * Whether this courier's pickup is booked with the AWB and never again
   * at pack time: a per-parcel courier (Shiprocket). Owner, 2026-12-05:
   * "not when packed — when we get the AWB from Shiprocket".
   */
  booksPickupWithAwb(courierCode: string): boolean {
    return this.opsDispatch.pickupSchedulesPerParcel(courierCode);
  }

  /**
   * One parcel's pickup, for a courier that books per parcel, on a day
   * that already has its request row. Never throws (see `raiseIfDue`): a
   * refusal raises the same HIGH issue as any other van not asked for.
   */
  private async bookThisParcel(
    input: {
      warehouseId: string;
      courierCode: string;
      courierAccountId: string | null;
      triggeredByShipmentId: string;
    },
    requestId: string,
    pickupDate: string,
    pickupTime: string,
  ): Promise<AutoPickupOutcome> {
    const parcel = await this.prisma.client.shipment.findUnique({
      where: { id: input.triggeredByShipmentId },
      select: { courierShipmentId: true },
    });
    const id = parcel?.courierShipmentId ?? null;
    if (id === null) {
      await this.reportNotRaised(
        input,
        pickupDate,
        'NO_COURIER_SHIPMENT_ID',
        'This parcel has no courier shipment id, so its pickup could not be booked.',
      );
      return { fired: false, reason: 'NOT_RAISED', requestId, detail: 'NO_COURIER_SHIPMENT_ID' };
    }
    const result = await this.opsDispatch.requestPickup(
      {
        courierCode: input.courierCode,
        courierAccountId: input.courierAccountId,
        pickupLocation: '',
        pickupDate,
        pickupTime,
        expectedPackageCount: 1,
        courierShipmentIds: [id],
      },
      courierActor.runner('pack-auto-pickup', requestId),
    );
    if (!result.success) {
      const message = result.message ?? 'the courier did not schedule the pickup';
      await this.reportNotRaised(input, pickupDate, 'PARCEL_PICKUP_FAILED', message);
      return { fired: false, reason: 'COURIER_FAILED', requestId, detail: 'PARCEL_PICKUP_FAILED' };
    }
    await this.clearAutoPickupIssue(
      input.courierCode,
      input.warehouseId,
      `This parcel's pickup is booked for ${pickupDate}.`,
    );
    return { fired: true, reason: 'REQUESTED', requestId };
  }

  private async reportNotRaised(
    input: { warehouseId: string; courierCode: string; triggeredByShipmentId: string },
    pickupDate: string | null,
    code: string,
    message: string,
  ): Promise<void> {
    await this.audit.log({
      actorType: ActorType.SYSTEM,
      action: 'courier.pickup.auto_not_raised',
      entityType: 'shipment',
      entityId: input.triggeredByShipmentId,
      severity: 'MEDIUM',
      metadata: {
        courierCode: input.courierCode,
        warehouseId: input.warehouseId,
        pickupDate,
        code,
        message,
      },
    });
    const where = await this.warehouseLabel(input.warehouseId);
    await this.issues.raise({
      kind: SystemIssueKind.INTEGRATION,
      severity: SystemIssueSeverity.HIGH,
      title: `No ${input.courierCode} pickup was requested for ${where}`,
      detail:
        code === 'PICKUP_LOCATION_NOT_CONFIGURED'
          ? `A parcel was packed and no van was asked for, because no pickup location is configured. Set the courier account's pickup location name on /courier-accounts (or the system setting ${pickupLocationSettingKey(input.courierCode)}) to the warehouse name registered with ${input.courierCode}, byte for byte, then raise today's pickup on /warehouse/pickups. Every box packed until then will say the same.`
          : `A parcel was packed and no van was asked for: [${code}] ${message}. Fix the cause, then raise today's pickup by hand on /warehouse/pickups.`,
      source: 'courier-pickup.auto',
      dedupeKey: autoPickupIssueKey(input.courierCode, input.warehouseId),
      metadata: {
        courierCode: input.courierCode,
        warehouseId: input.warehouseId,
        pickupDate,
        code,
        triggeredByShipmentId: input.triggeredByShipmentId,
      },
    });
  }

  /** The courier was asked and said no (or failed). The row carries the
   *  audit; this makes sure a PERSON hears about it. */
  private async reportCourierFailed(
    input: { warehouseId: string; courierCode: string; triggeredByShipmentId: string },
    requestId: string | null,
    pickupDate: string,
    courierMessage: string | null,
  ): Promise<void> {
    const where = await this.warehouseLabel(input.warehouseId);
    await this.issues.raise({
      kind: SystemIssueKind.INTEGRATION,
      severity: SystemIssueSeverity.HIGH,
      title: `${input.courierCode} did not accept the ${pickupDate} pickup for ${where}`,
      detail: `The automatic pickup request failed${courierMessage === null ? '' : `: ${courierMessage}`}. The day stays claimed and is NOT retried automatically, because we cannot tell whether ${input.courierCode} registered it. Check their panel: if a pickup exists, mark it collected on /warehouse/pickups when the van comes; if not, release the day there and raise it again.`,
      source: 'courier-pickup.auto',
      dedupeKey: autoPickupIssueKey(input.courierCode, input.warehouseId),
      metadata: {
        courierCode: input.courierCode,
        warehouseId: input.warehouseId,
        pickupDate,
        requestId,
        triggeredByShipmentId: input.triggeredByShipmentId,
      },
    });
  }

  private async warehouseLabel(warehouseId: string): Promise<string> {
    try {
      const w = await this.prisma.client.warehouse.findFirst({
        where: { id: warehouseId },
        select: { name: true },
      });
      return w?.name ?? `warehouse ${warehouseId}`;
    } catch {
      return `warehouse ${warehouseId}`;
    }
  }

  /** The switch: default OFF, fails closed on an unreadable row. */
  private async autoPickupEnabled(courierCode: string): Promise<boolean> {
    const row = await this.prisma.client.systemSetting.findUnique({
      where: { key: `courier.${courierCode}_auto_pickup_enabled` },
      select: { valueBoolean: true },
    });
    return row?.valueBoolean === true;
  }

  private async defaultPickupTime(): Promise<string> {
    const row = await this.prisma.client.systemSetting.findUnique({
      where: { key: 'courier.default_pickup_time' },
      select: { valueString: true },
    });
    const v = (row?.valueString ?? '').trim();
    return v === '' ? '18:00:00' : v;
  }

  async list(query: {
    warehouseId?: string;
    fromDate?: string;
  }): Promise<readonly PickupRequestView[]> {
    const rows = await this.prisma.client.courierPickupRequest.findMany({
      where: {
        ...(query.warehouseId === undefined ? {} : { warehouseId: query.warehouseId }),
        ...(query.fromDate === undefined ? {} : { pickupDate: { gte: new Date(query.fromDate) } }),
      },
      orderBy: [{ pickupDate: 'desc' }, { createdAt: 'desc' }],
      take: 100,
      include: { warehouse: { select: { name: true } } },
    });
    return rows.map((r) => this.toView(r, r.warehouse.name));
  }

  async raise(
    /** null when a RUNNER fired this rather than an operator — see
     *  `raiseIfDue`. The row and the audit both record that honestly:
     *  crediting a packer with a courier decision they did not make is
     *  a false record of who acted. */
    staffId: string | null,
    input: RaisePickupInput,
    ctx: ClientInfoPayload,
  ): Promise<PickupRequestView> {
    const warehouse = await this.prisma.client.warehouse.findFirst({
      where: { id: input.warehouseId, deletedAt: null },
      select: { id: true, name: true, status: true },
    });
    if (warehouse === null) {
      throw new NotFoundException({
        code: 'WAREHOUSE_NOT_FOUND',
        message: `No warehouse ${input.warehouseId}.`,
      });
    }
    if (warehouse.status !== WarehouseStatus.ACTIVE) {
      throw new BadRequestException({
        code: 'WAREHOUSE_NOT_ACTIVE',
        message: 'A van cannot be sent to an inactive warehouse.',
      });
    }
    if (input.expectedPackageCount < 1) {
      throw new BadRequestException({
        code: 'INVALID_PACKAGE_COUNT',
        message: 'Expected package count must be at least 1.',
      });
    }

    const courierCode = input.courierCode ?? (await this.defaultCourierCode());
    const pickupLocationName = await this.pickupLocationName(
      courierCode,
      input.courierAccountId ?? null,
    );
    const pickupDate = parseDate(input.pickupDate);

    // Claim the day FIRST. If the courier call then fails we still hold
    // the slot, which is the safe direction — see the class doc.
    let row;
    try {
      row = await this.prisma.client.courierPickupRequest.create({
        data: {
          courierCode,
          warehouseId: warehouse.id,
          pickupLocationName,
          pickupDate,
          pickupTime: input.pickupTime,
          expectedPackageCount: input.expectedPackageCount,
          status: PickupRequestStatus.REQUESTED,
          requestedByStaffId: staffId,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException({
          code: 'PICKUP_ALREADY_REQUESTED',
          message:
            `An OPEN ${courierCode} pickup already exists for this warehouse on this date. ` +
            'One van covers the building, so we hold one open request at a time — mark the ' +
            'existing one collected or called off once it is resolved, and a second can then be ' +
            `raised for the same day. If it failed and was never registered with ${courierCode}, ` +
            'release the day instead.',
        });
      }
      throw err;
    }

    let result: Awaited<ReturnType<CourierOpsDispatchService['requestPickup']>>;
    try {
      result = await this.opsDispatch.requestPickup(
        {
          courierCode,
          courierAccountId: input.courierAccountId ?? null,
          pickupLocation: pickupLocationName,
          pickupDate: input.pickupDate,
          pickupTime: input.pickupTime,
          expectedPackageCount: input.expectedPackageCount,
          // A courier that schedules per PARCEL rather than per location
          // and day needs the day's parcels. Resolved here rather than
          // in the dispatcher: which parcels are waiting at this
          // warehouse is our question, not the courier adapter's —
          // but WHETHER to ask is the dispatcher's (CUR-12). This used
          // to be "anything that is not Delhivery", which would hand a
          // third courier's per-location pickup a parcel list it has no
          // use for.
          courierShipmentIds: this.opsDispatch.pickupSchedulesPerParcel(courierCode)
            ? await this.awaitingPickup(warehouse.id, courierCode)
            : [],
        },
        staffId === null
          ? courierActor.runner('pack-auto-pickup', row.id)
          : courierActor.operator(staffId),
      );
    } catch (err) {
      // The row STAYS, marked FAILED. We do not know whether Delhivery
      // registered the request before the failure, so the day stays
      // claimed until a human confirms otherwise.
      const message = err instanceof Error ? err.message : 'pickup request failed';
      await this.prisma.client.courierPickupRequest.update({
        where: { id: row.id },
        data: { status: PickupRequestStatus.FAILED, courierMessage: message },
      });
      await this.auditRaise(staffId, row.id, warehouse.id, false, message, ctx);
      throw new BadRequestException({
        code: 'PICKUP_REQUEST_FAILED',
        message,
      });
    }

    // Per-parcel couriers: name the parcels behind the counts, and make
    // sure a person hears about the ones nobody is coming for.
    const courierMessage =
      result.parcels === undefined
        ? result.message
        : await this.followUpParcels(
            courierCode,
            warehouse.id,
            warehouse.name,
            result.parcels,
            result.message,
          );

    const updated = await this.prisma.client.courierPickupRequest.update({
      where: { id: row.id },
      data: {
        status: result.success ? PickupRequestStatus.REQUESTED : PickupRequestStatus.FAILED,
        courierPickupId: result.pickupId,
        courierMessage,
      },
    });
    await this.auditRaise(staffId, row.id, warehouse.id, result.success, result.message, ctx);
    if (result.success) {
      // A van is booked — manually or automatically — so an open "no van
      // for this building" issue is resolved here, whoever raised it.
      await this.clearAutoPickupIssue(
        courierCode,
        warehouse.id,
        `A pickup was requested for ${input.pickupDate}${staffId === null ? ' automatically' : ''}.`,
      );
    }
    return this.toView(updated, warehouse.name);
  }

  /**
   * Mark a request done, called off, or free the day after confirming
   * with the courier that a failed attempt never landed.
   *
   * `releaseDay` is the escape hatch for the deliberate conservatism
   * above: it deletes the row so the slot is usable again, and it audits
   * at HIGH because getting it wrong books a second van.
   */
  async close(
    staffId: string,
    requestId: string,
    status: PickupRequestStatus,
    ctx: ClientInfoPayload,
  ): Promise<PickupRequestView> {
    const row = await this.prisma.client.courierPickupRequest.findUnique({
      where: { id: requestId },
      include: { warehouse: { select: { name: true } } },
    });
    if (row === null) {
      throw new NotFoundException({
        code: 'PICKUP_REQUEST_NOT_FOUND',
        message: `No pickup request ${requestId}.`,
      });
    }
    const updated = await this.prisma.client.courierPickupRequest.update({
      where: { id: requestId },
      data: { status },
    });
    await this.audit.log({
      actorType: ActorType.STAFF,
      staffUserId: staffId,
      action: 'courier.pickup.status_changed',
      entityType: 'courier_pickup_request',
      entityId: requestId,
      severity: 'LOW',
      metadata: {
        from: row.status,
        to: status,
        warehouseId: row.warehouseId,
        ipAddress: ctx.ipAddress ?? null,
        userAgent: ctx.userAgent ?? null,
        requestId: ctx.requestId ?? null,
      },
    });
    return this.toView(updated, row.warehouse.name);
  }

  async releaseDay(
    staffId: string,
    requestId: string,
    reason: string,
    ctx: ClientInfoPayload,
  ): Promise<{ released: boolean }> {
    const row = await this.prisma.client.courierPickupRequest.findUnique({
      where: { id: requestId },
      select: {
        id: true,
        status: true,
        warehouseId: true,
        pickupDate: true,
        courierPickupId: true,
      },
    });
    if (row === null) {
      throw new NotFoundException({
        code: 'PICKUP_REQUEST_NOT_FOUND',
        message: `No pickup request ${requestId}.`,
      });
    }
    if (row.courierPickupId !== null) {
      throw new ConflictException({
        code: 'PICKUP_REGISTERED_WITH_COURIER',
        message:
          'Delhivery returned an id for this request, so it exists on their side. Cancel it in their panel rather than releasing the day here — otherwise a second van is booked against a live request.',
      });
    }

    await this.prisma.client.courierPickupRequest.delete({
      where: { id: requestId },
    });
    await this.audit.log({
      actorType: ActorType.STAFF,
      staffUserId: staffId,
      action: 'courier.pickup.day_released',
      entityType: 'courier_pickup_request',
      entityId: requestId,
      // HIGH: this re-opens a day the courier's one-per-day rule had
      // closed. Wrong, and two vans arrive.
      severity: 'HIGH',
      metadata: {
        warehouseId: row.warehouseId,
        pickupDate: row.pickupDate.toISOString().slice(0, 10),
        previousStatus: row.status,
        reason,
        ipAddress: ctx.ipAddress ?? null,
        userAgent: ctx.userAgent ?? null,
        requestId: ctx.requestId ?? null,
      },
    });
    return { released: true };
  }

  /**
   * The hourly check (08:20–20:20 IST, plus 12:40 before the 1 PM cutoff) of every parcel a per-parcel courier has not
   * collected (2026-12-05). The pickup run only happens when a new AWB
   * is booked, so a quiet day used to mean nobody looked: Shiprocket
   * auto-cancelled parcels after ten days and Blue Dart sat at "out for
   * pickup" for five, and neither was seen until a person opened their
   * panel.
   *
   * Per (warehouse, account): every waiting parcel's status is read. If
   * the courier's auto-pickup switch is ON, any still waiting for a
   * pickup is booked (the safety net for a booking that failed at AWB
   * time); if OFF, nothing is booked (CUR-10) and it is only reported.
   * Then the warehouse's rebook issue is restated or cleared, and an
   * issue for a warehouse with nothing waiting any more is cleared too.
   *
   * Never throws per warehouse: one account's failure must not hide the
   * others' parcels.
   */
  async checkWaitingParcels(): Promise<{
    readonly checked: number;
    readonly booked: number;
    readonly toRebook: number;
  }> {
    let checked = 0;
    let booked = 0;
    let toRebook = 0;
    for (const courierCode of this.opsDispatch.pickupCourierCodes()) {
      if (!this.opsDispatch.pickupSchedulesPerParcel(courierCode)) continue;
      const autoOn = await this.autoPickupEnabled(courierCode);
      const rows = await this.prisma.client.shipment.findMany({
        where: {
          courierCode,
          deletedAt: null,
          awbNumber: { not: null },
          courierShipmentId: { not: null },
          courierAccountId: { not: null },
          ...waitingForCourierWhere(),
        },
        select: { courierShipmentId: true, courierAccountId: true, originWarehouseId: true },
        orderBy: { awbGeneratedAt: 'asc' },
        take: 500,
      });
      const groups = new Map<string, { warehouseId: string; accountId: string; ids: string[] }>();
      for (const r of rows) {
        if (r.courierShipmentId === null || r.courierAccountId === null) {
          continue;
        }
        const k = `${r.originWarehouseId}|${r.courierAccountId}`;
        const g = groups.get(k) ?? {
          warehouseId: r.originWarehouseId,
          accountId: r.courierAccountId,
          ids: [],
        };
        g.ids.push(r.courierShipmentId);
        groups.set(k, g);
      }

      // One warehouse may hold parcels under two accounts: collect the
      // outcomes per warehouse so its one issue lists all of them.
      const byWarehouse = new Map<string, ParcelPickupOutcome[]>();
      for (const g of groups.values()) {
        try {
          const result = await this.opsDispatch.requestPickup(
            {
              courierCode,
              courierAccountId: g.accountId,
              pickupLocation: '',
              pickupDate: new Date().toISOString().slice(0, 10),
              pickupTime: '',
              expectedPackageCount: g.ids.length,
              courierShipmentIds: g.ids,
              checkOnly: !autoOn,
            },
            courierActor.runner('parcel-pickup-check', `${courierCode}:${g.warehouseId}`),
          );
          const list = byWarehouse.get(g.warehouseId) ?? [];
          list.push(...(result.parcels ?? []));
          byWarehouse.set(g.warehouseId, list);
        } catch (err) {
          this.logger.warn(
            { courierCode, warehouseId: g.warehouseId, err: errorMessage(err) },
            'Parcel pickup check failed for one warehouse/account; continuing',
          );
        }
      }

      for (const [warehouseId, parcels] of byWarehouse) {
        checked += parcels.length;
        booked += parcels.filter((p) => p.outcome === 'BOOKED').length;
        const where = await this.warehouseLabel(warehouseId);
        await this.followUpParcels(courierCode, warehouseId, where, parcels, null);
        toRebook += await this.issues
          .openDedupeKeys(parcelRebookIssueKey(courierCode, warehouseId))
          .then((k) => k.length)
          .catch(() => 0);
      }
      // A warehouse with nothing waiting any more: its issue is stale.
      const prefix = `pickup-rebook:${courierCode}:`;
      for (const key of await this.issues
        .openDedupeKeys(prefix)
        .catch(() => [] as readonly string[])) {
        if (!byWarehouse.has(key.slice(prefix.length))) {
          await this.issues.resolveByKey(
            key,
            'No parcel is waiting for a pickup at this warehouse any more.',
          );
        }
      }
    }
    await this.audit.log({
      actorType: ActorType.SYSTEM,
      action: 'courier.pickup.parcel_check',
      entityType: 'courier_pickup_request',
      entityId: null,
      severity: 'LOW',
      metadata: { checked, booked, warehousesWithRebook: toRebook },
    });
    return { checked, booked, toRebook };
  }

  /**
   * A pickup is booked the moment the label is made, so the rider is
   * already coming for a box nobody may have packed (2026-12-30). Two
   * orders of 27 Dec got their waybill after that day's picking sheet was
   * printed, were on no sheet, and stood unseen for three days while the
   * rider came for nothing. Others were packed ten days late, and
   * Shiprocket cancels a waybill by itself after about ten days of failed
   * pickups.
   *
   * One issue per courier and warehouse names every parcel whose waybill is
   * older than `UNPACKED_ALERT_HOURS` and is not packed, and says which are
   * on no picking sheet. It clears itself. Never throws.
   */
  async checkUnpackedParcels(now: Date = new Date()): Promise<void> {
    try {
      const live = new Set<string>();
      for (const courierCode of this.opsDispatch.pickupCourierCodes()) {
        if (!this.opsDispatch.pickupSchedulesPerParcel(courierCode)) continue;
        const rows = await this.prisma.client.shipment.findMany({
          where: {
            courierCode,
            deletedAt: null,
            supersededAt: null,
            awbNumber: { not: null },
            packCompletedAt: null,
            status: { in: [ShipmentStatus.CREATED, ShipmentStatus.AWB_GENERATED] },
            awbGeneratedAt: { lt: now },
            orderShipments: {
              some: {
                order: {
                  deletedAt: null,
                  status: {
                    in: [OrderStatus.CONFIRMED, OrderStatus.PENDING_PICK, OrderStatus.PICKED],
                  },
                },
              },
            },
          },
          select: {
            awbNumber: true,
            awbGeneratedAt: true,
            pickBatchId: true,
            createdAt: true,
            originWarehouseId: true,
            orderShipments: { select: { order: { select: { orderNumber: true } } }, take: 1 },
          },
          orderBy: { awbGeneratedAt: 'asc' },
          take: 200,
        });
        const lastSheet = new Map<string, number>();
        for (const warehouseId of new Set(rows.map((r) => r.originWarehouseId))) {
          const b = await this.prisma.client.pickBatch.findFirst({
            where: { warehouseId },
            orderBy: { createdAt: 'desc' },
            select: { createdAt: true },
          });
          if (b !== null) lastSheet.set(warehouseId, b.createdAt.getTime());
        }
        const byWarehouse = new Map<string, string[]>();
        for (const r of rows) {
          const madeAt = (r.awbGeneratedAt ?? now).getTime();
          const sheetAt = lastSheet.get(r.originWarehouseId) ?? 0;
          // A label that came after the sheet the order should have been on
          // is told at once: nobody prints a second sheet unprompted.
          const missedSheet =
            r.pickBatchId === null && sheetAt > r.createdAt.getTime() && sheetAt < madeAt;
          if (!missedSheet && now.getTime() - madeAt < UNPACKED_ALERT_HOURS * 3_600_000) continue;
          const hours = Math.floor(
            (now.getTime() - (r.awbGeneratedAt ?? now).getTime()) / 3_600_000,
          );
          const age = hours < 48 ? `${hours} hours` : `${Math.floor(hours / 24)} days`;
          const list = byWarehouse.get(r.originWarehouseId) ?? [];
          list.push(
            `${r.orderShipments[0]?.order.orderNumber ?? r.awbNumber ?? 'parcel'} — waybill made ${age} ago, ` +
              (missedSheet
                ? 'on NO picking sheet: its label came after the last sheet was printed'
                : r.pickBatchId === null
                  ? 'on NO picking sheet'
                  : 'on a sheet, not packed'),
          );
          byWarehouse.set(r.originWarehouseId, list);
        }
        for (const [warehouseId, lines] of byWarehouse) {
          const key = `${UNPACKED_ISSUE_PREFIX}${courierCode}:${warehouseId}`;
          live.add(key);
          const where = await this.warehouseLabel(warehouseId);
          await this.issues.raise({
            kind: SystemIssueKind.INTEGRATION,
            severity: SystemIssueSeverity.HIGH,
            title: `${lines.length} ${courierCode} parcel${lines.length === 1 ? '' : 's'} at ${where} ${lines.length === 1 ? 'is' : 'are'} not packed, and the rider is already booked`,
            detail:
              `The pickup is booked when the label is made. If the box is not ready, the rider leaves without it, and after about ten days ${courierCode} cancels the waybill:\n` +
              lines.map((l) => `• ${l}`).join('\n') +
              `\nMake a picking sheet for the ones on no sheet (/warehouse/printing), then pick and pack all of them today. This list is rechecked every hour and clears itself.`,
            source: 'courier-pickup.unpacked',
            dedupeKey: key,
            metadata: { courierCode, warehouseId, parcels: lines },
          });
        }
      }
      for (const key of await this.issues.openDedupeKeys(UNPACKED_ISSUE_PREFIX)) {
        if (!live.has(key)) {
          await this.issues.resolveByKey(key, 'Every booked parcel here is packed.');
        }
      }
    } catch (err) {
      this.logger.warn(
        { err: errorMessage(err) },
        'Unpacked-parcel check failed; next hour retries',
      );
    }
  }

  /**
   * Every parcel a per-parcel courier has not collected, with its LIVE
   * status at the courier — the Pickups screen's answer to "where is it
   * at Shiprocket?" without opening their panel (owner, 2026-12-05).
   *
   * Read live and in parallel (eight at a time) rather than stored: a
   * status read once an hour would still be up to an hour stale on the one
   * screen people open to check it.
   */
  async listWaitingParcels(courierCode: string): Promise<{
    readonly parcels: readonly WaitingParcelView[];
    readonly wallets: readonly CourierWalletView[];
  }> {
    if (!this.opsDispatch.pickupSchedulesPerParcel(courierCode)) {
      return { parcels: [], wallets: [] };
    }
    const rows = await this.prisma.client.shipment.findMany({
      where: {
        courierCode,
        deletedAt: null,
        supersededAt: null,
        awbNumber: { not: null },
        courierShipmentId: { not: null },
        courierAccountId: { not: null },
        ...waitingForCourierWhere(),
      },
      select: {
        id: true,
        awbNumber: true,
        courierShipmentId: true,
        courierAccountId: true,
        codAmountInr: true,
        status: true,
        awbGeneratedAt: true,
        destRecipientName: true,
        originWarehouse: { select: { name: true } },
        orderShipments: {
          orderBy: { shipmentSequence: 'asc' },
          take: 1,
          select: { order: { select: { id: true, orderNumber: true, sellerOrderRef: true } } },
        },
      },
      orderBy: { awbGeneratedAt: 'asc' },
      take: 150,
    });

    const now = Date.now();
    const parcels = await mapLimit(rows, 8, async (r): Promise<WaitingParcelView> => {
      const read =
        r.courierShipmentId === null || r.courierAccountId === null
          ? null
          : await this.opsDispatch
              .readParcelStatus(courierCode, r.courierAccountId, r.courierShipmentId)
              .catch(() => null);
      const standing = read?.standing ?? 'UNKNOWN';
      const label = read?.label ?? null;
      const ageMs = r.awbGeneratedAt === null ? 0 : now - r.awbGeneratedAt.getTime();
      const attention: WaitingParcelView['attention'] =
        standing === 'NEEDS_REBOOK'
          ? 'REBOOK'
          : standing === 'ALREADY_BOOKED' &&
              /OUT FOR PICKUP/i.test(label ?? '') &&
              ageMs > STALE_PICKUP_DAYS * DAY_MS
            ? 'STALE'
            : standing === 'BOOKABLE' && ageMs > DAY_MS
              ? 'NOT_BOOKED'
              : null;
      const order = r.orderShipments[0]?.order ?? null;
      return {
        shipmentId: r.id,
        orderId: order?.id ?? null,
        orderNumber: order?.orderNumber ?? null,
        sellerOrderRef: order?.sellerOrderRef ?? null,
        recipientName: r.destRecipientName,
        awbNumber: r.awbNumber,
        codAmountInr: r.codAmountInr === null ? null : r.codAmountInr.toFixed(2),
        ourStatus: r.status,
        awbGeneratedAt: r.awbGeneratedAt?.toISOString() ?? null,
        warehouseName: r.originWarehouse.name,
        courierStatus: label,
        standing,
        attention,
      };
    });
    // Needs-a-person first, then oldest first (the query order).
    const rank = (p: WaitingParcelView): number =>
      p.attention === 'REBOOK'
        ? 0
        : p.attention === 'STALE'
          ? 1
          : p.attention === 'NOT_BOOKED'
            ? 2
            : 3;
    const sorted = [...parcels].sort((a, b) => rank(a) - rank(b));
    return { parcels: sorted, wallets: await this.readWallets(courierCode, false) };
  }

  /**
   * Prepaid courier wallets: read each, and raise or clear one issue per
   * account (2026-12-05). At zero Shiprocket stops assigning couriers and
   * every booking fails, so this runs with the hourly parcel check
   * rather than only with the nightly cost sync.
   *
   * "Low" is below the per-courier floor (`courier.<code>_wallet_low_balance_inr`)
   * OR below three days of the last fortnight's average spend, whichever
   * is higher — a fixed floor that suits a quiet week is a day's spend in
   * a busy one. CRITICAL under one day of spend, HIGH otherwise.
   */
  async checkWallets(): Promise<readonly CourierWalletView[]> {
    const out: CourierWalletView[] = [];
    for (const courierCode of this.opsDispatch.pickupCourierCodes()) {
      out.push(...(await this.readWallets(courierCode, true)));
    }
    return out;
  }

  private async readWallets(
    courierCode: string,
    raiseIssues: boolean,
  ): Promise<CourierWalletView[]> {
    const accounts = await this.prisma.client.courierAccount
      .findMany({
        where: {
          courier: { code: courierCode },
          isActive: true,
          deletedAt: null,
          credentialId: { not: null },
        },
        select: { id: true, label: true },
        orderBy: { createdAt: 'asc' },
      })
      .catch(() => [] as Array<{ id: string; label: string }>);
    if (accounts.length === 0) return [];

    const floorRow = await this.prisma.client.systemSetting
      .findUnique({
        where: { key: `courier.${courierCode}_wallet_low_balance_inr` },
        select: { valueDecimal: true },
      })
      .catch(() => null);
    const floor = Number(floorRow?.valueDecimal?.toString() ?? '1000');

    const out: CourierWalletView[] = [];
    for (const a of accounts) {
      const balance = await this.opsDispatch.readWalletBalance(courierCode, a.id).catch(() => null);
      if (balance === null && !raiseIssues) {
        out.push({
          courierCode,
          accountId: a.id,
          accountLabel: a.label,
          balanceInr: null,
          warnBelowInr: floor.toFixed(2),
          averageDailySpendInr: null,
          low: false,
        });
        continue;
      }
      if (balance === null) continue; // a courier with no wallet read, or a failed read
      const spent = await this.prisma.client.shipment
        .aggregate({
          where: {
            courierCode,
            courierAccountId: a.id,
            awbGeneratedAt: { gte: new Date(Date.now() - 14 * DAY_MS) },
          },
          _sum: { actualCourierCostInr: true },
        })
        .catch(() => null);
      const spentTotal = Number(spent?._sum.actualCourierCostInr?.toString() ?? '0');
      const daily = spentTotal > 0 ? spentTotal / 14 : null;
      const warnBelow = Math.max(floor, daily === null ? 0 : daily * 3);
      const low = balance < warnBelow;
      out.push({
        courierCode,
        accountId: a.id,
        accountLabel: a.label,
        balanceInr: balance.toFixed(2),
        warnBelowInr: warnBelow.toFixed(2),
        averageDailySpendInr: daily === null ? null : daily.toFixed(2),
        low,
      });
      if (!raiseIssues) continue;

      const key = walletLowIssueKey(courierCode, a.id);
      if (!low) {
        await this.issues.resolveByKey(key, `Wallet topped up: ₹${balance.toFixed(2)}.`);
        continue;
      }
      const critical = daily !== null ? balance < daily : balance <= 0;
      const daysLeft = daily === null ? null : Math.max(0, balance / daily);
      await this.issues.raise({
        kind: SystemIssueKind.INTEGRATION,
        severity: critical ? SystemIssueSeverity.CRITICAL : SystemIssueSeverity.HIGH,
        title: `${a.label} wallet is low: ₹${balance.toFixed(2)}${daysLeft === null ? '' : ` (about ${daysLeft.toFixed(1)} days)`}`,
        detail:
          `The ${courierCode} wallet is prepaid: at zero they stop assigning couriers and every new booking fails. ` +
          `Balance ₹${balance.toFixed(2)}; warning level ₹${warnBelow.toFixed(2)} ` +
          `(the higher of the ₹${floor.toFixed(2)} floor in courier.${courierCode}_wallet_low_balance_inr` +
          `${daily === null ? '' : ` and three days of the last fortnight's average spend, ₹${daily.toFixed(2)} a day`}). ` +
          'Top it up, then record the top-up on the courier wallet screen. This clears itself on the next check above the warning level.',
        source: 'courier-pickup.wallet',
        dedupeKey: key,
        metadata: {
          courierCode,
          accountId: a.id,
          balanceInr: balance,
          warnBelowInr: warnBelow,
          dailySpendInr: daily,
        },
      });
    }
    return out;
  }

  // ── internal ────────────────────────────────────────────────────────

  /**
   * The parcels behind a per-parcel pickup's counts, by order number,
   * and ONE open issue per (courier, warehouse) listing every parcel
   * nobody is coming for (2026-12-05).
   *
   * "Nobody is coming" is two things:
   * - the courier cancelled or excepted the pickup (NEEDS_REBOOK), and
   * - "out for pickup" for more than `STALE_PICKUP_DAYS` days since the
   *   AWB — Blue Dart sat at "out for pickup" for five days on parcels
   *   it never collected, and re-asking is refused while it says that.
   *
   * The issue is RESTATED on every day's run (the dedupe key holds its
   * identity, the detail follows the latest list) and cleared on the
   * first run that finds none. Never throws: a follow-up failure must not
   * lose the pickup row that records the van.
   */
  private async followUpParcels(
    courierCode: string,
    warehouseId: string,
    warehouseName: string,
    parcels: readonly ParcelPickupOutcome[],
    countsMessage: string | null,
  ): Promise<string | null> {
    try {
      const shipments = await this.prisma.client.shipment.findMany({
        where: { courierCode, courierShipmentId: { in: parcels.map((p) => p.courierShipmentId) } },
        select: {
          courierShipmentId: true,
          awbNumber: true,
          awbGeneratedAt: true,
          orderShipments: { select: { order: { select: { orderNumber: true } } }, take: 1 },
        },
      });
      const byId = new Map(shipments.map((s) => [s.courierShipmentId, s]));
      const name = (id: string): string => {
        const s = byId.get(id);
        return s?.orderShipments[0]?.order.orderNumber ?? s?.awbNumber ?? `shipment ${id}`;
      };
      const staleBefore = Date.now() - STALE_PICKUP_DAYS * 24 * 60 * 60 * 1000;

      const rebook: string[] = [];
      const refused: string[] = [];
      for (const p of parcels) {
        const status = p.courierStatus ?? 'status unreadable';
        if (p.outcome === 'NEEDS_REBOOK') {
          rebook.push(`${name(p.courierShipmentId)} — ${status}`);
        } else if (p.outcome === 'REFUSED') {
          refused.push(`${name(p.courierShipmentId)} — ${p.message ?? status}`);
        } else if (p.outcome === 'NOT_BOOKED') {
          const awbAt = byId.get(p.courierShipmentId)?.awbGeneratedAt ?? null;
          if (awbAt !== null && awbAt.getTime() < Date.now() - 24 * 60 * 60 * 1000) {
            rebook.push(
              `${name(p.courierShipmentId)} — ${status}, no pickup booked since ${awbAt.toISOString().slice(0, 10)} (book one on /warehouse/pickups)`,
            );
          }
        } else if (
          p.outcome === 'ALREADY_BOOKED' &&
          /OUT FOR PICKUP/i.test(p.courierStatus ?? '')
        ) {
          const awbAt = byId.get(p.courierShipmentId)?.awbGeneratedAt ?? null;
          if (awbAt !== null && awbAt.getTime() < staleBefore) {
            rebook.push(
              `${name(p.courierShipmentId)} — still OUT FOR PICKUP since ${awbAt.toISOString().slice(0, 10)}, never collected`,
            );
          }
        }
      }

      const key = parcelRebookIssueKey(courierCode, warehouseId);
      if (rebook.length === 0) {
        await this.issues.resolveByKey(key, 'No parcel is waiting for a rebook any more.');
      } else {
        await this.issues.raise({
          kind: SystemIssueKind.INTEGRATION,
          severity: SystemIssueSeverity.HIGH,
          title: `${rebook.length} ${courierCode} parcel${rebook.length === 1 ? '' : 's'} at ${warehouseName} will not be picked up`,
          detail:
            `Nobody is coming for these, and ${courierCode} refuses a new pickup while they stand like this:\n` +
            rebook.map((r) => `• ${r}`).join('\n') +
            `\nRebook each one: cancel it in the ${courierCode} panel and generate a fresh AWB (or move it to another courier), then print the new label. This list is rechecked with every day's pickup and clears itself once it is empty.`,
          source: 'courier-pickup.parcels',
          dedupeKey: key,
          metadata: { courierCode, warehouseId, parcels: rebook },
        });
      }

      const named: string[] = [];
      if (rebook.length > 0) named.push(`Rebook: ${rebook.join('; ')}`);
      if (refused.length > 0) named.push(`Refused: ${refused.join('; ')}`);
      if (named.length === 0) return countsMessage;
      return `${countsMessage ?? ''}${countsMessage === null ? '' : '. '}${named.join('. ')}`;
    } catch (err) {
      this.logger.warn(
        { courierCode, warehouseId, err: errorMessage(err) },
        'Could not follow up the per-parcel pickup outcomes',
      );
      return countsMessage;
    }
  }

  /**
   * The parcels standing at this warehouse that the courier has not
   * collected: an AWB issued, and not yet handed over.
   *
   * Only Shiprocket needs this — Delhivery's request covers the whole
   * location — and it is answered from OUR records rather than theirs
   * because a parcel we have not handed over is our fact, not a
   * question about their system.
   */
  private async awaitingPickup(warehouseId: string, courierCode: string): Promise<string[]> {
    const rows = await this.prisma.client.shipment.findMany({
      where: {
        courierCode,
        originWarehouseId: warehouseId,
        deletedAt: null,
        awbNumber: { not: null },
        courierShipmentId: { not: null },
        ...waitingForCourierWhere(),
      },
      select: { courierShipmentId: true },
      // A day's collection, not a backlog sweep: an unbounded list here
      // would be one HTTP call per parcel to their API.
      take: 200,
    });
    const out: string[] = [];
    for (const r of rows) if (r.courierShipmentId !== null) out.push(r.courierShipmentId);
    return out;
  }

  /**
   * The registered pickup-location name, resolved EXACTLY as the AWB
   * booking resolves it (`DelhiveryAwbService.resolvePickupLocationName`):
   * the account's own name wins, the global setting is the fallback. It
   * read the global setting only, so an account with its own
   * registration would book parcels at one location and summon the van
   * to another.
   *
   * ── AND IT IS PER COURIER, IN BOTH HALVES ────────────────────────
   * The setting key is `courier.<code>_pickup_location`, and a courier
   * whose own pickup call does NOT use a location name is not asked for
   * one: Shiprocket's `generate/pickup` takes shipment ids and nothing
   * else, so demanding a registered name there refused a pickup that
   * would have worked — quoting a Delhivery setting at somebody holding
   * a Shiprocket parcel. `pickupNeedsLocationName` is the ONE place
   * that knows which is which (CUR-12).
   *
   * The empty string is what goes on the row for such a courier. Not
   * null: `courier_pickup_requests.pickup_location_name` is NOT NULL,
   * and the honest value for "this courier does not schedule by
   * location" is "no location", which is what '' reads as on the
   * Pickups screen.
   */
  /**
   * The default courier, for a caller that named none.
   *
   * FAILS CLOSED. An unset or unreadable setting refuses by name rather
   * than picking one: this call ends with a real van being asked for at
   * a real building, and guessing which company to ask is not a
   * recoverable mistake — the wrong courier either refuses (noise) or
   * sends a van for parcels it is not carrying (cost, and a driver's
   * wasted morning). Every screen now sends the courier explicitly, so
   * this is reachable only by an API caller who omitted it.
   */
  private async defaultCourierCode(): Promise<string> {
    const row = await this.prisma.client.systemSetting
      .findUnique({
        where: { key: DEFAULT_COURIER_SETTING },
        select: { valueString: true },
      })
      .catch(() => null);
    const code = (row?.valueString ?? '').trim();
    if (code === '') {
      throw new BadRequestException({
        code: 'PICKUP_COURIER_REQUIRED',
        message: `No courier was given and ${DEFAULT_COURIER_SETTING} is not set, so there is nobody to ask for a van. Name the courier on the request.`,
      });
    }
    return code;
  }

  private async pickupLocationName(
    courierCode: string,
    courierAccountId: string | null,
  ): Promise<string> {
    if (courierAccountId !== null) {
      const account = await this.prisma.client.courierAccount.findUnique({
        where: { id: courierAccountId },
        select: { pickupLocationName: true },
      });
      const perAccount = (account?.pickupLocationName ?? '').trim();
      if (perAccount !== '') return perAccount;
    }
    const settingKey = pickupLocationSettingKey(courierCode);
    const row = await this.prisma.client.systemSetting.findUnique({
      where: { key: settingKey },
      select: { valueString: true },
    });
    const name = (row?.valueString ?? '').trim();
    if (name !== '') return name;

    // Nothing configured. Whether that MATTERS is the courier's own
    // question, asked of the dispatcher rather than answered here.
    if (!this.opsDispatch.pickupNeedsLocationName(courierCode)) return '';

    throw new BadRequestException({
      code: 'PICKUP_LOCATION_NOT_CONFIGURED',
      message: `No pickup location configured for ${courierCode}: the courier account has no pickup location name and system setting ${settingKey} is empty. It must match the warehouse name registered with ${courierCode} exactly.`,
    });
  }

  private async auditRaise(
    staffId: string | null,
    requestId: string,
    warehouseId: string,
    success: boolean,
    message: string | null,
    ctx: ClientInfoPayload,
  ): Promise<void> {
    await this.audit.log({
      // A NULL staffId means the runner fired this, not a person — the
      // same distinction the handover-scan gate and the dispatch handoff
      // already draw for an unattended action.
      actorType: staffId === null ? ActorType.SYSTEM : ActorType.STAFF,
      staffUserId: staffId,
      action: staffId === null ? 'courier.pickup.auto_requested' : 'courier.pickup.requested',
      entityType: 'courier_pickup_request',
      entityId: requestId,
      severity: 'MEDIUM',
      metadata: {
        warehouseId,
        success,
        courierMessage: message,
        ipAddress: ctx.ipAddress ?? null,
        userAgent: ctx.userAgent ?? null,
        requestId: ctx.requestId ?? null,
      },
    });
  }

  private toView(
    row: {
      id: string;
      courierCode: string;
      warehouseId: string;
      pickupLocationName: string;
      pickupDate: Date;
      pickupTime: string;
      expectedPackageCount: number;
      status: PickupRequestStatus;
      courierPickupId: string | null;
      courierMessage: string | null;
      createdAt: Date;
    },
    warehouseName: string | null,
  ): PickupRequestView {
    return {
      id: row.id,
      courierCode: row.courierCode,
      warehouseId: row.warehouseId,
      warehouseName,
      pickupLocationName: row.pickupLocationName,
      pickupDate: row.pickupDate.toISOString().slice(0, 10),
      pickupTime: row.pickupTime,
      expectedPackageCount: row.expectedPackageCount,
      status: row.status,
      courierPickupId: row.courierPickupId,
      courierMessage: row.courierMessage,
      createdAt: row.createdAt,
    };
  }
}

/** One issue per (courier, warehouse) — NOT per day: a location that is
 *  still unconfigured tomorrow is the same problem, not a new one. */
/** One open issue per courier account whose prepaid wallet is low. */
export function walletLowIssueKey(courierCode: string, accountId: string): string {
  return `courier-wallet-low:${courierCode}:${accountId}`;
}

/** `fn` over `items`, at most `limit` at once, results in input order. */
async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i] as T);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return out;
}

/** One open issue per (courier, warehouse) listing the parcels to rebook. */
export function parcelRebookIssueKey(courierCode: string, warehouseId: string): string {
  return `pickup-rebook:${courierCode}:${warehouseId}`;
}

/**
 * The parcels a per-parcel courier has not collected yet, as far as WE
 * know: an AWB within the last `WAITING_WINDOW_DAYS` days, and no pickup
 * scan from the courier.
 *
 * HANDED_TO_COURIER is in the set (2026-12-05). That status is OUR dock
 * scan, not the courier's — parcels were handed over on our side while
 * Shiprocket still showed them "Ready to ship" or "Out for pickup", and
 * dropping them from the set is exactly how they went unseen. Including
 * them is safe because each parcel's real status is read before anything
 * is booked: one the courier already has is skipped.
 */
function waitingForCourierWhere(): Prisma.ShipmentWhereInput {
  return {
    // A CANCELLED order's parcel is waiting for nobody (owner, 2026-12-06:
    // 27 never-collected Shiprocket orders cancelled — "why still
    // showing?"). Cancelling the order does not touch the shipment row,
    // so the order's own status decides: only an order that is still
    // meant to reach its customer counts. This also stops the hourly
    // check asking a courier to collect a cancelled order's box.
    orderShipments: {
      some: {
        order: {
          status: {
            in: [
              OrderStatus.CONFIRMED,
              OrderStatus.PENDING_PICK,
              OrderStatus.PICKED,
              OrderStatus.PACKED,
              OrderStatus.PENDING_DISPATCH,
              OrderStatus.DISPATCHED,
            ],
          },
        },
      },
    },
    status: {
      in: [ShipmentStatus.CREATED, ShipmentStatus.AWB_GENERATED, ShipmentStatus.HANDED_TO_COURIER],
    },
    OR: [
      { awbGeneratedAt: null },
      { awbGeneratedAt: { gte: new Date(Date.now() - WAITING_WINDOW_DAYS * 24 * 60 * 60 * 1000) } },
    ],
  };
}

export function autoPickupIssueKey(courierCode: string, warehouseId: string): string {
  return `auto-pickup:${courierCode}:${warehouseId}`;
}

/**
 * The day whose van a box packed at `now` should ask for, at the
 * warehouse's own clock (India-only, like every other calendar-day
 * boundary in this codebase): today while today's van time is still
 * ahead, otherwise tomorrow.
 */
export function pickupDateFor(pickupTime: string, now: Date): string {
  const tz = 'Asia/Kolkata';
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now);
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(now);
  // Compared as NUMBERS, so the setting may be `9:30` as well as `09:30`
  // (a string compare put "9:30" after "17:00" and asked for tomorrow's
  // van all morning).
  const van = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(pickupTime.trim());
  const [h, m, s] = clock.split(':').map(Number);
  const nowSeconds = (h ?? 0) * 3600 + (m ?? 0) * 60 + (s ?? 0);
  const vanSeconds =
    van === null
      ? null
      : Number(van[1] ?? 0) * 3600 + Number(van[2] ?? 0) * 60 + Number(van[3] ?? 0);
  if (vanSeconds === null ? clock < pickupTime : nowSeconds < vanSeconds) return today;
  const next = new Date(`${today}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

function errorCode(err: unknown): string | null {
  if (err instanceof HttpException) {
    const body = err.getResponse();
    if (typeof body === 'object' && body !== null && 'code' in body) {
      const code = (body as { code?: unknown }).code;
      if (typeof code === 'string') return code;
    }
  }
  return null;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** YYYY-MM-DD → a UTC midnight Date, which is how @db.Date round-trips. */

function parseDate(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestException({
      code: 'INVALID_PICKUP_DATE',
      message: 'pickupDate must be YYYY-MM-DD.',
    });
  }
  return new Date(`${value}T00:00:00.000Z`);
}

import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common';
import { ActorType, ShipmentStatus } from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../../auth-common/services/audit-log.service';
import type { ClientInfoPayload } from '../../../common/decorators/client-info.decorator';
import {
  DelhiveryEwaybillService,
  EWAYBILL_THRESHOLD_INR,
} from '../../courier-delhivery/services/delhivery-ewaybill.service';
import { type NdrAction } from '../../courier-delhivery/services/delhivery-ndr.service';
import { CourierNdrDispatchService } from './courier-ndr-dispatch.service';
import { CourierOpsDispatchService } from './courier-ops-dispatch.service';
import {
  ShipmentCourierContextService,
  type ShipmentCourierContext,
} from './shipment-courier-context.service';
import {
  courierActor,
  type CourierCredentialActor,
} from '../../courier-shared/services/courier-credential.service';

/** A cancel claim older than this is a crash mid-call and may be taken over. */
const CANCEL_CLAIM_STALE_MS = 5 * 60_000;

export interface ActionOutcome {
  readonly success: boolean;
  readonly awbNumber: string;
  readonly message: string | null;
}

/**
 * Shiprocket refuses an NDR action with no comment, and the comment is
 * read aloud to the field executive. Delhivery has no field for it, so
 * it costs nothing there and is recorded in our audit either way.
 * A per-action operator note is the obvious next step; until the UI
 * asks for one, saying what actually happened beats an empty string.
 */
const NDR_DEFAULT_COMMENT = 'Re-attempt requested by Skydrop operations';

export interface NdrOutcome extends ActionOutcome {
  /** Delhivery's async job id — the outcome is polled with it, not returned. */
  readonly uplId: string | null;
  readonly nslCode: string | null;
  readonly attemptCount: number;
}

/** What the courier was given for this parcel, to correct rather than retype. */
export interface CourierRecipient {
  readonly name: string;
  readonly phone: string;
  /** Exactly the text an address correction REPLACES at this courier. */
  readonly address: string;
  /** Sent beside the address and not replaced by a correction, if any. */
  readonly addressLine2: string | null;
  readonly city: string;
  readonly state: string;
  readonly pincode: string;
  /**
   * The newest correction the courier accepted. Its VALUES are not kept
   * (customer PII stays out of the audit trail), so the fields named here
   * may be newer at the courier than what this returns.
   */
  readonly corrected: { readonly at: Date; readonly fields: readonly string[] } | null;
}

export interface NdrReadiness {
  readonly eligible: boolean;
  readonly reason: string | null;
  readonly nslCode: string | null;
  readonly attemptCount: number;
}

/**
 * The physical-world courier actions, taken against one of OUR shipments.
 *
 * ── OPERATOR-TRIGGERED, NOT AUTOMATIC ────────────────────────────────
 * None of these fires off a lifecycle transition. That is deliberate:
 * every one has an effect out in the world that cannot be rolled back by
 * a database transaction — a cancel turns a moving parcel into a return,
 * an NDR re-attempt sends a van. The Delhivery wire contract is also not
 * yet validated against a real write (there is no sandbox on this
 * account), so a bug here spends real money rather than failing a test.
 *
 * Every one is therefore behind `DelhiveryWriteGuardService` (default
 * OFF, inside the adapter) AND behind an explicit operator action, and
 * every one writes an audit row naming who did it. When the contract has
 * been proven with a controlled parcel, automating the safe ones — an
 * NDR sweep after 21:00 IST, say — becomes a reasonable next step. Doing
 * it before then would be automating an unproven call.
 *
 * ── WE DO NOT MIRROR THE COURIER'S STATE ─────────────────────────────
 * A successful cancel does NOT transition our order. Delhivery's own
 * scans come back through the M10 webhook processor and move the order
 * through the state machine the same way every other status change
 * happens (ORD-3). Writing the transition here as well would give the
 * order two authorities that can disagree, and the webhook is the one
 * that reflects physical reality.
 */
@Injectable()
export class CourierShipmentActionService {
  private readonly logger = new Logger(CourierShipmentActionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly context: ShipmentCourierContextService,
    private readonly opsDispatch: CourierOpsDispatchService,
    private readonly ewaybill: DelhiveryEwaybillService,
    private readonly ndr: CourierNdrDispatchService,
  ) {}

  /**
   * The recipient as the courier was given it, for the correction form.
   *
   * `address` follows the edit, not the order — which lines a correction
   * replaces is the courier's rule, so the dispatcher answers it (CUR-12).
   */
  async currentRecipient(shipmentId: string): Promise<CourierRecipient> {
    const { destination: d, courierCode } = await this.requireAwb(shipmentId);
    const edits = await this.prisma.client.auditLog.findMany({
      where: {
        action: 'courier.shipment.edited',
        entityType: 'shipment',
        entityId: shipmentId,
      },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true, metadata: true },
    });
    const accepted = edits
      .map((e) => ({
        at: e.createdAt,
        meta: e.metadata as { success?: unknown; fieldsChanged?: unknown } | null,
      }))
      .filter((e) => e.meta?.success === true);
    // Every accepted correction counts: a later phone fix does not undo an
    // earlier address one.
    const fields = new Set(
      accepted.flatMap((e) =>
        Array.isArray(e.meta?.fieldsChanged) ? e.meta.fieldsChanged.map(String) : [],
      ),
    );
    return {
      ...this.opsDispatch.editableRecipient(courierCode, d),
      phone: d.phoneE164,
      city: d.city,
      state: d.stateProvince,
      pincode: d.postalCode,
      corrected: accepted[0] === undefined ? null : { at: accepted[0].at, fields: [...fields] },
    };
  }

  /**
   * Correct the destination on a live consignment.
   *
   * Delhivery accepts edits only in a narrow set of statuses and refuses
   * anything dispatched or terminal; that check lives in the adapter,
   * which knows the wire rules. What we add here is the audit trail —
   * "who changed this customer's address, and to what" is a question
   * that gets asked after a parcel goes missing.
   */
  async editDestination(
    staffId: string,
    shipmentId: string,
    changes: {
      name?: string;
      phone?: string;
      address?: string;
      productsDesc?: string;
    },
    ctx: ClientInfoPayload,
  ): Promise<ActionOutcome> {
    const shipment = await this.requireAwb(shipmentId);
    if (Object.values(changes).every((v) => v === undefined)) {
      throw new BadRequestException({
        code: 'NO_CHANGES_SUPPLIED',
        message: 'Supply at least one field to change.',
      });
    }

    const result = await this.opsDispatch.edit(
      {
        courierCode: shipment.courierCode,
        courierAccountId: shipment.courierAccountId,
        courierShipmentId: shipment.courierShipmentId,
        // Shiprocket's address endpoint keys on their ORDER id and
        // validates the whole shipping block, so both go through.
        courierOrderId: shipment.courierOrderId,
        currentDestination: shipment.destination,
        awbNumber: shipment.awbNumber,
        ...changes,
      },
      courierActor.operator(staffId),
    );

    await this.audit.log({
      actorType: ActorType.STAFF,
      staffUserId: staffId,
      action: 'courier.shipment.edited',
      entityType: 'shipment',
      entityId: shipment.shipmentId,
      severity: 'MEDIUM',
      metadata: {
        awbNumber: shipment.awbNumber,
        // Field NAMES only for the recipient block — the values are the
        // customer's PII and an audit row is not the place for it.
        fieldsChanged: Object.keys(changes).filter(
          (k) => changes[k as keyof typeof changes] !== undefined,
        ),
        success: result.success,
        courierMessage: result.message,
        ipAddress: ctx.ipAddress ?? null,
        userAgent: ctx.userAgent ?? null,
        requestId: ctx.requestId ?? null,
      },
    });

    return {
      success: result.success,
      awbNumber: shipment.awbNumber,
      message: result.message,
    };
  }

  /**
   * Ask the courier to stop carrying this parcel.
   *
   * Worth being plain about what this does NOT do: a parcel already
   * moving does not vanish, it becomes a return and comes back to us.
   * The order is untouched here — Delhivery's RTO scans drive it through
   * the state machine via the webhook processor, which is the only
   * authority on where a parcel physically is.
   */
  /**
   * Cancel a moving parcel, turning it into a return.
   *
   * Takes an ACTOR rather than a staff id because a seller may now do
   * this to their own parcel without an operator in the loop (CUR-10's
   * seller amendment). The audit row has to say which: "we decided to
   * return this" and "the seller decided to return this" are different
   * facts, and only one of them is ours to answer for when the customer
   * rings to ask why their parcel turned around. The live-write guard
   * is unchanged and still applies — it sits inside the dispatcher, so
   * it does not care who asked.
   */
  /**
   * ── A VOIDED SHIPMENT'S WAYBILL ──────────────────────────────────────
   * Cancelling an order voids its shipment locally, but a waybill booked
   * at confirmation (CUR-2b) stays live with the courier: they charged it
   * at booking and credit it back only when it is cancelled with THEM.
   * So this is the one courier action a voided shipment still accepts —
   * same permission, same live-write guard (inside the dispatcher), same
   * audit, and the reply moves no order (CUR-11). Never fired from the
   * cancel transition itself (CUR-10): an operator does it, prompted by
   * `OrderAttentionService`'s live-waybill issue.
   *
   * A successful reply is STAMPED on `shipments.courier_cancelled_at` —
   * on every shipment, not only voided ones, because it is true either
   * way — and that stamp is what tells the sweep done from not done. A
   * voided shipment already stamped is refused rather than re-sent.
   */
  async cancelWithCourier(
    actor: CourierCredentialActor,
    shipmentId: string,
    reason: string,
    ctx: ClientInfoPayload,
  ): Promise<ActionOutcome> {
    const shipment = await this.requireAwb(shipmentId, { allowVoided: true });

    // A stub answers "cancelled" without calling anyone, and the stamp
    // below would then record a cancellation the courier never saw — the
    // waybill stays live and charged while the sweep reads it as closed.
    if (await this.opsDispatch.isStubbedInProduction(shipment.courierCode)) {
      throw new BadRequestException({
        code: 'COURIER_STUBBED',
        message: `${shipment.courierCode} is not connected to its live API here, so a cancel would reach nobody. Cancel it in the courier's own portal, then record it with "Mark cancelled outside Skydrop".`,
      });
    }

    // CLAIM before calling (the read-then-write lesson): the stamp is
    // guarded, but the courier call is not, so two operators clicking at
    // once both reached the courier. A guarded updateMany on the in-flight
    // marker lets exactly one through; a stale claim (a crash mid-call) is
    // taken over after five minutes.
    const claimedAt = new Date();
    const claim = await this.prisma.client.shipment.updateMany({
      where: {
        id: shipment.shipmentId,
        ...(shipment.voided ? { courierCancelledAt: null } : {}),
        OR: [
          { courierCancelStartedAt: null },
          { courierCancelStartedAt: { lt: new Date(claimedAt.getTime() - CANCEL_CLAIM_STALE_MS) } },
        ],
      },
      data: { courierCancelStartedAt: claimedAt },
    });
    if (claim.count === 0) {
      throw new ConflictException({
        code: 'WAYBILL_CANCEL_IN_PROGRESS',
        message:
          'Somebody is cancelling this waybill with the courier right now (or it was just cancelled). Reload to see how it ended.',
      });
    }

    let result: Awaited<ReturnType<CourierOpsDispatchService['cancel']>>;
    try {
      result = await this.opsDispatch.cancel(
        shipment.courierCode,
        shipment.courierAccountId,
        shipment.awbNumber,
        actor,
      );
    } catch (err) {
      await this.releaseCancelClaim(shipment.shipmentId, claimedAt);
      throw err;
    }

    // The courier's acceptance is the fact; our stamp records it. A
    // failed stamp after an accepted cancel is logged loudly rather than
    // thrown: the courier call already happened and the audit row below
    // must still be written. The sweep will keep asking about it, which
    // is the visible failure (the silent one would be losing the audit).
    let recorded = false;
    if (result.success) {
      try {
        await this.prisma.client.shipment.updateMany({
          where: { id: shipment.shipmentId, courierCancelledAt: null },
          data: { courierCancelledAt: new Date(), courierCancelStartedAt: null },
        });
        recorded = true;
      } catch (err) {
        this.logger.error(
          {
            shipmentId: shipment.shipmentId,
            awbNumber: shipment.awbNumber,
            err: err instanceof Error ? err.message : String(err),
          },
          'Courier accepted the cancellation but it could not be recorded on the shipment',
        );
      }
    }

    // Whatever happened, the call is over — free the claim (a no-op when
    // the stamp above already cleared it).
    await this.releaseCancelClaim(shipment.shipmentId, claimedAt);

    const isStaff = actor.type === ActorType.STAFF;
    await this.audit.log({
      actorType: actor.type,
      // Exactly one of these is set. The columns are FK'd to different
      // tables, so putting a seller id in staffUserId does not mislabel
      // a row — it fails the insert, and AuditLogService swallows that,
      // which would lose the record of a real courier call.
      staffUserId: isStaff ? (actor.id ?? null) : null,
      sellerId: actor.type === ActorType.SELLER ? (actor.id ?? null) : null,
      action: 'courier.shipment.cancelled',
      entityType: 'shipment',
      entityId: shipment.shipmentId,
      // HIGH: a cancel on a moving parcel turns it into a return, which
      // costs a return leg and reaches the customer.
      severity: 'HIGH',
      metadata: {
        awbNumber: shipment.awbNumber,
        reason,
        // A voided shipment is a cancelled order's waybill being closed
        // out, not a moving parcel being turned round.
        voidedShipment: shipment.voided,
        orderId: shipment.orderId,
        courierCode: shipment.courierCode,
        success: result.success,
        courierCancelRecorded: recorded,
        courierMessage: result.message,
        ipAddress: ctx.ipAddress ?? null,
        userAgent: ctx.userAgent ?? null,
        requestId: ctx.requestId ?? null,
      },
    });

    return {
      success: result.success,
      awbNumber: shipment.awbNumber,
      message: result.message,
    };
  }

  /**
   * Record that a voided shipment's waybill was cancelled with the courier
   * OUTSIDE Skydrop — in their own portal, or by phone.
   *
   * Without this such a waybill could not be recorded at all: resolving its
   * LIVE_WAYBILL issue by hand only re-raised it the next hour, because the
   * sweep reads `courier_cancelled_at` and nothing had stamped it. This
   * stamps it WITHOUT calling the courier, and says so: audited HIGH as its
   * own action, so "how many cancellations did we take on somebody's word"
   * is answerable by filtering. Voided shipments only — that is the only
   * place the stamp is a fact anything reads.
   */
  async recordCancelledOutside(
    staffId: string,
    shipmentId: string,
    reason: string,
    ctx: ClientInfoPayload,
  ): Promise<ActionOutcome> {
    const shipment = await this.requireAwb(shipmentId, { allowVoided: true });
    if (!shipment.voided) {
      throw new BadRequestException({
        code: 'NOT_A_VOIDED_SHIPMENT',
        message:
          'Only a shipment voided with its cancelled order can be recorded as cancelled outside Skydrop. A live parcel is cancelled with the courier from here.',
      });
    }
    const stamped = await this.prisma.client.shipment.updateMany({
      where: { id: shipment.shipmentId, courierCancelledAt: null },
      data: { courierCancelledAt: new Date() },
    });
    if (stamped.count === 0) {
      throw new ConflictException({
        code: 'WAYBILL_ALREADY_CANCELLED',
        message: 'This waybill is already recorded as cancelled with the courier.',
      });
    }
    await this.audit.log({
      actorType: ActorType.STAFF,
      staffUserId: staffId,
      action: 'courier.shipment.cancel_recorded_outside',
      entityType: 'shipment',
      entityId: shipment.shipmentId,
      // HIGH: this closes out a live-waybill charge on an operator's word.
      severity: 'HIGH',
      metadata: {
        awbNumber: shipment.awbNumber,
        orderId: shipment.orderId,
        courierCode: shipment.courierCode,
        reason,
        courierCalled: false,
        note: 'Recorded as cancelled with the courier outside Skydrop — the courier was NOT called.',
        ipAddress: ctx.ipAddress ?? null,
        userAgent: ctx.userAgent ?? null,
        requestId: ctx.requestId ?? null,
      },
    });
    return {
      success: true,
      awbNumber: shipment.awbNumber,
      message:
        'Recorded as cancelled with the courier outside Skydrop. The courier was not called.',
    };
  }

  /** Free a cancel claim this call holds. Best-effort: a stuck claim goes
   *  stale after five minutes anyway. */
  private async releaseCancelClaim(shipmentId: string, claimedAt: Date): Promise<void> {
    try {
      await this.prisma.client.shipment.updateMany({
        where: { id: shipmentId, courierCancelStartedAt: claimedAt },
        data: { courierCancelStartedAt: null },
      });
    } catch (err) {
      this.logger.warn(
        { shipmentId, err: err instanceof Error ? err.message : String(err) },
        'Could not release a courier-cancel claim; it goes stale in five minutes',
      );
    }
  }

  /** Whether Indian law requires an e-way bill for this parcel's value. */
  async ewaybillRequirement(shipmentId: string): Promise<{
    readonly required: boolean;
    readonly declaredValueInr: string;
    readonly thresholdInr: number;
  }> {
    const shipment = await this.context.resolve(shipmentId);
    return {
      required: this.ewaybill.requiresEwaybill(Number(shipment.declaredValueInr)),
      declaredValueInr: shipment.declaredValueInr,
      thresholdInr: EWAYBILL_THRESHOLD_INR,
    };
  }

  /**
   * Attach the e-way bill number to a consignment.
   *
   * Above ₹50 000 this is a legal requirement, not a courier preference:
   * without it the goods can be detained in transit and penalised. We
   * accept the number below the threshold too — the operator may know
   * something the declared value does not say.
   *
   * ── IT GOES THROUGH THE DISPATCHER (CUR-12) ──────────────────────
   * This called Delhivery's e-way bill endpoint directly, with no
   * courier branch. A Shiprocket or manual parcel's number was
   * therefore sent to DELHIVERY, under a waybill Delhivery never
   * issued — a live write against the wrong carrier, and our audit row
   * recorded it as a success. The routing now lives in
   * `CourierOpsDispatchService.attachEwaybill`, which refuses a courier
   * with no support BY NAME; the audit row, the operator attribution
   * and the shipment lookup stay here, written once, as with every
   * other action on this class.
   */
  async attachEwaybill(
    staffId: string,
    shipmentId: string,
    input: { invoiceNumber: string; ewaybillNumber: string },
    ctx: ClientInfoPayload,
  ): Promise<ActionOutcome> {
    const shipment = await this.requireAwb(shipmentId);

    const result = await this.opsDispatch.attachEwaybill(
      {
        courierCode: shipment.courierCode,
        awbNumber: shipment.awbNumber,
        invoiceNumber: input.invoiceNumber,
        ewaybillNumber: input.ewaybillNumber,
      },
      courierActor.operator(staffId),
    );

    await this.audit.log({
      actorType: ActorType.STAFF,
      staffUserId: staffId,
      action: 'courier.shipment.ewaybill_attached',
      entityType: 'shipment',
      entityId: shipment.shipmentId,
      severity: 'MEDIUM',
      metadata: {
        // WHICH courier was asked. Without it the row cannot answer
        // "did we send this to the carrier that holds the parcel", which
        // is the exact question the missing branch above got wrong.
        courierCode: shipment.courierCode,
        awbNumber: shipment.awbNumber,
        invoiceNumber: input.invoiceNumber,
        ewaybillNumber: input.ewaybillNumber,
        declaredValueInr: shipment.declaredValueInr,
        success: result.success,
        courierMessage: result.message,
        ipAddress: ctx.ipAddress ?? null,
        userAgent: ctx.userAgent ?? null,
        requestId: ctx.requestId ?? null,
      },
    });

    return {
      success: result.success,
      awbNumber: shipment.awbNumber,
      message: result.message,
    };
  }

  /**
   * Can this failed delivery be re-attempted?
   *
   * Answered locally, from the NSL code the webhook processor kept and
   * the attempt count. Surfacing this BEFORE the operator clicks is the
   * whole point: Delhivery refuses an ineligible request, and a refusal
   * the operator has to decode from a raw courier message is worse than
   * a button that explains why it is disabled.
   */
  async ndrReadiness(shipmentId: string, action: NdrAction): Promise<NdrReadiness> {
    const shipment = await this.context.resolve(shipmentId);
    const { nslCode: attemptNsl, attemptCount } = await this.latestAttempt(shipmentId);
    // The SHIPMENT's current NSL wins. Delhivery's rule is written about
    // "the current NSL code for the shipment", and the attempt row holds
    // whatever was true when that attempt was recorded — a historical
    // snapshot, which is the wrong question and, until the shipment-level
    // read existed, was always null anyway.
    const nslCode = shipment.currentNslCode ?? attemptNsl;

    if (shipment.awbNumber === null) {
      return {
        eligible: false,
        reason: 'This shipment has no AWB, so the courier has nothing to re-attempt.',
        nslCode,
        attemptCount,
      };
    }

    const verdict = this.ndr.checkEligibility({
      courierCode: shipment.courierCode,
      courierAccountId: shipment.courierAccountId,
      awbNumber: shipment.awbNumber,
      action,
      currentNslCode: nslCode,
      attemptCount,
      comment: NDR_DEFAULT_COMMENT,
    });
    return { ...verdict, nslCode, attemptCount };
  }

  /**
   * Ask for a re-attempt (or a reverse-pickup reschedule).
   *
   * Returns a UPL id, NOT an outcome — Delhivery decides asynchronously.
   * Reporting this as "re-attempt booked" would tell a seller their
   * parcel is being retried when it may yet be refused, so the message
   * says what actually happened.
   *
   * Delhivery advises firing these after 21:00 IST, once the day's
   * failed parcels are physically back at the facility. We do not
   * enforce that — an operator acting on a specific customer call at
   * 3pm has a reason we should not override — but it is why a nightly
   * sweep is the better long-term shape.
   */
  async takeNdrAction(
    staffId: string,
    shipmentId: string,
    action: NdrAction,
    ctx: ClientInfoPayload,
  ): Promise<NdrOutcome> {
    const shipment = await this.requireAwb(shipmentId);
    const { nslCode, attemptCount } = await this.latestAttempt(shipmentId);

    const result = await this.ndr.takeAction(
      {
        courierCode: shipment.courierCode,
        courierAccountId: shipment.courierAccountId,
        awbNumber: shipment.awbNumber,
        action,
        currentNslCode: nslCode,
        attemptCount,
        comment: NDR_DEFAULT_COMMENT,
      },
      courierActor.operator(staffId),
    );

    await this.audit.log({
      actorType: ActorType.STAFF,
      staffUserId: staffId,
      action: 'courier.shipment.ndr_action',
      entityType: 'shipment',
      entityId: shipment.shipmentId,
      severity: 'MEDIUM',
      metadata: {
        awbNumber: shipment.awbNumber,
        ndrAction: action,
        courierCode: shipment.courierCode,
        nslCode,
        attemptCount,
        uplId: result.uplId,
        success: result.success,
        courierMessage: result.message,
        ipAddress: ctx.ipAddress ?? null,
        userAgent: ctx.userAgent ?? null,
        requestId: ctx.requestId ?? null,
      },
    });

    return {
      success: result.success,
      awbNumber: shipment.awbNumber,
      message: result.message,
      uplId: result.uplId,
      nslCode,
      attemptCount,
    };
  }

  // `ndrStatus` was REMOVED (2026-08-06). It wrapped
  // DelhiveryNdrService.checkStatus — which IS the UPL status poll — and
  // had no caller: no controller, no service, nothing. NdrUplPollerService
  // now owns UPL polling on a schedule and persists each outcome onto
  // ndr_action_requests, so an operator reads the stored result rather
  // than spending a rate-limited call to re-ask Delhivery. Keeping the
  // operator-facing duplicate would have left two paths to one answer,
  // one live and one dead, and the next person would pick whichever they
  // found first.

  // ── internal ────────────────────────────────────────────────────────

  private async requireAwb(
    shipmentId: string,
    opts: { readonly allowVoided?: boolean } = {},
  ): Promise<{
    shipmentId: string;
    awbNumber: string;
    /** Voided with its order (status CANCELLED). Only the cancel admits one. */
    voided: boolean;
    orderId: string | null;
    declaredValueInr: string;
    // Who actually has the parcel — required now that a second courier
    // exists and the two are addressed differently.
    courierCode: string;
    courierAccountId: string | null;
    courierShipmentId: string | null;
    // Shiprocket's address endpoint keys on their ORDER id, and
    // validates the whole shipping block rather than a patch — so both
    // the id and the current destination have to travel with the edit.
    courierOrderId: string | null;
    destination: ShipmentCourierContext['destination'];
  }> {
    const allowVoided = opts.allowVoided === true;
    const shipment = await this.context.resolve(shipmentId, { includeVoided: allowVoided });
    if (shipment.awbNumber === null) {
      throw new BadRequestException({
        code: 'SHIPMENT_HAS_NO_AWB',
        message: 'This shipment has no AWB, so there is nothing at the courier to act on.',
      });
    }
    if (shipment.isManualCourier) {
      throw new BadRequestException({
        code: 'MANUAL_COURIER_SHIPMENT',
        message:
          'This parcel was placed manually with a non-integrated courier. Arrange the change directly with them.',
      });
    }
    const voided = shipment.status === ShipmentStatus.CANCELLED;
    if (voided && !allowVoided) {
      throw new BadRequestException({
        code: 'SHIPMENT_CANCELLED',
        message:
          'This shipment was voided when its order was cancelled. The only courier action left on it is cancelling its waybill.',
      });
    }
    if (voided && shipment.courierCancelledAt !== null) {
      throw new BadRequestException({
        code: 'WAYBILL_ALREADY_CANCELLED',
        message: `This waybill was already cancelled with the courier on ${shipment.courierCancelledAt.toISOString().slice(0, 16).replace('T', ' ')} UTC.`,
      });
    }
    return {
      shipmentId: shipment.shipmentId,
      awbNumber: shipment.awbNumber,
      voided,
      orderId: shipment.orderId,
      courierCode: shipment.courierCode,
      courierAccountId: shipment.courierAccountId,
      courierShipmentId: shipment.courierShipmentId,
      courierOrderId: shipment.courierOrderId,
      destination: shipment.destination,
      declaredValueInr: shipment.declaredValueInr,
    };
  }

  /**
   * The current failure reason and how many attempts have been made.
   *
   * `attemptNumber` is the authority rather than a row count: the column
   * is assigned under an advisory lock at write time (M10), so it stays
   * correct even if a row were ever removed.
   */
  private async latestAttempt(
    shipmentId: string,
  ): Promise<{ nslCode: string | null; attemptCount: number }> {
    const latest = await this.prisma.client.deliveryAttempt.findFirst({
      where: { shipmentId },
      orderBy: { attemptNumber: 'desc' },
      select: { courierNslCode: true, attemptNumber: true },
    });
    return {
      nslCode: latest?.courierNslCode ?? null,
      attemptCount: latest?.attemptNumber ?? 0,
    };
  }
}

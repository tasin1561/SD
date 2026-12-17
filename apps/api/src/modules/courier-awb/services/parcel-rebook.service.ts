import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ActorType, OrderStatus, ShipmentStatus, SupersedeReason } from '@skydrop/db';
import { REDRIVE_MIN_BALANCE_INR } from './awb-wallet-redrive.service';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../../auth-common/services/audit-log.service';
import type { ClientInfoPayload } from '../../../common/decorators/client-info.decorator';
import { courierActor } from '../../courier-shared/services/courier-credential.service';
import type { CourierOption } from '../../courier-shared/services/courier-option-selection.service';
import { CourierOpsDispatchService } from '../../courier-ops/services/courier-ops-dispatch.service';
import { CourierPickupService } from '../../courier-ops/services/courier-pickup.service';
import { CourierShipmentActionService } from '../../courier-ops/services/courier-shipment-action.service';
import { AwbGenerationService } from './awb-generation.service';
import { AwbSupersedeService } from './awb-supersede.service';
import { CourierChoiceService } from './courier-choice.service';

/**
 * Orders whose parcel can still be rebooked: the goods are with us, or
 * handed over on OUR side only. From IN_TRANSIT on, the courier has it.
 */
const REBOOKABLE_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set([
  OrderStatus.CONFIRMED,
  OrderStatus.PENDING_PICK,
  OrderStatus.PICKED,
  OrderStatus.PACKED,
  OrderStatus.PENDING_DISPATCH,
  OrderStatus.DISPATCHED,
]);

/** The goods are packed (stock already left at the closing pack scan). */
const PAST_PACK_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set([
  OrderStatus.PACKED,
  OrderStatus.PENDING_DISPATCH,
  OrderStatus.DISPATCHED,
]);

const REBOOKABLE_SHIPMENT_STATUSES: ReadonlySet<ShipmentStatus> = new Set([
  ShipmentStatus.CREATED,
  ShipmentStatus.AWB_GENERATED,
  ShipmentStatus.HANDED_TO_COURIER,
]);

export interface RebookPreview {
  readonly shipmentId: string;
  readonly orderNumber: string | null;
  readonly awbNumber: string | null;
  readonly codAmountInr: string | null;
  readonly courierStatus: string | null;
  readonly canRebook: boolean;
  /** Why not, in words a person can act on. Null when it can. */
  readonly refusal: string | null;
  /** The carriers quoted for the lane now, cheapest first. */
  readonly options: readonly CourierOption[];
}

export interface RebookResult {
  readonly oldShipmentId: string;
  readonly newShipmentId: string;
  readonly newShipmentNumber: string;
  readonly awbNumber: string | null;
  /** GENERATED, or why the new booking did not finish. */
  readonly booking: string;
  readonly bookingMessage: string | null;
  /** The automatic pickup's outcome for the new parcel. */
  readonly pickup: string | null;
}

/**
 * ONE TAP: cancel a stuck parcel at the courier, book it again, print
 * the new label, book its pickup (owner, 2026-12-05).
 *
 * Shiprocket parcels sat cancelled, in pickup exception or "out for
 * pickup" for days, and the only way out was their panel: cancel, create
 * the order again (the COD amount is fixed at creation), assign a
 * courier, request a pickup, print a label. Each of those is already a
 * step Skydrop knows how to do; this strings them together:
 *
 *   1. read the parcel's real status at the courier — refuse if it is
 *      unreadable, or the courier already HAS it (cancelling a moving
 *      parcel turns it into a return);
 *   2. cancel the waybill with the courier (`cancelWithCourier`, its
 *      claim, guard and audit) — or record it, when the courier already
 *      cancelled it (Shiprocket auto-cancels after ten days);
 *   3. retire the parcel record and make a replacement (`supersede`,
 *      MANUAL_REPLACEMENT — history kept, the goods stay picked and packed);
 *   4. book the replacement (`generateForShipment`) with the carrier the
 *      person picked, so the COD amount goes out the way it is now built;
 *   5. book its pickup (`raiseIfDue`).
 *
 * RESUMABLE. Every step is idempotent or skipped once done, so a rebook
 * that stopped half way (the new booking refused, say) is finished by
 * asking again — on the old parcel or on its replacement.
 *
 * Per-parcel couriers only (Shiprocket): a Delhivery waybill is not
 * stranded this way, and rebooking one is a different conversation.
 */
@Injectable()
export class ParcelRebookService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly opsDispatch: CourierOpsDispatchService,
    private readonly actions: CourierShipmentActionService,
    private readonly supersede: AwbSupersedeService,
    private readonly awb: AwbGenerationService,
    private readonly pickups: CourierPickupService,
    private readonly choice: CourierChoiceService,
  ) {}

  async preview(shipmentId: string): Promise<RebookPreview> {
    const s = await this.load(shipmentId);
    const order = s.orderShipments[0]?.order ?? null;
    const base = {
      shipmentId: s.id,
      orderNumber: order?.orderNumber ?? null,
      awbNumber: s.awbNumber,
      codAmountInr: s.codAmountInr === null ? null : s.codAmountInr.toFixed(2),
    };
    let courierStatus: string | null = null;
    let refusal = this.staticRefusal(s) ?? (await this.walletRefusal(s));
    if (refusal === null && s.awbNumber !== null) {
      const read = await this.readStatus(s);
      courierStatus = read?.label ?? null;
      refusal = this.statusRefusal(read);
    }
    const options = refusal === null ? await this.quote(s) : [];
    return { ...base, courierStatus, canRebook: refusal === null, refusal, options };
  }

  async rebook(input: {
    readonly shipmentId: string;
    readonly courierCompanyId: number | null;
    readonly staffId: string;
    readonly ctx: ClientInfoPayload;
  }): Promise<RebookResult> {
    const s = await this.load(input.shipmentId);
    const refuse = (code: string, message: string): never => {
      throw new ConflictException({ code, message });
    };
    const fixed = this.staticRefusal(s);
    if (fixed !== null) refuse('REBOOK_REFUSED', fixed);
    // BEFORE anything is cancelled (2026-12-17): five parcels lost their
    // waybill to a rebook whose new booking the empty wallet then
    // refused, leaving them with no waybill at all.
    const wallet = await this.walletRefusal(s);
    if (wallet !== null) refuse('REBOOK_WALLET_TOO_LOW', wallet);

    // ── A replacement whose booking did not finish: book it, nothing else.
    let replacementId: string;
    let replacementNumber: string;
    if (s.awbNumber === null) {
      replacementId = s.id;
      replacementNumber = s.shipmentNumber;
    } else {
      const read = await this.readStatus(s);
      const statusRefusal = this.statusRefusal(read);
      if (statusRefusal !== null) refuse('REBOOK_REFUSED', statusRefusal);

      // ── 2. The old waybill, closed at the courier.
      if (s.courierCancelledAt === null) {
        if (/CANCEL/i.test(read?.label ?? '')) {
          // They already cancelled it (their ten-day auto-cancel, or a
          // person in their panel). Recorded, not re-sent.
          await this.prisma.client.shipment.updateMany({
            where: { id: s.id, courierCancelledAt: null },
            data: { courierCancelledAt: new Date() },
          });
        } else {
          const cancelled = await this.actions.cancelWithCourier(
            courierActor.operator(input.staffId),
            s.id,
            'Rebooked: the courier was not going to collect this parcel',
            input.ctx,
          );
          if (!cancelled.success) {
            refuse(
              'COURIER_CANCEL_REFUSED',
              `${s.courierCode} would not cancel ${s.awbNumber}${cancelled.message === null ? '' : `: ${cancelled.message}`}. ` +
                'Nothing else was changed. If it is out for pickup, wait for the attempt or ask them to cancel it, then try again.',
            );
          }
        }
      }

      // ── 3. A replacement parcel record (idempotent: an already
      //       superseded parcel returns its existing replacement).
      const replaced = await this.supersede.supersede(s.id, SupersedeReason.MANUAL_REPLACEMENT, {
        type: ActorType.STAFF,
        id: input.staffId,
      });
      replacementId = replaced.newShipmentId;
      replacementNumber = replaced.newShipmentNumber;
    }

    // The replacement books under the same account, with the carrier the
    // person picked (generateForShipment honours a stamped choice before
    // any policy — CUR-17).
    //
    // BACK THROUGH THE FLOOR (owner, 2026-12-06: "send them to print and
    // pack station again, as we need to do the same printing, packing,
    // handover and all again"). When the old box was already PACKED, the
    // replacement leaves here unpacked and unprinted, so it shows up at
    // Printing (new label), then at the Pack station's re-label list
    // (`RelabelService` — stamps the pack, moves NO stock: the goods left
    // inventory at the first pack and are still in that box), then at
    // Handover. Supersede copies the pack stamp because the goods ARE
    // packed; clearing it is what puts the parcel back on those lists.
    const pastPack = PAST_PACK_ORDER_STATUSES.has(
      s.orderShipments[0]?.order.status ?? OrderStatus.CONFIRMED,
    );
    await this.prisma.client.shipment.update({
      where: { id: replacementId },
      data: {
        ...(pastPack
          ? {
              packCompletedAt: null,
              packedByStaffId: null,
              labelPrintedAt: null,
              labelPrintedByStaffId: null,
            }
          : {}),
        ...(s.courierAccountId !== null ? { courierAccountId: s.courierAccountId } : {}),
        ...(input.courierCompanyId !== null
          ? {
              chosenCourierCompanyId: input.courierCompanyId,
              courierChosenByStaffId: input.staffId,
              courierChosenAt: new Date(),
            }
          : {}),
      },
    });

    // ── 4. Book it.
    const outcome = await this.awb.generateForShipment(replacementId, {
      type: ActorType.STAFF,
      id: input.staffId,
    });
    let awbNumber: string | null = null;
    let bookingMessage: string | null = null;
    switch (outcome.status) {
      case 'GENERATED':
      case 'ALREADY_HAS_AWB':
      case 'GENERATED_AWB_LABEL_PENDING':
        awbNumber = outcome.awbNumber;
        if (outcome.status === 'GENERATED_AWB_LABEL_PENDING') bookingMessage = outcome.errorMessage;
        break;
      case 'AWAITING_COURIER_CHOICE':
        bookingMessage = 'Pick a carrier for the new booking and try again.';
        break;
      case 'FAILED':
        bookingMessage =
          outcome.errorMessage ?? outcome.errorCode ?? 'the courier refused the booking';
        break;
    }

    // ── 5. Its pickup.
    let pickup: string | null = null;
    if (awbNumber !== null) {
      const fresh = await this.prisma.client.shipment.findUnique({
        where: { id: replacementId },
        select: { courierCode: true, courierAccountId: true, originWarehouseId: true },
      });
      if (fresh !== null) {
        const r = await this.pickups.raiseIfDue({
          warehouseId: fresh.originWarehouseId,
          courierCode: fresh.courierCode,
          courierAccountId: fresh.courierAccountId,
          triggeredByShipmentId: replacementId,
        });
        pickup = r.reason;
      }
    }

    await this.audit.log({
      actorType: ActorType.STAFF,
      staffUserId: input.staffId,
      action: 'courier.parcel.rebooked',
      entityType: 'shipment',
      entityId: replacementId,
      // HIGH: a cancelled waybill and a new one, and money on both.
      severity: 'HIGH',
      metadata: {
        oldShipmentId: s.id,
        oldAwbNumber: s.awbNumber,
        newAwbNumber: awbNumber,
        courierCompanyId: input.courierCompanyId,
        booking: outcome.status,
        bookingMessage,
        pickup,
        ipAddress: input.ctx.ipAddress ?? null,
        userAgent: input.ctx.userAgent ?? null,
        requestId: input.ctx.requestId ?? null,
      },
    });

    return {
      oldShipmentId: s.id,
      newShipmentId: replacementId,
      newShipmentNumber: replacementNumber,
      awbNumber,
      booking: outcome.status,
      bookingMessage,
      pickup,
    };
  }

  // ── internal ────────────────────────────────────────────────────────

  private async load(shipmentId: string) {
    const s = await this.prisma.client.shipment.findUnique({
      where: { id: shipmentId },
      select: {
        id: true,
        shipmentNumber: true,
        courierCode: true,
        courierAccountId: true,
        courierShipmentId: true,
        awbNumber: true,
        status: true,
        supersededAt: true,
        supersedesShipmentId: true,
        courierCancelledAt: true,
        codAmountInr: true,
        destPostalCode: true,
        totalWeightGrams: true,
        deletedAt: true,
        orderShipments: {
          orderBy: { shipmentSequence: 'asc' },
          take: 1,
          select: { order: { select: { orderNumber: true, status: true } } },
        },
      },
    });
    if (s === null || s.deletedAt !== null) {
      throw new NotFoundException({ code: 'SHIPMENT_NOT_FOUND', message: 'Parcel not found' });
    }
    return s;
  }

  /** Refusals that need no courier call. */
  private staticRefusal(s: Awaited<ReturnType<ParcelRebookService['load']>>): string | null {
    if (!this.opsDispatch.pickupSchedulesPerParcel(s.courierCode)) {
      return `Rebooking here is for Shiprocket parcels; this one is with ${s.courierCode}.`;
    }
    if (s.supersededAt !== null) {
      return 'This parcel record was already replaced — rebook the replacement instead.';
    }
    if (!REBOOKABLE_SHIPMENT_STATUSES.has(s.status)) {
      return `The parcel is ${s.status}: the courier already has it, or it is closed.`;
    }
    const order = s.orderShipments[0]?.order ?? null;
    if (order === null) return 'This parcel is not attached to an order.';
    if (!REBOOKABLE_ORDER_STATUSES.has(order.status)) {
      return `The order is ${order.status}; only an order that has not left with the courier can be rebooked.`;
    }
    if (s.awbNumber === null && s.supersedesShipmentId === null) {
      return 'This parcel has no waybill yet — it books through the normal AWB path, not a rebook.';
    }
    return null;
  }

  /**
   * A rebook CANCELS the old waybill and then books a new one, and a
   * prepaid courier with an empty wallet refuses the new one. So the
   * wallet is read first, and below what a booking costs nothing is
   * touched (owner, 2026-12-17). An unreadable balance or a courier with
   * no wallet is no reason to refuse: the booking itself is the judge.
   */
  private async walletRefusal(
    s: Awaited<ReturnType<ParcelRebookService['load']>>,
  ): Promise<string | null> {
    if (s.courierAccountId === null) return null;
    const balance = await this.opsDispatch
      .readWalletBalance(s.courierCode, s.courierAccountId)
      .catch(() => null);
    if (balance === null || balance >= REDRIVE_MIN_BALANCE_INR) return null;
    return (
      `The ${s.courierCode} wallet has ₹${balance.toFixed(2)}, too little for a new booking. ` +
      'Top it up first and record it on the courier wallet screen; nothing was changed, the old waybill is still live.'
    );
  }

  private async readStatus(
    s: Awaited<ReturnType<ParcelRebookService['load']>>,
  ): Promise<{ label: string | null; standing: string } | null> {
    if (s.courierShipmentId === null || s.courierAccountId === null) return null;
    return this.opsDispatch
      .readParcelStatus(s.courierCode, s.courierAccountId, s.courierShipmentId)
      .catch(() => null);
  }

  /** Refusals that depend on what the courier says now. */
  private statusRefusal(read: { label: string | null; standing: string } | null): string | null {
    if (read === null || read.label === null || read.standing === 'UNKNOWN') {
      return 'The courier’s status for this parcel could not be read, so it is not safe to cancel it from here. Check it in their panel, or try again in a minute.';
    }
    if (read.standing === 'COLLECTED') {
      return `The courier already has this parcel (${read.label}). Cancelling now would turn it into a return.`;
    }
    return null;
  }

  /** The carriers for the lane now, cheapest first. Empty when it cannot be quoted. */
  private async quote(
    s: Awaited<ReturnType<ParcelRebookService['load']>>,
  ): Promise<CourierOption[]> {
    if (s.courierAccountId === null) return [];
    return this.choice.quoteCarriers({
      courierCode: s.courierCode,
      courierAccountId: s.courierAccountId,
      deliveryPincode: s.destPostalCode,
      weightGrams: s.totalWeightGrams,
      isCod: s.codAmountInr !== null,
    });
  }
}

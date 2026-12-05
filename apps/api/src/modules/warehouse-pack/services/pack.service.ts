import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  PackBoxStatus,
  ActorType,
  OrderStatus,
  ShipmentStatus,
  StockUnitStatus,
} from '@skydrop/db';
import { parcelLabel } from '../../../common/text/parcel-label';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../../auth-common/services/audit-log.service';
import { OrderReadService } from '../../order/services/order-read.service';
import { OrderWriteService } from '../../order/services/order-write.service';
import { ManifestService } from '../../warehouse-manifest/services/manifest.service';
import { StockUnitService } from '../../inventory-shared/stock-unit.service';
import { CourierPickupService } from '../../courier-ops/services/courier-pickup.service';
import type { ClientContext } from '../../seller-auth/seller-auth.service';

export interface CompletePackResult {
  shipmentId: string;
  orderId: string;
  status: OrderStatus;
  packCompletedAt: Date;
  manifestId: string | null;
  manifestNumber: string | null;
  /** R4 — serialized units moved PICKED → PACKED (0 for a parcel with no
   *  strict-mode lines). */
  unitsScanned: number;
  /** true ⇒ idempotent no-op (shipment already PACKED + stamped). */
  alreadyComplete: boolean;
}

/**
 * Module 8 — pack execution (commit 9). The packer completes a parcel:
 * atomic stamp → PICKED→PACKED → auto-attach to DRAFT manifest (WMS-7).
 *
 * ── SAGA DISCIPLINE (mirrors PickExecutionService.complete) ───────────
 *  1. OPERATIONAL stamp FIRST — atomic guarded UPDATE on
 *     (status=CREATED, pack_completed_at IS NULL): sets packCompletedAt
 *     + packedByStaffId. Count=0 → 409 PACK_NOT_AVAILABLE (idempotent on
 *     retry). This is the race-resolution point (commit-9 design:
 *     pull is claim-free; complete IS the claim).
 *  2. AUTHORITATIVE transition LAST — transitionStatus PICKED→PACKED
 *     (expectedFrom PICKED), its own tx (matrix side-effect: NONE).
 *  3. POST-COMMIT auto-attach (WMS-7) — ManifestService.attachShipment
 *     (find-or-create the DRAFT manifest for the shipment's
 *     courier+warehouse, attach the shipment). Best-effort: a failure
 *     is logged, NEVER thrown upstream — the shipment is correctly
 *     PACKED, manifest assignment is an independent operational step
 *     the supervisor can retry/reassign (mirrors INV-5 / CC-6 post-commit
 *     discipline). attachShipment is idempotent (alreadyAttached
 *     no-op on retry).
 *
 * Idempotency: an already-PACKED + stamped shipment short-circuits at
 * the top with `alreadyComplete:true` + current manifest snapshot.
 */
@Injectable()
export class PackService {
  private readonly logger = new Logger(PackService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly orders: OrderReadService,
    private readonly orderWrite: OrderWriteService,
    private readonly manifests: ManifestService,
    private readonly units: StockUnitService,
    private readonly pickups: CourierPickupService,
  ) {}

  async complete(
    shipmentId: string,
    staffId: string,
    ctx?: ClientContext,
    /**
     * R4 — every serial in the box, re-scanned at the pack bench. Required
     * when the parcel carries strict-mode units; the scanned set must
     * match the parcel's PICKED units EXACTLY (a count check alone would
     * pass a swapped unit). Ignored for an all-NORMAL parcel.
     */
    scannedSerials?: readonly string[],
    /**
     * A supervisor forcing a parcel through WITHOUT the box scan, with
     * their reason. Reaches here only from the separate
     * `force-complete` endpoint, which carries its own permission — see
     * the verification gate below.
     */
    unverifiedOverrideReason?: string,
  ): Promise<CompletePackResult> {
    const shipment = await this.prisma.client.shipment.findFirst({
      where: { id: shipmentId, deletedAt: null },
      select: {
        id: true,
        shipmentNumber: true,
        status: true,
        packCompletedAt: true,
        manifestId: true,
        manifest: { select: { manifestNumber: true } },
        courierCode: true,
        isManualCourier: true,
        courierAccountId: true,
        originWarehouseId: true,
        orderShipments: {
          select: { orderId: true, order: { select: { sellerId: true } } },
          orderBy: { shipmentSequence: 'asc' },
          take: 1,
        },
      },
    });
    if (!shipment) {
      throw new NotFoundException({
        code: 'SHIPMENT_NOT_FOUND',
        message: `Shipment ${shipmentId} not found`,
      });
    }
    if (shipment.status !== ShipmentStatus.CREATED) {
      throw new ConflictException({
        code: 'SHIPMENT_NOT_PACKABLE',
        message: `Shipment is ${shipment.status}; pack operations require CREATED`,
      });
    }
    const orderId = shipment.orderShipments[0]?.orderId;
    if (orderId === undefined) {
      throw new NotFoundException({
        code: 'ORDER_SHIPMENT_MISSING',
        message: `Shipment ${shipmentId} has no OrderShipment junction`,
      });
    }
    const order = await this.orders.getById(orderId);
    if (!order) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: `Order ${orderId} for shipment ${shipmentId} not found`,
      });
    }

    // Idempotent short-circuit: already PACKED + stamped.
    if (order.status === OrderStatus.PACKED && shipment.packCompletedAt !== null) {
      return {
        shipmentId,
        orderId,
        status: OrderStatus.PACKED,
        packCompletedAt: shipment.packCompletedAt,
        manifestId: shipment.manifestId,
        manifestNumber: shipment.manifest?.manifestNumber ?? null,
        unitsScanned: 0,
        alreadyComplete: true,
      };
    }
    if (order.status !== OrderStatus.PICKED) {
      throw new ConflictException({
        code: 'ORDER_NOT_PACKABLE',
        message: `Order is ${order.status}; pack complete requires PICKED`,
      });
    }

    // ── THE VERIFICATION GATE (2026-09-04) ─────────────────────────────
    //
    // A parcel is packed by scanning its contents into a box (PACK-1):
    // open with the label, scan each product in, close with the label.
    // Completing WITHOUT that says a box was checked when nothing was,
    // and the record afterwards cannot tell the two apart.
    //
    // The gate is the CLOSED BOX itself rather than a setting, because
    // it is the evidence the scan happened. It costs the real flows
    // nothing: `PackBoxService.close` closes the box before calling
    // here, and the STRICT-mode resume — where close refused with
    // UNIT_SCAN_REQUIRED and the operator returns with the serials —
    // also has a closed box behind it.
    //
    // What it stops is the naked API call. Every parcel packed in
    // production so far went that way (7 packed, 0 pack_boxes), which
    // is how a bench built to verify contents ended up never running.
    //
    // The escape hatch is a SUPERVISOR forcing it through with a reason
    // — the label printer is broken, the barcode is damaged, the goods
    // predate labelling. Deliberately a separate endpoint carrying its
    // own permission, so a packer cannot self-authorise, and audited
    // HIGH so "how often are we bypassing this" is answerable.
    if (unverifiedOverrideReason === undefined) {
      const closedBox = await this.prisma.client.packBox.findFirst({
        where: { shipmentId, status: PackBoxStatus.CLOSED },
        select: { id: true },
      });
      if (closedBox === null) {
        throw new ConflictException({
          code: 'PACK_VERIFICATION_REQUIRED',
          message:
            'Pack this parcel at the bench: scan the shipping label to open a box, scan each ' +
            'product into it, then scan the label again to close. A supervisor can force it ' +
            'through if the label cannot be scanned.',
        });
      }
    }

    // R4 — the strict gate runs BEFORE the operational stamp, on purpose:
    // a mis-scanned box must not consume the pack claim. Whether strict
    // applies is decided by the parcel itself (does it carry PICKED
    // units?), not by re-resolving modes — the pick gate already did that
    // and the units are the durable evidence.
    const pickedUnits = await this.units.countForShipment(shipmentId, StockUnitStatus.PICKED);
    let unitsScanned = 0;
    if (pickedUnits > 0) {
      const sellerId = shipment.orderShipments[0]?.order.sellerId;
      if (sellerId === undefined) {
        throw new NotFoundException({
          code: 'ORDER_SHIPMENT_MISSING',
          message: `Shipment ${shipmentId} has no OrderShipment junction`,
        });
      }
      const serials = (scannedSerials ?? []).filter((s) => s.trim().length > 0);
      if (serials.length === 0) {
        throw new ConflictException({
          code: 'UNIT_SCAN_REQUIRED',
          message: `This parcel carries ${pickedUnits} serialized unit(s); scan every one at pack`,
        });
      }
      unitsScanned = await this.prisma.client.$transaction((tx) =>
        this.units.scanUnitsForShipment(tx, {
          sellerId,
          shipmentId,
          serials,
          fromStatus: StockUnitStatus.PICKED,
          toStatus: StockUnitStatus.PACKED,
          gate: 'PACK',
          actorType: ActorType.STAFF,
          actorId: staffId,
        }),
      );
    }

    const now = new Date();
    // 1. OPERATIONAL stamp + race resolution.
    const stamped = await this.prisma.client.shipment.updateMany({
      where: {
        id: shipmentId,
        status: ShipmentStatus.CREATED,
        packCompletedAt: null,
      },
      data: { packCompletedAt: now, packedByStaffId: staffId },
    });
    if (stamped.count !== 1) {
      throw new ConflictException({
        code: 'PACK_NOT_AVAILABLE',
        message: 'Shipment was already packed by another packer (or no longer packable)',
      });
    }

    // 2. AUTHORITATIVE transition.
    await this.orderWrite.transitionStatus({
      orderId,
      to: OrderStatus.PACKED,
      actor: { type: ActorType.STAFF, id: staffId },
      expectedFrom: OrderStatus.PICKED,
      reason: `Pack completed on parcel ${parcelLabel(shipment)}`,
      ...(ctx !== undefined ? { ctx } : {}),
    });

    await this.audit.log({
      actorType: ActorType.STAFF,
      actorId: staffId,
      // A forced pack is a DIFFERENT action, not the same one with a
      // flag: "how often did somebody pack a parcel nobody scanned"
      // has to be answerable by filtering, and a boolean buried in
      // metadata is not something anybody filters on.
      action:
        unverifiedOverrideReason === undefined
          ? 'warehouse_pack.completed'
          : 'warehouse_pack.completed_unverified',
      entityType: 'shipment',
      entityId: shipmentId,
      severity: unverifiedOverrideReason === undefined ? 'LOW' : 'HIGH',
      metadata: {
        orderId,
        unitsScanned,
        ...(unverifiedOverrideReason === undefined
          ? {}
          : { overrideReason: unverifiedOverrideReason }),
        ipAddress: ctx?.ipAddress ?? null,
        userAgent: ctx?.userAgent ?? null,
        requestId: ctx?.requestId ?? null,
      },
    });

    // 3. POST-COMMIT: RELEASE THE BOX A FORCED PACK LEFT OPEN.
    //
    // `complete` never touches `pack_boxes` — the box is opened and
    // closed by `PackBoxService`, and on the real path `close` has
    // already closed it before calling here. The FORCED path has not:
    // the supervisor opened a box, found nothing on the goods to scan,
    // and pressed through. That box stayed OPEN, and the partial unique
    // `one open box per packer` then refused their very NEXT scan with
    // "Close or cancel your open box before starting another" — while
    // the bench had already cleared the box off the screen, so there was
    // nothing left to close or cancel. The parcel was PACKED by then, so
    // closing it properly was not possible either: the supervisor was
    // locked out of the bench until the abandonment sweep reclaimed it.
    //
    // CANCELLED and not CLOSED, deliberately. A CLOSED box is the LBL-4
    // evidence that the contents WERE scanned — it is the exact row the
    // verification gate above reads — so recording one here would mint
    // the proof this path exists to go without, and a later ordinary
    // complete on the same parcel would sail through the gate on it.
    // Cancelled is also simply true: nothing was verified.
    //
    // Guarded on OPEN, scoped to this parcel, and best-effort — the pack
    // is the durable fact and the five-minute sweep is the backstop, so
    // a failure here must not undo a parcel that is already packed.
    if (unverifiedOverrideReason !== undefined) {
      try {
        const released = await this.prisma.client.packBox.updateMany({
          where: { shipmentId, status: PackBoxStatus.OPEN },
          data: {
            status: PackBoxStatus.CANCELLED,
            cancelledAt: now,
            cancelReason: 'Packed without scanning; the box was never verified',
          },
        });
        if (released.count > 0) {
          await this.audit.log({
            actorType: ActorType.STAFF,
            actorId: staffId,
            action: 'pack_box.released_unverified',
            entityType: 'shipment',
            entityId: shipmentId,
            severity: 'LOW',
            metadata: { orderId, boxes: released.count },
          });
        }
      } catch (err) {
        this.logger.warn(
          { shipmentId, orderId, err: (err as Error).message },
          'Could not release the open box after a forced pack — the abandonment sweep will',
        );
      }
    }

    // 4. POST-COMMIT auto-attach (WMS-7). Best-effort + idempotent.
    let manifestId: string | null = null;
    let manifestNumber: string | null = null;
    try {
      const attached = await this.manifests.attachShipment(
        shipmentId,
        { type: ActorType.STAFF, id: staffId },
        ctx,
      );
      manifestId = attached.manifestId;
      manifestNumber = attached.manifestNumber;
    } catch (err) {
      this.logger.warn(
        { shipmentId, orderId, err: (err as Error).message },
        'Pack-complete auto-attach to DRAFT manifest failed — supervisor can retry/reassign',
      );
    }

    // 5. POST-COMMIT auto-pickup (CUR-10 per-category switch, default
    // OFF). Best-effort, independent of whether the manifest attach
    // above succeeded — a van is asked for because a parcel is ready to
    // leave the building, not because of which paperwork it landed on.
    // A manual courier has no account to ask, so it is skipped entirely
    // rather than reaching `raiseIfDue`, which would just report
    // NO_ADAPTER for the same reason.
    //
    // Every box packed in production since the switch went on was a
    // MANUAL parcel (2026-09-12), so this has never once reached the
    // courier — and `raiseIfDue` now raises a system issue for every
    // outcome that leaves a box without a van. The line below is for
    // whoever is reading the log beside it.
    //
    // A courier that books per PARCEL (Shiprocket) is booked the moment
    // its AWB arrives (owner, 2026-12-05), not here: asking again at pack
    // time would be refused as "already scheduled" and raise a false
    // no-van alarm. Delhivery's one-van-a-day still has pack as backstop.
    if (!shipment.isManualCourier && !this.pickups.booksPickupWithAwb(shipment.courierCode)) {
      try {
        const outcome = await this.pickups.raiseIfDue({
          warehouseId: shipment.originWarehouseId,
          courierCode: shipment.courierCode,
          courierAccountId: shipment.courierAccountId,
          triggeredByShipmentId: shipmentId,
        });
        if (!outcome.fired && outcome.reason !== 'ALREADY_REQUESTED_TODAY') {
          this.logger.log(
            { shipmentId, orderId, reason: outcome.reason, detail: outcome.detail ?? null },
            'Pack-complete auto-pickup: no van requested',
          );
        }
      } catch (err) {
        this.logger.warn(
          { shipmentId, orderId, err: (err as Error).message },
          'Pack-complete auto-pickup check failed — the Pickups screen still covers this warehouse',
        );
      }
    }

    return {
      shipmentId,
      orderId,
      status: OrderStatus.PACKED,
      packCompletedAt: now,
      manifestId,
      manifestNumber,
      unitsScanned,
      alreadyComplete: false,
    };
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { ShipmentStatus } from '@skydrop/db';

import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { courierActor } from '../../courier-shared/services/courier-credential.service';
import { CourierOpsDispatchService } from './courier-ops-dispatch.service';
import { CourierShipmentActionService } from './courier-shipment-action.service';

/** `false` turns the automatic cancel off; an absent row leaves it ON (owner, 2026-12-18). */
export const AUTO_CANCEL_SETTING_KEY = 'courier.auto_cancel_voided_waybills';

/** How long after the void before the waybill is cancelled — lets an undo land first. */
export const AUTO_CANCEL_GRACE_MS = 10 * 60_000;

/** Waybills per run, so one sweep never floods a courier. */
export const AUTO_CANCEL_BATCH = 30;

const JOB = 'voided-waybill-cancel';

/**
 * A shipment with any of these stamped has been in the courier's hands by
 * the COURIER's own account. `pickedUpByCourierAt` is not here: it is OUR
 * dock handover scan, and Shiprocket parcels handed over at the dock were
 * often never collected (pickup exception) — see `courierSaysNotCollected`.
 */
export const NEVER_SCANNED = {
  firstScanAt: null,
  courierPickedUpAt: null,
  outForDeliveryAt: null,
  deliveredAt: null,
  rtoInitiatedAt: null,
} as const;
const REASON = 'Order cancelled — waybill closed automatically';

export interface VoidedWaybillSweepResult {
  readonly enabled: boolean;
  readonly cancelled: number;
  readonly failed: number;
  readonly skipped: number;
}

/**
 * A cancelled order's waybill is cancelled with the courier AUTOMATICALLY
 * (owner, 2026-12-18: "cancelling should auto cancel").
 *
 * A waybill is booked and charged at confirmation (CUR-2b). Cancelling the
 * order voids the shipment here but told the courier nothing, so the
 * charge stayed on the courier account until a person opened each order
 * and cancelled it by hand — 10 such Shiprocket waybills were waiting on
 * 18 Dec while the wallet sat at ₹0.
 *
 * ── ONLY WHEN NOTHING SAYS THE COURIER HAS THE PARCEL ─────────────────
 * A cancel on a parcel the courier already carries is not a refund, it is
 * a return. A voided shipment is USUALLY one that never left us, but not
 * always: SD-2026-26-000535 was handed over on 5 Dec (our dock scan) and
 * cancelled by an admin on 6 Dec. So a waybill is cancelled automatically
 * only when
 *   1. our records hold no courier scan at all (no first scan, pickup,
 *      out-for-delivery, delivery or RTO stamp), AND
 *   2. where the courier can tell us where the parcel is (Shiprocket),
 *      its live status is READ and says not collected — an unreadable
 *      status is not good enough.
 * Anything else stays on the live-waybill issue for a person.
 *
 * It goes through `CourierShipmentActionService.cancelWithCourier` — the
 * same claim, the same live-write guard and kill switch inside the
 * dispatcher, the same HIGH audit row (actor SYSTEM, trigger RUNNER), the
 * same `courier_cancelled_at` stamp that clears the issue. It moves no
 * order (CUR-11). CUR-10 amendment #5 records the decision.
 */
@Injectable()
export class VoidedWaybillCancelService {
  private readonly logger = new Logger(VoidedWaybillCancelService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly actions: CourierShipmentActionService,
    private readonly opsDispatch: CourierOpsDispatchService,
  ) {}

  async sweep(now: Date = new Date()): Promise<VoidedWaybillSweepResult> {
    if (!(await this.enabled())) {
      return { enabled: false, cancelled: 0, failed: 0, skipped: 0 };
    }

    const cutoff = new Date(now.getTime() - AUTO_CANCEL_GRACE_MS);
    const rows = await this.prisma.client.shipment.findMany({
      where: {
        status: ShipmentStatus.CANCELLED,
        awbNumber: { not: null },
        isManualCourier: false,
        courierCancelledAt: null,
        // Aged from the void. Some voided shipments carry no `deletedAt`
        // (the live-waybill issue reads `updatedAt` for those too), and
        // requiring one skipped all ten waiting on 18 Dec.
        OR: [{ deletedAt: { lte: cutoff } }, { deletedAt: null, updatedAt: { lte: cutoff } }],
        // No sign the courier ever had it (see the class comment).
        ...NEVER_SCANNED,
      },
      select: {
        id: true,
        awbNumber: true,
        courierCode: true,
        courierAccountId: true,
        courierShipmentId: true,
        pickedUpByCourierAt: true,
      },
      orderBy: { updatedAt: 'asc' },
      take: AUTO_CANCEL_BATCH,
    });

    let cancelled = 0;
    let failed = 0;
    let skipped = 0;
    for (const s of rows) {
      if (!(await this.courierSaysNotCollected(s))) {
        skipped += 1;
        this.logger.warn(
          { shipmentId: s.id, awbNumber: s.awbNumber },
          'Voided waybill not cancelled automatically: the courier has it or its status is unreadable',
        );
        continue;
      }
      try {
        const out = await this.actions.cancelWithCourier(
          courierActor.runner(JOB, s.id),
          s.id,
          REASON,
          { ipAddress: null, userAgent: null, requestId: null },
        );
        if (out.success) cancelled += 1;
        else failed += 1;
      } catch (err) {
        // Stubbed courier, a claim in progress, the live-write guard
        // saying no, a courier refusal: the live-waybill issue stays open
        // for a person, and the next run tries again.
        failed += 1;
        this.logger.warn(
          {
            shipmentId: s.id,
            awbNumber: s.awbNumber,
            err: err instanceof Error ? err.message : String(err),
          },
          'Automatic waybill cancel did not go through',
        );
      }
    }
    if (rows.length > 0) {
      this.logger.log(
        { cancelled, failed, skipped, considered: rows.length },
        'Voided waybills swept',
      );
    }
    return { enabled: true, cancelled, failed, skipped };
  }

  private async enabled(): Promise<boolean> {
    const row = await this.prisma.client.systemSetting.findUnique({
      where: { key: AUTO_CANCEL_SETTING_KEY },
      select: { valueBoolean: true },
    });
    return row?.valueBoolean !== false;
  }

  /**
   * For a courier that reports a parcel's status, true only on a READ
   * status that is not collected. For one that does not (Delhivery: its
   * scans reach us by webhook and are already in the query), true only if
   * the parcel never left our dock either — a handed-over parcel with no
   * way to ask the courier is left for a person.
   */
  private async courierSaysNotCollected(s: {
    courierCode: string;
    courierAccountId: string | null;
    courierShipmentId: string | null;
    pickedUpByCourierAt: Date | null;
  }): Promise<boolean> {
    // Nothing to ask the courier with: leave it for a person.
    if (s.courierAccountId === null || s.courierShipmentId === null) return false;
    let read: Awaited<ReturnType<CourierOpsDispatchService['readParcelStatus']>>;
    try {
      read = await this.opsDispatch.readParcelStatus(
        s.courierCode,
        s.courierAccountId,
        s.courierShipmentId,
      );
    } catch {
      return false;
    }
    if (read === null) return s.pickedUpByCourierAt === null;
    return read.standing !== 'COLLECTED' && read.standing !== 'UNKNOWN';
  }
}

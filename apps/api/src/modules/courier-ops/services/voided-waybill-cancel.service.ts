import { Injectable, Logger } from '@nestjs/common';
import { ShipmentStatus, SystemIssueKind, SystemIssueSeverity } from '@skydrop/db';

import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { courierActor } from '../../courier-shared/services/courier-credential.service';
import { SystemIssueService } from '../../system-issues/services/system-issue.service';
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

/** ONE issue naming every waybill the sweep could not close, and why. */
export const AUTO_CANCEL_ISSUE_KEY = 'voided-waybill-auto-cancel';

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
    private readonly issues: SystemIssueService,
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
    const notClosed: string[] = [];
    for (const s of rows) {
      const verdict = await this.courierSaysNotCollected(s);
      if (verdict !== null) {
        skipped += 1;
        notClosed.push(`• ${s.awbNumber ?? s.id} (${s.courierCode}) — skipped: ${verdict}`);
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
        else {
          failed += 1;
          notClosed.push(
            `• ${s.awbNumber ?? s.id} (${s.courierCode}) — courier refused: ${out.message ?? 'no reason given'}`,
          );
        }
      } catch (err) {
        // Stubbed courier, a claim in progress, the live-write guard
        // saying no, a courier refusal: the live-waybill issue stays open
        // for a person, and the next run tries again.
        failed += 1;
        notClosed.push(
          `• ${s.awbNumber ?? s.id} (${s.courierCode}) — not sent: ${err instanceof Error ? err.message : String(err)}`,
        );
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
    // Live waybills on cancelled orders the query above leaves out because
    // the courier has scanned them: named too, so the board says why.
    const scanned = await this.prisma.client.shipment.findMany({
      where: {
        status: ShipmentStatus.CANCELLED,
        awbNumber: { not: null },
        isManualCourier: false,
        courierCancelledAt: null,
        NOT: NEVER_SCANNED,
      },
      select: { id: true, awbNumber: true, courierCode: true },
      take: AUTO_CANCEL_BATCH,
    });
    for (const x of scanned) {
      notClosed.push(
        `• ${x.awbNumber ?? x.id} (${x.courierCode}) — skipped: the courier has scanned it`,
      );
    }

    await this.report(notClosed, cancelled);
    return { enabled: true, cancelled, failed, skipped };
  }

  /** Say on the board what could not be closed, so nobody has to read logs. */
  private async report(notClosed: readonly string[], cancelled: number): Promise<void> {
    try {
      if (notClosed.length === 0) {
        await this.issues.resolveByKey(
          AUTO_CANCEL_ISSUE_KEY,
          'Every waybill on a cancelled order was closed with its courier.',
        );
        return;
      }
      await this.issues.raise({
        kind: SystemIssueKind.LIVE_WAYBILL,
        severity: SystemIssueSeverity.MEDIUM,
        title: `${notClosed.length} waybill(s) on cancelled orders could not be cancelled automatically`,
        detail:
          `The automatic cancel closed ${cancelled} this run; these it left alone:\n` +
          `${notClosed.join('\n')}\n\n` +
          'A skipped one may already be with the courier (a cancel would make it a return): ' +
          'check its status in the courier panel before cancelling it by hand from the order. ' +
          'This list is restated every 10 minutes and clears itself when it is empty.',
        source: 'VoidedWaybillCancelService',
        dedupeKey: AUTO_CANCEL_ISSUE_KEY,
        metadata: { notClosed: [...notClosed], cancelled },
      });
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Could not report the automatic waybill cancel',
      );
    }
  }

  private async enabled(): Promise<boolean> {
    const row = await this.prisma.client.systemSetting.findUnique({
      where: { key: AUTO_CANCEL_SETTING_KEY },
      select: { valueBoolean: true },
    });
    return row?.valueBoolean !== false;
  }

  /**
   * Null when the waybill may be cancelled, otherwise why not. For a
   * courier that reports a parcel's status, only a READ status that is not
   * collected passes. For one that does not (Delhivery: its scans reach us
   * by webhook and are already in the query), only a parcel that never
   * left our dock passes — a handed-over one with no way to ask is left
   * for a person.
   */
  private async courierSaysNotCollected(s: {
    courierCode: string;
    courierAccountId: string | null;
    courierShipmentId: string | null;
    pickedUpByCourierAt: Date | null;
  }): Promise<string | null> {
    if (s.courierAccountId === null || s.courierShipmentId === null) {
      return 'no courier account or courier shipment id recorded';
    }
    let read: Awaited<ReturnType<CourierOpsDispatchService['readParcelStatus']>>;
    try {
      read = await this.opsDispatch.readParcelStatus(
        s.courierCode,
        s.courierAccountId,
        s.courierShipmentId,
      );
    } catch {
      return 'the courier status could not be read';
    }
    if (read === null) {
      return s.pickedUpByCourierAt === null
        ? null
        : 'handed over at our dock and this courier cannot be asked where it is';
    }
    if (read.standing === 'COLLECTED')
      return `the courier says ${read.label ?? 'it has the parcel'}`;
    if (read.standing === 'UNKNOWN') return 'the courier status could not be read';
    return null;
  }
}

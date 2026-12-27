import { ConflictException, Injectable, Logger } from '@nestjs/common';
import {
  ActorType,
  OrderStatus,
  ShipmentStatus,
  StockUnitStatus,
  SystemIssueKind,
} from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../../auth-common/services/audit-log.service';
import { OrderWriteService } from '../../order/services/order-write.service';
import { SystemIssueService } from '../../system-issues/services/system-issue.service';
import type { ScanMappingDecision } from '../../tracking-events/services/tracking-status-mapping.service';
import { catchUpSteps } from '../catch-up-steps';

/**
 * The switch. OFF until the owner has seen what turning it on does to
 * stock and billing (owner, 2026-12-27: "show the totals before the
 * one-off run"). Scans are recorded either way — only the order steps
 * wait on it.
 */
export const CATCH_UP_SETTING = 'courier.catch_up_skipped_steps';

export interface CatchUpInput {
  readonly orderId: string;
  readonly shipmentId: string;
  /** The order's status as the caller last read it. */
  readonly current: OrderStatus;
  readonly decision: ScanMappingDecision;
  /** When the courier scanned it — the moment it was demonstrably theirs. */
  readonly scanAt: Date;
  /** "delhivery poll", "shiprocket webhook", "one-off catch-up" — for the record. */
  readonly via: string;
}

/**
 * Walks the order steps a courier scan skipped, so the scan can land.
 *
 * See `catchUpSteps` for when and why. This is the writing half, and it
 * owns no rule of its own about stock or money:
 *
 *   - every step is `OrderWriteService.transitionStatus` (ORD-3), with
 *     `expectedFrom` so a racing scan or bench is refused, not trampled;
 *   - PICKED → PACKED is the matrix edge that carries DISPATCH_STOCK
 *     (Model C), so the stock leaves the shelf exactly as a pack does;
 *   - DELIVERED, when the caller lands it, reaches the money through the
 *     one lifecycle path (WAL-8). Nothing here touches a wallet.
 *
 * It never throws. A courier scan is recorded and processed whatever
 * happens here; a walk that fails part-way stops where it got to,
 * returns the status the order is really at, and raises an issue naming
 * the order. The caller's own guard then decides about the scan.
 */
@Injectable()
export class CourierCatchUpService {
  private readonly logger = new Logger(CourierCatchUpService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly orderWrite: OrderWriteService,
    private readonly audit: AuditLogService,
    private readonly issues: SystemIssueService,
  ) {}

  async isEnabled(): Promise<boolean> {
    try {
      const row = await this.prisma.client.systemSetting.findUnique({
        where: { key: CATCH_UP_SETTING },
        select: { valueBoolean: true },
      });
      return row?.valueBoolean === true;
    } catch {
      return false;
    }
  }

  /** Turns the automatic catch-up on (the one-off run does this). */
  async enable(staffId: string): Promise<void> {
    await this.prisma.client.systemSetting.upsert({
      where: { key: CATCH_UP_SETTING },
      create: {
        key: CATCH_UP_SETTING,
        category: 'courier',
        displayName: 'Catch orders up from courier scans',
        valueType: 'BOOLEAN',
        valueBoolean: true,
        description:
          'When a courier scan shows a parcel left with them but the order is still at Picked, ' +
          'Packed or an earlier road step, walk the order through the skipped steps.',
        lastEditedByStaffId: staffId,
        lastEditedAt: new Date(),
      },
      update: { valueBoolean: true, lastEditedByStaffId: staffId, lastEditedAt: new Date() },
    });
    await this.audit.log({
      actorType: ActorType.STAFF,
      actorId: staffId,
      action: 'courier.catch_up_enabled',
      entityType: 'system_setting',
      entityId: CATCH_UP_SETTING,
      severity: 'HIGH',
      metadata: {},
    });
  }

  /**
   * Walk the skipped steps; return the order's status afterwards.
   * Returns `input.current` untouched when there is nothing to walk, no
   * honest path, or the switch is off.
   */
  async bringForward(input: CatchUpInput, opts?: { force?: boolean }): Promise<OrderStatus> {
    const { decision } = input;
    if (decision.kind !== 'TRANSITION' && decision.kind !== 'DELIVERY_ATTEMPT') {
      return input.current;
    }
    const steps = catchUpSteps(
      input.current,
      decision.targetOrderStatus,
      decision.allowedFromOrderStatuses,
    );
    if (steps === null || steps.length === 0) return input.current;
    if (opts?.force !== true && !(await this.isEnabled())) return input.current;

    // Serialised units are re-scanned at the pack bench (R4) so the box
    // provably holds the units that were picked. Nobody scanned this box,
    // so a parcel carrying them is a person's job.
    if (steps.includes(OrderStatus.PACKED) && (await this.hasPickedUnits(input.shipmentId))) {
      await this.raise(
        input,
        'carries serial-numbered units, which are only packed by scanning each one at the pack bench',
      );
      return input.current;
    }

    let at = input.current;
    try {
      for (const to of steps) {
        await this.orderWrite.transitionStatus({
          orderId: input.orderId,
          to,
          expectedFrom: at,
          actor: { type: ActorType.SYSTEM },
          reason:
            `Caught up from a courier scan (${input.via}): the courier had the parcel on ` +
            `${input.scanAt.toISOString()}, so it had left us`,
        });
        at = to;
        await this.afterStep(input, to);
      }
    } catch (err) {
      const real = await this.currentStatus(input.orderId);
      if (!(err instanceof ConflictException)) {
        this.logger.warn(
          { orderId: input.orderId, at, err: err instanceof Error ? err.message : String(err) },
          'Courier catch-up stopped part-way',
        );
        await this.raise(input, `stopped at ${real ?? at}: ${errorText(err)}`);
      }
      return real ?? at;
    }

    await this.audit.log({
      actorType: ActorType.SYSTEM,
      action: 'order.courier_catch_up',
      entityType: 'order',
      entityId: input.orderId,
      severity: 'MEDIUM',
      metadata: {
        from: input.current,
        steps,
        scanTarget: decision.targetOrderStatus,
        scanAt: input.scanAt.toISOString(),
        via: input.via,
        shipmentId: input.shipmentId,
      },
    });
    return at;
  }

  /** The shipment row follows each step — best-effort, as at the bench. */
  private async afterStep(input: CatchUpInput, to: OrderStatus): Promise<void> {
    try {
      if (to === OrderStatus.PACKED) {
        // Nobody packed it here, so no staff id: the null is the truth.
        await this.prisma.client.shipment.updateMany({
          where: { id: input.shipmentId, packCompletedAt: null },
          data: { packCompletedAt: input.scanAt },
        });
      }
      if (to === OrderStatus.DISPATCHED) {
        // HANDED_TO_COURIER is what carriage checks read (WAL-8,
        // `SHIPMENT_STATUSES_WITH_COURIER`). No handover SCAN is stamped,
        // because none happened.
        await this.prisma.client.shipment.update({
          where: { id: input.shipmentId },
          data: { status: ShipmentStatus.HANDED_TO_COURIER },
        });
        await this.prisma.client.shipment.updateMany({
          where: { id: input.shipmentId, pickedUpByCourierAt: null },
          data: { pickedUpByCourierAt: input.scanAt },
        });
      }
    } catch (e) {
      this.logger.warn(
        { shipmentId: input.shipmentId, to, err: errorText(e) },
        'Courier catch-up: the order moved but the shipment row did not follow',
      );
    }
  }

  private async hasPickedUnits(shipmentId: string): Promise<boolean> {
    const n = await this.prisma.client.stockUnit.count({
      where: { shipmentItem: { shipmentId }, status: StockUnitStatus.PICKED },
    });
    return n > 0;
  }

  private async currentStatus(orderId: string): Promise<OrderStatus | null> {
    const o = await this.prisma.client.order.findUnique({
      where: { id: orderId },
      select: { status: true },
    });
    return o?.status ?? null;
  }

  private async raise(input: CatchUpInput, why: string): Promise<void> {
    const o = await this.prisma.client.order.findUnique({
      where: { id: input.orderId },
      select: { orderNumber: true },
    });
    const name = o?.orderNumber ?? input.orderId;
    await this.issues.raise({
      kind: SystemIssueKind.TRACKING_STALLED,
      severity: 'HIGH',
      source: 'CourierCatchUpService',
      dedupeKey: `courier-catch-up:${input.orderId}`,
      title: `${name}: the courier has the parcel but the order could not catch up`,
      detail:
        `The courier scanned this parcel on ${input.scanAt.toISOString()}, so it left us, but ` +
        `the order is still behind and the skipped steps could not be walked: it ${why}. ` +
        `Move it on from the order page.`,
    });
  }
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

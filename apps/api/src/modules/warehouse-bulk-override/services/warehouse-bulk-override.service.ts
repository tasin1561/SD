import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { ActorType, PackBoxStatus, ShipmentStatus } from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../../auth-common/services/audit-log.service';
import { BulkRunnerService, type BulkResult } from '../../../common/bulk/bulk-runner.service';
import { ScanBlockService } from '../../system-issues/services/scan-block.service';
import { PackService } from '../../warehouse-pack/services/pack.service';
import { DispatchHandoffService } from '../../courier-dispatch/services/dispatch-handoff.service';
import type { ClientContext } from '../../seller-auth/seller-auth.service';

export interface WarehouseBulkItem {
  readonly shipmentId: string;
  readonly outcome: 'DONE' | 'SKIPPED' | 'FAILED';
  readonly code?: string;
  readonly message?: string;
}

export interface WarehouseBulkResponse {
  readonly action: 'pack' | 'handover';
  readonly results: readonly WarehouseBulkItem[];
  readonly done: number;
  readonly skipped: number;
  readonly failed: number;
  readonly replayed: boolean;
}

/**
 * SUPER-ADMIN bulk pack and bulk handover (owner, 2026-12-03).
 *
 * The owner's override of LBL-4 (contents scanned before pack) and of the
 * per-parcel handover scan, for the day a pile has to move and the bench
 * cannot keep up. It adds NO new way to pack or hand over: each parcel
 * runs the exact single-parcel path —
 *   pack     → the parcel-hold check, then `PackService.complete` with an
 *              override reason (the supervisor force-complete). Serial
 *              (strict-mode) parcels are refused there with
 *              UNIT_SCAN_REQUIRED, because nobody can say which unit left.
 *   handover → `DispatchHandoffService.recordHandoverScan`, which carries
 *              its own hold check, handover policy and order transition.
 * so stock, the manifest, pickups and order status move exactly as they
 * would at the bench. A refusal skips that parcel and the rest carry on.
 *
 * Super admin is checked against the person's ROLES (`isSuperAdmin`), not
 * a permission key: the owner asked for super admin only, and a key can
 * be granted to any role by whoever edits roles.
 */
@Injectable()
export class WarehouseBulkOverrideService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly bulk: BulkRunnerService,
    private readonly scanBlock: ScanBlockService,
    private readonly pack: PackService,
    private readonly handoff: DispatchHandoffService,
  ) {}

  /** Whether this person may see and use the two buttons. */
  async isSuperAdmin(staffId: string): Promise<boolean> {
    const hit = await this.prisma.client.staffUser.findFirst({
      where: {
        id: staffId,
        deletedAt: null,
        roles: { some: { role: { isSuperAdmin: true, deletedAt: null } } },
      },
      select: { id: true },
    });
    return hit !== null;
  }

  async bulkPack(input: {
    readonly staffId: string;
    readonly shipmentIds: readonly string[];
    readonly reason: string;
    readonly idempotencyKey: string;
    readonly ctx?: ClientContext;
  }): Promise<WarehouseBulkResponse> {
    await this.assertSuperAdmin(input.staffId);
    const reason = `Bulk pack by a super admin: ${input.reason.trim()}`;
    const out = await this.bulk.run(
      {
        actor: { type: 'STAFF', id: input.staffId },
        action: 'warehouse.bulk_pack',
        idempotencyKey: input.idempotencyKey,
        ids: input.shipmentIds,
        params: { reason: input.reason },
      },
      async (shipmentId) => {
        // The bench refuses a held parcel when its box is opened; the
        // force path never opens one, so the hold is checked here.
        await this.scanBlock.assertParcelNotOnHold(shipmentId, 'PACK');
        // A packer scanning this parcel RIGHT NOW wins. The force path
        // cancels any open box after packing, which is fine for the one
        // parcel a supervisor is standing over and wrong for a tick-all
        // that would pack it unchecked and pull the box from under them.
        const openBox = await this.prisma.client.packBox.findFirst({
          where: { shipmentId, status: PackBoxStatus.OPEN },
          select: { id: true },
        });
        if (openBox !== null) {
          throw new ConflictException({
            code: 'PACK_IN_PROGRESS',
            message: 'Being packed at a bench right now',
          });
        }
        const r = await this.pack.complete(shipmentId, input.staffId, input.ctx, undefined, reason);
        // Counted as SKIPPED, not DONE: `done` says what THIS click packed.
        if (r.alreadyComplete) {
          throw new ConflictException({ code: 'ALREADY_PACKED', message: 'Already packed' });
        }
        return undefined;
      },
    );
    return this.finish('pack', out, input.staffId, input.idempotencyKey, {
      reason: input.reason.trim(),
    });
  }

  async bulkHandover(input: {
    readonly staffId: string;
    readonly courierCode: string;
    readonly shipmentIds: readonly string[];
    readonly idempotencyKey: string;
    readonly ctx?: ClientContext;
  }): Promise<WarehouseBulkResponse> {
    await this.assertSuperAdmin(input.staffId);
    const out = await this.bulk.run(
      {
        actor: { type: 'STAFF', id: input.staffId },
        action: 'warehouse.bulk_handover',
        idempotencyKey: input.idempotencyKey,
        ids: input.shipmentIds,
        params: { courierCode: input.courierCode },
      },
      async (shipmentId) => {
        const s = await this.prisma.client.shipment.findFirst({
          where: { id: shipmentId, deletedAt: null, supersededAt: null },
          select: { awbNumber: true, courierCode: true, status: true, packCompletedAt: true },
        });
        if (s === null) {
          throw new ConflictException({
            code: 'SHIPMENT_NOT_FOUND',
            message: 'No live parcel with this id',
          });
        }
        if (s.courierCode !== input.courierCode) {
          throw new ConflictException({
            code: 'WRONG_COURIER',
            message: `This parcel is for ${s.courierCode}, not ${input.courierCode}`,
          });
        }
        // Checked HERE, not left to the scan: a repeated handover scan is
        // treated as a duplicate box and puts the parcel on hold (SCAN-1),
        // which is right for a person at the door and wrong for a re-click.
        if (s.status === ShipmentStatus.HANDED_TO_COURIER) {
          throw new ConflictException({
            code: 'ALREADY_HANDED_OVER',
            message: 'Already with the courier',
          });
        }
        if (s.packCompletedAt === null) {
          throw new ConflictException({
            code: 'NOT_PACKED',
            message: 'Not packed yet; pack it first',
          });
        }
        if (s.awbNumber === null) {
          throw new ConflictException({
            code: 'NO_WAYBILL',
            message: 'This parcel has no waybill to hand over',
          });
        }
        // The pre-check above is a read, not a guard: if another scan wins
        // the race in between, the option turns the duplicate-box hold
        // into a plain ALREADY_HANDED_OVER skip.
        await this.handoff.recordHandoverScan(s.awbNumber, input.staffId, input.ctx, {
          alreadyHandedIsSkip: true,
        });
        return undefined;
      },
    );
    return this.finish('handover', out, input.staffId, input.idempotencyKey, {
      courierCode: input.courierCode,
    });
  }

  private async assertSuperAdmin(staffId: string): Promise<void> {
    if (!(await this.isSuperAdmin(staffId))) {
      throw new ForbiddenException({
        code: 'SUPER_ADMIN_ONLY',
        message: 'Only a super admin can pack or hand over parcels in bulk',
      });
    }
  }

  /** One HIGH audit row per click, naming every parcel and its outcome. */
  private async finish(
    action: 'pack' | 'handover',
    out: BulkResult,
    staffId: string,
    idempotencyKey: string,
    extra: Record<string, string>,
  ): Promise<WarehouseBulkResponse> {
    const auditAction = action === 'pack' ? 'warehouse.bulk_pack' : 'warehouse.bulk_handover';
    const results: WarehouseBulkItem[] = out.results.map((r) => ({
      shipmentId: r.orderId,
      outcome: r.outcome,
      ...(r.code === undefined ? {} : { code: r.code }),
      ...(r.message === undefined ? {} : { message: r.message }),
    }));
    /*
      Retry-safe: the runner stores the result BEFORE this row is written,
      so a failed write followed by a retry comes back `replayed`. A
      replay therefore writes the row too, unless one with this click's
      key already exists — never zero rows, never two.
    */
    const alreadyAudited =
      out.replayed &&
      (await this.prisma.client.auditLog.findFirst({
        where: {
          action: auditAction,
          actorId: staffId,
          metadata: { path: ['idempotencyKey'], equals: idempotencyKey },
        },
        select: { id: true },
      })) !== null;
    if (!alreadyAudited) {
      await this.audit.log({
        actorType: ActorType.STAFF,
        actorId: staffId,
        action: auditAction,
        entityType: 'shipment',
        entityId: results[0]?.shipmentId ?? null,
        severity: 'HIGH',
        metadata: {
          ...extra,
          idempotencyKey,
          done: out.done,
          skipped: out.skipped,
          failed: out.failed,
          results: results.map((r) => ({ id: r.shipmentId, outcome: r.outcome, code: r.code })),
        },
      });
    }
    return {
      action,
      results,
      done: out.done,
      skipped: out.skipped,
      failed: out.failed,
      replayed: out.replayed,
    };
  }
}

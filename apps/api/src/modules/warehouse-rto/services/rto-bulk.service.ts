import { HttpException, Injectable, Logger } from '@nestjs/common';
import { RtoDisposition, RtoItemCondition } from '@skydrop/db';
import type { ClientContext } from '../../seller-auth/seller-auth.service';
import { RtoDispositionService } from './rto-disposition.service';
import { RtoInspectionService } from './rto-inspection.service';
import { RtoReadService } from './rto-read.service';
import { RtoReceiptService } from './rto-receipt.service';

/** At most this many parcels per call: each one is several writes. */
export const RTO_BULK_MAX = 50;

export interface RtoBulkRow {
  readonly awbNumber: string;
  readonly ok: boolean;
  /** RECEIVED, FINISHED, or how far it got before it failed. */
  readonly reached: 'NONE' | 'RECEIVED' | 'FINISHED';
  readonly orderStatus: string | null;
  readonly code: string | null;
  readonly message: string | null;
}

export interface RtoBulkResult {
  readonly rows: RtoBulkRow[];
  readonly received: number;
  readonly finished: number;
  readonly failed: number;
}

/**
 * Bulk receive, and bulk "all good — back to stock" (owner, 2026-12-24),
 * for the super admin only (`warehouse.rto.bulk`, held by no preset).
 *
 * Nothing new happens to a parcel here: each one goes through exactly the
 * calls a person makes at the bench — receive by AWB; then, when
 * `finish` is set, every line nobody has decided yet is inspected GOOD /
 * RESTOCK (a line someone already decided keeps their decision) and the
 * return is finalised. So every rule of those calls still applies one
 * parcel at a time — a parcel finalize refuses stays received, with the
 * reason, and the rest carry on. Sequential on purpose: each finalize
 * takes the shipment's advisory lock and writes stock.
 */
@Injectable()
export class RtoBulkService {
  private readonly logger = new Logger(RtoBulkService.name);

  constructor(
    private readonly receipt: RtoReceiptService,
    private readonly read: RtoReadService,
    private readonly inspection: RtoInspectionService,
    private readonly disposition: RtoDispositionService,
  ) {}

  async run(
    awbNumbers: readonly string[],
    finish: boolean,
    staffId: string,
    ctx?: ClientContext,
  ): Promise<RtoBulkResult> {
    const unique = [...new Set(awbNumbers.map((a) => a.trim()).filter((a) => a !== ''))];
    const rows: RtoBulkRow[] = [];
    for (const awb of unique.slice(0, RTO_BULK_MAX)) {
      rows.push(await this.one(awb, finish, staffId, ctx));
    }
    return {
      rows,
      received: rows.filter((r) => r.reached !== 'NONE').length,
      finished: rows.filter((r) => r.reached === 'FINISHED').length,
      failed: rows.filter((r) => !r.ok).length,
    };
  }

  private async one(
    awbNumber: string,
    finish: boolean,
    staffId: string,
    ctx?: ClientContext,
  ): Promise<RtoBulkRow> {
    let reached: RtoBulkRow['reached'] = 'NONE';
    let orderStatus: string | null = null;
    try {
      const received = await this.receipt.receive(awbNumber, staffId, ctx);
      reached = 'RECEIVED';
      orderStatus = received.status;
      if (!finish) return { awbNumber, ok: true, reached, orderStatus, code: null, message: null };

      const detail = await this.read.loadShipment(received.shipmentId);
      for (const item of detail.items) {
        if (item.rtoCondition !== null && item.rtoDisposition !== null) continue;
        await this.inspection.inspect(
          item.shipmentItemId,
          {
            condition: RtoItemCondition.GOOD,
            disposition: RtoDisposition.RESTOCK,
            notes: null,
          },
          staffId,
          ctx,
        );
      }
      const done = await this.disposition.finalize(received.shipmentId, staffId, ctx);
      return {
        awbNumber,
        ok: true,
        reached: 'FINISHED',
        orderStatus: done.status,
        code: null,
        message: null,
      };
    } catch (err) {
      const { code, message } = describe(err);
      this.logger.warn({ awbNumber, reached, code, message }, 'RTO bulk: parcel stopped');
      return { awbNumber, ok: false, reached, orderStatus, code, message };
    }
  }
}

function describe(err: unknown): { code: string | null; message: string } {
  if (err instanceof HttpException) {
    const body = err.getResponse();
    if (typeof body === 'object' && body !== null) {
      const b = body as { code?: unknown; message?: unknown };
      return {
        code: typeof b.code === 'string' ? b.code : null,
        message: typeof b.message === 'string' ? b.message : err.message,
      };
    }
    return { code: null, message: String(body) };
  }
  return { code: null, message: err instanceof Error ? err.message : String(err) };
}

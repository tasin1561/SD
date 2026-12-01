import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { SystemIssueService } from '../../system-issues/services/system-issue.service';
import type { NdrPanelRead } from '../pages/delhivery-ndr-panel';
import type { NdrAlertCondition } from '../../courier-shared/util/ndr-conditions';

export const NDR_ALERT_PREFIX = 'ndr-panel:';

/** Why an NDR board alert was closed (2026-12-01). */
export const MOVED_NOTE =
  'NDR follow-ups are shown on Failed deliveries now (attempts and deadline per parcel), not on this board.';
// The rule lives in courier-shared so the API's Failed deliveries read
// uses the same one; re-exported here so every existing import still works.
export { ndrAlertConditions } from '../../courier-shared/util/ndr-conditions';
export type { NdrAlertCondition } from '../../courier-shared/util/ndr-conditions';

/** One alert per shipment + condition: `ndr-panel:<shipmentId>:<condition>`. */
export function ndrAlertKey(shipmentId: string, condition: NdrAlertCondition): string {
  return `${NDR_ALERT_PREFIX}${shipmentId}:${condition}`;
}

type Stored = Omit<NdrPanelRead, 'reasonText'> & { reasonText: string | null };

/**
 * A new row only when something changed. A read that could not get the
 * reason text (null) does not count as a change against one we have.
 */
export function ndrChanged(prev: Stored | null, next: NdrPanelRead): boolean {
  if (prev === null) return true;
  return (
    prev.open !== next.open ||
    prev.attemptsFailed !== next.attemptsFailed ||
    prev.attemptsMax !== next.attemptsMax ||
    prev.deadlineDays !== next.deadlineDays ||
    prev.remarkVerified !== next.remarkVerified ||
    (next.reasonText !== null && prev.reasonText !== next.reasonText)
  );
}

/**
 * Insert-only store of Delhivery's NDR panel facts. Runs in the portal
 * worker, after the page read.
 *
 * AMENDED 2026-12-01 (owner: "delivery NDR should be shown on Failed
 * deliveries, not here"). The "last attempt left" / "deadline within 1
 * day" condition used to raise a system issue per parcel — 73 of the 143
 * open on the board that day, beside real alarms like money not in the
 * books. It is work for the people deciding failed deliveries, not an
 * alarm, so the Failed deliveries screen now reads these snapshots with
 * the SAME rule (`courier-shared/util/ndr-conditions.ts`) and shows them
 * there. This service no longer raises them, and closes any it raised.
 */
@Injectable()
export class NdrPanelService {
  private readonly logger = new Logger(NdrPanelService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly issues: SystemIssueService,
  ) {}

  /** Returns true when a new snapshot row was written. Never throws. */
  async record(
    shipmentId: string,
    // Read by the old board alert; kept so every caller stays as it is.
    _awb: string,
    ndr: NdrPanelRead | null,
    _parcelFinal: boolean,
  ): Promise<boolean> {
    // Could not read the page as an NDR page: store nothing, alert nothing.
    if (ndr === null || ndr.open === null) return false;
    try {
      const prev = await this.prisma.client.courierNdrPanelSnapshot.findFirst({
        where: { shipmentId },
        orderBy: [{ readAt: 'desc' }, { id: 'desc' }],
        select: {
          open: true,
          attemptsFailed: true,
          attemptsMax: true,
          deadlineDays: true,
          remarkVerified: true,
          reasonText: true,
        },
      });
      if (!ndrChanged(prev, ndr)) return false;
      await this.prisma.client.courierNdrPanelSnapshot.create({
        data: {
          shipmentId,
          open: ndr.open,
          attemptsFailed: ndr.attemptsFailed,
          attemptsMax: ndr.attemptsMax,
          deadlineDays: ndr.deadlineDays,
          remarkVerified: ndr.remarkVerified,
          reasonText: ndr.reasonText ?? prev?.reasonText ?? null,
        },
      });
      await this.retireBoardAlerts(shipmentId);
      return true;
    } catch (err) {
      this.logger.warn(
        { shipmentId, err: err instanceof Error ? err.message : String(err) },
        'Could not store the NDR panel snapshot',
      );
      return false;
    }
  }

  /** Close this parcel's board alerts, if any are still open. */
  private async retireBoardAlerts(shipmentId: string): Promise<void> {
    for (const cond of ['last-attempt', 'deadline'] as const) {
      await this.issues.resolveByKey(ndrAlertKey(shipmentId, cond), MOVED_NOTE);
    }
  }

  /**
   * Close every open NDR board alert (AMENDED 2026-12-01). It used to close
   * only those of finished parcels; with the alerts moved to Failed
   * deliveries, every one left open is stale, and a parcel the worker never
   * reads again would otherwise keep its alert forever. Still called from
   * the same place each run, so the board empties on the next run.
   */
  async clearFinished(): Promise<number> {
    const keys = await this.issues.openDedupeKeys(NDR_ALERT_PREFIX);
    let cleared = 0;
    for (const k of keys) cleared += await this.issues.resolveByKey(k, MOVED_NOTE);
    return cleared;
  }
}

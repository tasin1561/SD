import { Injectable, Logger, Optional } from '@nestjs/common';
import {
  ActorType,
  type Prisma,
  ShipmentStatus,
  TrackingEventSource,
  TrackingEventType,
} from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { CourierWhatsappRequestService } from '../../courier-whatsapp/services/courier-whatsapp-request.service';
import {
  WHATSAPP_COURIER,
  WHATSAPP_FAILED_EVENTS,
  WHATSAPP_FAILED_FOLLOWUP_MS,
  WHATSAPP_OFD_EVENTS,
} from '../../courier-whatsapp/whatsapp.constants';

/**
 * Input for a single tracking_event append. Per TRK-3, `eventAt` is the
 * SCAN timestamp the courier (or the manual operator for
 * source=MANUAL_ENTRY) reports — NEVER the receive time. The receive
 * time is `createdAt`, auto-stamped by Postgres; the hypertable
 * partitions on createdAt (insertion-time partitioning is the canonical
 * Timescale pattern), while every read + the monotonic-forward
 * transition guard order by eventAt.
 */
export interface AppendTrackingEventInput {
  shipmentId: string;
  /** Scan-time timestamp. Webhook entries supply the parsed
   *  `DelhiveryRawScan.eventAtIso`; manual entries supply explicitly. */
  eventAt: Date;
  eventType: TrackingEventType;
  status: ShipmentStatus;
  source: TrackingEventSource;
  courierCode?: string | null;
  rawCourierStatus?: string | null;
  /** The courier's fine-grained reason code under the status (Delhivery
   *  NSL, e.g. `EOD-74`). The status alone does not say WHY, and for a
   *  failed delivery the why is what decides whether a re-attempt is
   *  even permitted. */
  nslCode?: string | null;
  description?: string | null;
  locationName?: string | null;
  locationCity?: string | null;
  locationPincode?: string | null;
  /** courier_webhooks.id when source=COURIER_WEBHOOK. Soft scalar:
   *  tracking_events has a composite PK so an inbound FK from
   *  CourierWebhook is fine, but the reverse is by ID-only convention. */
  webhookId?: string | null;
  actorType?: ActorType | null;
  actorId?: string | null;
  metadata?: Prisma.InputJsonValue | null;
  /** Defaults to true. Set false for ops-only diagnostic scans the
   *  public tracking page should hide. */
  isVisibleToCustomer?: boolean;
}

/** Subset of TrackingEvent columns returned by reads — keeps the
 *  cross-module surface narrow without bringing the full hypertable row
 *  shape into consumers' types. */
export interface TrackingEventRow {
  id: string;
  createdAt: Date;
  eventAt: Date;
  shipmentId: string;
  eventType: TrackingEventType;
  status: ShipmentStatus;
  source: TrackingEventSource;
  courierCode: string | null;
  rawCourierStatus: string | null;
  nslCode: string | null;
  description: string | null;
  locationName: string | null;
  locationCity: string | null;
  locationPincode: string | null;
  webhookId: string | null;
  actorType: ActorType | null;
  actorId: string | null;
  metadata: Prisma.JsonValue | null;
  isVisibleToCustomer: boolean;
}

/**
 * Module 10 (TRK-3) — APPEND-ONLY writer for `tracking_events` + the
 * eventAt-ordered read primitives every downstream consumer goes
 * through. tracking_events is the M10 hypertable; like
 * `stock_movements` / `call_attempts` / `order_events`, it is
 * MUST-NOT-modify-after-insert (CLAUDE.md MUST NOT #3) and the schema
 * enforces this by construction (no update/delete path is exposed).
 *
 * Two primitives:
 *
 *   1. `append` — inserts a new row. The caller supplies `eventAt`
 *      (scan time) explicitly. The row's `createdAt` is auto-stamped
 *      by Postgres (the partition key) — the service NEVER overrides
 *      it. webhook entries pass through `webhookId`; manual entries
 *      pass `actorType=STAFF` + `actorId`.
 *
 *   2. `latestForShipment` — the eventAt-DESC ordered "most recent
 *      scan we've seen". Two consumers:
 *        - the M10 processor (commit 8) reads this to drive the
 *          monotonic-forward transition guard (TRK-4): if a new
 *          scan's eventAt is older than the latest stored, the scan
 *          is still appended (audit) but emits NO order transition.
 *        - the M10 public tracking read service (commit 10) reads
 *          this to derive the customer-visible "current status."
 *
 * Why eventAt and not createdAt: receive time ≠ scan time. A courier
 * may batch + replay scans; a webhook may arrive out-of-order. The
 * tracking timeline shows the courier's reality (eventAt), not our
 * intake (createdAt). MANUAL_ENTRY explicitly preserves the operator's
 * stated scan time too — backfilling a missed manual-courier scan
 * places it correctly in the timeline.
 */
@Injectable()
export class TrackingEventAppendService {
  private readonly logger = new Logger(TrackingEventAppendService.name);

  constructor(
    private readonly prisma: PrismaService,
    // Optional so a bare `new TrackingEventAppendService(prisma)` keeps working.
    @Optional() private readonly whatsapp?: CourierWhatsappRequestService,
  ) {}

  /**
   * Out-for-delivery and failed-attempt scans are when Delhivery messages
   * the customer: queue a WhatsApp read (jobId-deduped, setting-gated
   * inside the request service). Post-insert, fire-and-forget, and never
   * able to fail the append.
   */
  private nudgeWhatsapp(
    shipmentId: string,
    eventType: TrackingEventType,
    courier: string | null,
  ): void {
    if (this.whatsapp === undefined) return;
    if (courier !== null && courier !== WHATSAPP_COURIER) return;
    const ofd = (WHATSAPP_OFD_EVENTS as readonly string[]).includes(eventType);
    const failed = (WHATSAPP_FAILED_EVENTS as readonly string[]).includes(eventType);
    if (!ofd && !failed) return;
    const svc = this.whatsapp;
    void (async () => {
      await svc.request(shipmentId, { kind: 'event' });
      // One follow-up ~2 h after a failed attempt: the customer's reply.
      if (failed) {
        await svc.request(shipmentId, {
          kind: 'event',
          delayMs: WHATSAPP_FAILED_FOLLOWUP_MS,
          idSuffix: '-late',
          ignoreFloor: true,
        });
      }
    })().catch((err: unknown) =>
      this.logger.warn(
        { shipmentId, err: err instanceof Error ? err.message : String(err) },
        'WhatsApp nudge failed',
      ),
    );
  }

  async append(input: AppendTrackingEventInput): Promise<TrackingEventRow> {
    const row = await this.prisma.client.trackingEvent.create({
      data: {
        shipmentId: input.shipmentId,
        eventAt: input.eventAt,
        eventType: input.eventType,
        status: input.status,
        source: input.source,
        isVisibleToCustomer: input.isVisibleToCustomer ?? true,
        courierCode: input.courierCode ?? null,
        rawCourierStatus: input.rawCourierStatus ?? null,
        nslCode: input.nslCode ?? null,
        description: input.description ?? null,
        locationName: input.locationName ?? null,
        locationCity: input.locationCity ?? null,
        locationPincode: input.locationPincode ?? null,
        webhookId: input.webhookId ?? null,
        actorType: input.actorType ?? null,
        actorId: input.actorId ?? null,
        ...(input.metadata !== undefined && input.metadata !== null
          ? { metadata: input.metadata }
          : {}),
      },
      select: ROW_SELECT,
    });
    this.nudgeWhatsapp(input.shipmentId, input.eventType, input.courierCode ?? null);
    return row;
  }

  /**
   * Most-recent tracking_event for the shipment by SCAN time. Returns
   * null when no scan has been recorded yet. The orderBy is the
   * (shipmentId, eventAt DESC) index declared on the schema (TRK-3).
   */
  /**
   * WHEN each parcel reached the status it is currently in.
   *
   * ── WHY NOT `shipments.updatedAt` ────────────────────────────────
   * That column is `@updatedAt`, so ANY write to the row resets it — a
   * courier cost landing, an account backfill, a supersede touching a
   * sibling field. Using it as "how long has this been sitting here"
   * reads a parcel that has waited five days as having waited zero, and
   * it does so silently. Measured, not hypothetical: the returns
   * worklist shipped with it and reported 0h for a parcel that had been
   * at the door since 4 September, which would also have kept its
   * watchdog permanently below the alert threshold.
   *
   * `tracking_events.eventAt` is the courier's own scan time (TRK-3),
   * which is the fact actually being asked about.
   *
   * ── ONE QUERY, NOT N ─────────────────────────────────────────────
   * A groupBy over the whole set rather than a lookup per shipment:
   * this is read by a worklist and by a sweep, and per-row queries
   * against the tracking HYPERTABLE is how a page that opens instantly
   * with three returns becomes one that times out with three hundred.
   *
   * A shipment with no matching scan is ABSENT from the map rather than
   * defaulted to now: the caller knows what its own fallback should be,
   * and inventing a timestamp here would be the same class of quiet
   * wrongness this method exists to remove.
   */
  async reachedStatusAt(
    shipmentIds: readonly string[],
    statuses: readonly ShipmentStatus[],
  ): Promise<Map<string, Date>> {
    if (shipmentIds.length === 0 || statuses.length === 0) return new Map();
    const rows = await this.prisma.client.trackingEvent.groupBy({
      by: ['shipmentId'],
      where: { shipmentId: { in: [...shipmentIds] }, status: { in: [...statuses] } },
      _max: { eventAt: true },
    });
    const out = new Map<string, Date>();
    for (const r of rows) {
      if (r._max.eventAt !== null) out.set(r.shipmentId, r._max.eventAt);
    }
    return out;
  }

  /**
   * Since when each shipment has been out for delivery WITHOUT A WORD: its
   * first OUT_FOR_DELIVERY scan after the last failed attempt it reported.
   *
   * Not the newest such scan. A courier that loads the same parcel on the
   * van every morning writes a new one each day, and counting from the
   * newest made a parcel out since the 26th read "2nd night" on the 31st
   * (SD-2026-26-001851). A failed attempt does restart it: that is the
   * courier answering. One query for the set, and a shipment with no such
   * scan is ABSENT, as in `reachedStatusAt`.
   */
  async outForDeliverySince(shipmentIds: readonly string[]): Promise<Map<string, Date>> {
    const out = new Map<string, Date>();
    if (shipmentIds.length === 0) return out;
    const scans = await this.prisma.client.trackingEvent.findMany({
      where: {
        shipmentId: { in: [...shipmentIds] },
        status: { in: [ShipmentStatus.OUT_FOR_DELIVERY, ShipmentStatus.DELIVERY_ATTEMPTED] },
      },
      orderBy: { eventAt: 'asc' },
      select: { shipmentId: true, status: true, eventAt: true },
    });
    const answered = new Set<string>();
    for (const s of scans) {
      if (s.status === ShipmentStatus.DELIVERY_ATTEMPTED) {
        // Kept until the parcel goes out again, so one whose newest scan
        // is the attempt still has a date rather than none.
        answered.add(s.shipmentId);
        continue;
      }
      if (!out.has(s.shipmentId) || answered.has(s.shipmentId)) out.set(s.shipmentId, s.eventAt);
      answered.delete(s.shipmentId);
    }
    return out;
  }

  /**
   * Failed delivery attempts per shipment: how many DELIVERY_ATTEMPTED
   * scans, and the latest one (the courier's own scan time, TRK-3). One
   * query for the whole set; a shipment with none is ABSENT from the map.
   */
  async failedAttemptsFor(shipmentIds: readonly string[]): Promise<
    Map<
      string,
      {
        count: number;
        latest: { eventAt: Date; description: string | null; location: string | null };
      }
    >
  > {
    const out = new Map<
      string,
      {
        count: number;
        latest: { eventAt: Date; description: string | null; location: string | null };
      }
    >();
    if (shipmentIds.length === 0) return out;
    const rows = await this.prisma.client.trackingEvent.findMany({
      where: { shipmentId: { in: [...shipmentIds] }, status: ShipmentStatus.DELIVERY_ATTEMPTED },
      orderBy: { eventAt: 'desc' },
      select: {
        shipmentId: true,
        eventAt: true,
        description: true,
        locationName: true,
        locationCity: true,
      },
    });
    for (const r of rows) {
      const seen = out.get(r.shipmentId);
      if (seen !== undefined) {
        seen.count += 1;
        continue;
      }
      out.set(r.shipmentId, {
        count: 1,
        latest: {
          eventAt: r.eventAt,
          description: r.description,
          location: r.locationName ?? r.locationCity ?? null,
        },
      });
    }
    return out;
  }

  /** Do we hold ANY real scan of this status? Ops-only rows do not count. */
  async hasStatus(shipmentId: string, status: ShipmentStatus): Promise<boolean> {
    const row = await this.prisma.client.trackingEvent.findFirst({
      where: { shipmentId, status, isVisibleToCustomer: true },
      select: { id: true },
    });
    return row !== null;
  }

  async latestForShipment(shipmentId: string): Promise<TrackingEventRow | null> {
    return this.prisma.client.trackingEvent.findFirst({
      where: { shipmentId },
      orderBy: { eventAt: 'desc' },
      select: ROW_SELECT,
    });
  }
}

const ROW_SELECT = {
  id: true,
  createdAt: true,
  eventAt: true,
  shipmentId: true,
  eventType: true,
  status: true,
  source: true,
  courierCode: true,
  rawCourierStatus: true,
  nslCode: true,
  description: true,
  locationName: true,
  locationCity: true,
  locationPincode: true,
  webhookId: true,
  actorType: true,
  actorId: true,
  metadata: true,
  isVisibleToCustomer: true,
} as const satisfies Prisma.TrackingEventSelect;

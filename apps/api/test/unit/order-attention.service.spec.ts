import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { OrderStateMachineService } from '../../src/modules/order/services/order-state-machine.service';
import { TrackingStatusMappingService } from '../../src/modules/tracking-events/services/tracking-status-mapping.service';
import { OrderAttentionService } from '../../src/modules/order-attention/services/order-attention.service';

/**
 * NSA day counting.
 *
 * The arithmetic is the whole feature: get it wrong and either nobody is
 * told about a stuck parcel, or everybody is told about a healthy one at
 * six every evening until it delivers.
 *
 * All times below are written as UTC instants with their India-time
 * meaning in the comment, because that is the timezone the cutoff is an
 * hour of — the servers are not in it and neither is the seller.
 */
const evenings = OrderAttentionService.evenings;
const CUTOFF = 18; // 6pm IST

describe('OrderAttentionService.evenings', () => {
  it('is zero before the first cutoff has passed', () => {
    // Out at 10:00 IST, asked at 17:00 IST the same day. The van is
    // still out; nothing is wrong yet.
    const out = new Date('2026-09-01T04:30:00Z'); // 10:00 IST
    const now = new Date('2026-09-01T11:30:00Z'); // 17:00 IST
    expect(evenings(out, now, CUTOFF)).toBe(0);
  });

  it('is one at the cutoff on the day it went out', () => {
    const out = new Date('2026-09-01T04:30:00Z'); // 10:00 IST
    const now = new Date('2026-09-01T12:30:00Z'); // 18:00 IST exactly
    expect(evenings(out, now, CUTOFF)).toBe(1);
  });

  it('reaches two and three on the following evenings', () => {
    const out = new Date('2026-09-01T04:30:00Z'); // 10:00 IST, 1 Sep
    expect(evenings(out, new Date('2026-09-02T13:00:00Z'), CUTOFF)).toBe(2); // 18:30 IST, 2 Sep
    expect(evenings(out, new Date('2026-09-03T13:00:00Z'), CUTOFF)).toBe(3); // 18:30 IST, 3 Sep
  });

  it('does not tick over at midnight — the next DAY still waits for its cutoff', () => {
    // The trap: counting elapsed hours would make a parcel that went out
    // at 23:00 "day 2" seven hours later, at 6am, with nobody having had
    // a chance to deliver it.
    const out = new Date('2026-09-01T17:30:00Z'); // 23:00 IST, 1 Sep
    expect(evenings(out, new Date('2026-09-02T04:30:00Z'), CUTOFF)).toBe(1); // 10:00 IST, 2 Sep
    expect(evenings(out, new Date('2026-09-02T13:00:00Z'), CUTOFF)).toBe(2); // 18:30 IST, 2 Sep
  });

  it('counts in INDIA time, not the server’s', () => {
    // 19:00 UTC on 1 Sep is already 00:30 IST on 2 Sep. A server reading
    // its own clock would call this the first evening; in Delhi it is
    // the small hours of the next day and the cutoff has passed once.
    const out = new Date('2026-09-01T04:30:00Z'); // 10:00 IST, 1 Sep
    const now = new Date('2026-09-01T19:00:00Z'); // 00:30 IST, 2 Sep
    expect(evenings(out, now, CUTOFF)).toBe(1);
  });

  it('never goes negative for a scan dated in the future', () => {
    // Courier clocks drift and scans arrive with their own timestamps.
    const out = new Date('2026-09-05T04:30:00Z');
    const now = new Date('2026-09-01T13:00:00Z');
    expect(evenings(out, now, CUTOFF)).toBe(0);
  });

  it('honours a different cutoff hour', () => {
    const out = new Date('2026-09-01T04:30:00Z'); // 10:00 IST
    const now = new Date('2026-09-01T10:00:00Z'); // 15:30 IST
    expect(evenings(out, now, 18)).toBe(0);
    expect(evenings(out, now, 15)).toBe(1);
  });
});

describe('OrderAttentionService.dayPhrase', () => {
  // Reached through the notification variables; the phrase is what the
  // seller actually reads in the subject line.
  const phrase = (OrderAttentionService as unknown as { dayPhrase: (d: number) => string })
    .dayPhrase;

  it('says it the way a person would', () => {
    expect(phrase(1)).toBe('since yesterday');
    expect(phrase(2)).toBe('for 2 days now');
    expect(phrase(3)).toBe('for 3 days now');
  });
});

// ---------------------------------------------------------------------
// The stalled-waybill check.
//
// SD-2026-26-000003 is the case this exists for: confirmed, stock
// reserved, a shipment, and no waybill — because the AWB is booked once,
// on ENTRY to CONFIRMED, and the order was already past that moment.
// Nothing asked again and nothing said so. It had not failed; it had
// stopped, and the only symptom was its absence from a list.
// ---------------------------------------------------------------------
describe('OrderAttentionService — a confirmed order with no waybill', () => {
  const ORDER = 'ord-1';
  const SHIP = 'ship-1';

  function makeService(opts: {
    /** How many of this order's shipments a courier has already
     *  refused and retired. At the cap we stop asking. */
    priorSupersedes?: number;
    /** What the shipment looks like AFTER the retry ran. */
    afterRetry?: { awbNumber: string | null; supersededAt: Date | null };
    /** What the order's status is AFTER the retry ran. */
    orderAfter?: string;
    /** Rows for the unreceived-returns sweep (RTO_DELIVERED, unreceived). */
    unreceived?: unknown[];
    /** Voided shipments of cancelled orders whose waybill is still live. */
    liveWaybills?: Array<{ id: string; voidedAt: Date }>;
    /** Open live-waybill issue keys. */
    openLiveWaybillKeys?: string[];
    /** Shipments whose issue is open but which dropped out of the query. */
    droppedOut?: Array<{ id: string; courierCancelledAt: Date | null }>;
    /** Parcels for the stranded-tracking check: what the courier says
     *  vs what the order says. */
    stranded?: Array<{
      orderStatus: string;
      shipmentStatus: string;
      /** How many times the order has ALREADY been at the scan's
       *  target — >0 means the scan is stale and the skip is right. */
      timesAtTarget?: number;
    }>;
    /** What the label watchdog's retry returned this run. */
    labelResults?: unknown[];
    /** Open missing-label issue keys. */
    openLabelKeys?: string[];
    /** Whether the label query returned fewer rows than its limit. */
    labelSawEverything?: boolean;
    /** Webhooks stored, authenticated, and never processed. */
    stuckWebhooks?: Array<{
      id: string;
      courierCode: string;
      awbNumber: string | null;
      receivedAt: Date;
      retryCount: number;
      errorMessage: string | null;
    }>;
    /** Of unexamined label issues, the shipments STILL missing a label. */
    labelStillMissing?: string[];
    /** Confirmed orders with no live shipment. */
    shipmentless?: Array<{ id: string; orderNumber: string; status: string }>;
    reprovisionThrows?: string;
    /** Open `reseller-money-stale:` issue keys — the sweep's worklist. */
    openStaleMoneyKeys?: string[];
    /** Order ids whose retry still cannot be priced. */
    moneyStillStuck?: string[];
    moneyRetryThrows?: string;
  }) {
    const processOrder = jest.fn(async () => ({ result: 'ERROR' }));
    const raise = jest.fn(async () => undefined);
    const resolveByKey = jest.fn(async () => undefined);
    const openDedupeKeys = jest.fn(async (prefix: string) =>
      prefix === 'live-waybill:'
        ? (opts.openLiveWaybillKeys ?? [])
        : prefix === 'awb-label-missing:'
          ? (opts.openLabelKeys ?? [])
          : prefix === 'reseller-money-stale:'
            ? (opts.openStaleMoneyKeys ?? [])
            : [],
    );
    const retryResellerMoneyRecalculation = jest.fn(async (orderId: string) => {
      if (opts.moneyRetryThrows !== undefined) throw new Error(opts.moneyRetryThrows);
      const stuck = (opts.moneyStillStuck ?? []).includes(orderId);
      return { ran: true, result: null, refusal: stuck ? ('FAILED' as const) : null };
    });
    const retryMissing = jest.fn(async () => ({
      results: opts.labelResults ?? [],
      sawEverything: opts.labelSawEverything ?? true,
    }));
    const reprovisionShipment = jest.fn(async () => {
      if (opts.reprovisionThrows) throw new Error(opts.reprovisionThrows);
      return { shipmentId: 'ship-new', created: true };
    });
    // Three checks share shipment.findMany; the where-clause tells them
    // apart — the live-waybill candidates (status CANCELLED), its
    // dropped-out lookup (id IN …), and the unreceived-returns sweep.
    const shipmentFindMany = jest.fn(async (args: { where?: Record<string, unknown> }) => {
      const where = args?.where ?? {};
      if (where.awbLabels !== undefined) {
        return (opts.labelStillMissing ?? []).map((id) => ({ id }));
      }
      if (where.status === 'CANCELLED') {
        return (opts.liveWaybills ?? []).map((s) => ({
          id: s.id,
          shipmentNumber: `SH-${s.id}`,
          awbNumber: `AWB-${s.id}`,
          courierCode: 'delhivery',
          deletedAt: s.voidedAt,
          updatedAt: new Date('2026-09-12T11:59:00Z'),
          orderShipments: [
            {
              order: {
                id: `ord-${s.id}`,
                orderNumber: `SD-${s.id}`,
                status: 'CANCELLED',
                sellerId: 'sel-1',
              },
            },
          ],
        }));
      }
      if ((where.id as { in?: unknown } | undefined)?.in !== undefined) {
        return opts.droppedOut ?? [];
      }
      return opts.unreceived ?? [];
    });

    const client = {
      systemSetting: {
        // The NSA half OFF, so the sweep short-circuits after the two
        // unconditional checks — this one is deliberately not gated
        // behind that switch, which is the property being exercised.
        findUnique: jest.fn(async ({ where }: { where: { key: string } }) =>
          where.key === 'ops.nsa_enabled' ? { valueBoolean: false } : null,
        ),
        // The fee-currency sweep reads these. Every fee in INR means no
        // exchange rate prices anything, so that check does nothing here
        // — which keeps these cases about the thing they are named for.
        findMany: jest.fn(async () => []),
      },
      fxRate: { findFirst: jest.fn(async () => null) },
      orderShipment: {
        // Two checks share this. Only the stranded-tracking one filters
        // on the shipment's own updatedAt, so that is what tells them
        // apart — a mock returning one shape to both would have the
        // second crashing on fields it never asked for.
        findMany: jest.fn(async (args: { where?: Record<string, unknown> }) => {
          const where = (args?.where ?? {}) as { shipment?: { updatedAt?: unknown } };
          if (where.shipment?.updatedAt !== undefined) {
            return (opts.stranded ?? []).map((r, i) => ({
              orderId: `${ORDER}-${i}`,
              shipmentId: `${SHIP}-${i}`,
              shipment: {
                status: r.shipmentStatus,
                shipmentNumber: `SH-${i}`,
                updatedAt: new Date('2026-09-01T00:00:00Z'),
              },
              order: {
                status: r.orderStatus,
                orderNumber: `SD-TEST-${i}`,
                sellerId: 'sel-1',
              },
            }));
          }
          return [
            {
              orderId: ORDER,
              shipmentId: SHIP,
              order: { orderNumber: 'SD-2026-26-000003', sellerId: 'sel-1' },
            },
          ];
        }),
        // How many times this order's shipments have already been
        // retired by a refusal — the retry cap reads this.
        count: jest.fn(async () => opts.priorSupersedes ?? 0),
        // The order's CURRENT live shipment. The settled check asks
        // this rather than the row it started with, because a refusal
        // retires that row and would otherwise read as success.
        findFirst: jest.fn(async () => ({
          shipment: { awbNumber: opts.afterRetry?.awbNumber ?? null },
        })),
      },
      orderEvent: {
        count: jest.fn(async () => opts.stranded?.[0]?.timesAtTarget ?? 0),
      },
      order: {
        findUnique: jest.fn(async () => ({ status: opts.orderAfter ?? 'CONFIRMED' })),
        findMany: jest.fn(async () =>
          (opts.shipmentless ?? []).map((o) => ({ ...o, sellerId: 'sel-1' })),
        ),
      },
      shipment: {
        findUnique: jest.fn(async () => opts.afterRetry ?? { awbNumber: null, supersededAt: null }),
        // The unreceived-returns sweep. Empty by default: these cases
        // are about the AWB watchdog, and a return sitting unreceived is
        // a different fact with its own tests.
        findMany: shipmentFindMany,
      },
      orderDeliveryActionRequest: { findMany: jest.fn(async () => []) },
      // Webhooks accepted and never processed. Empty by default: most
      // cases are about other watchdogs, and an empty list is the
      // healthy estate.
      courierWebhook: { findMany: jest.fn(async () => opts.stuckWebhooks ?? []) },
    };

    const svc = new OrderAttentionService(
      { client } as never,
      { log: jest.fn() } as never,
      {} as never,
      {} as never,
      { raise, resolveByKey, openDedupeKeys } as never,
      { processOrder } as never,
      // The real mapping: this watchdog asks it what the order SHOULD
      // be, and a fake would let the two drift apart silently — which
      // is the very failure it exists to catch.
      new TrackingStatusMappingService(),
      // Terminal-status lookup goes through the order facade; the real
      // state machine answers it, so a new terminal is covered here too.
      {
        isTerminalStatus: (st: never) => new OrderStateMachineService().isTerminal(st),
      } as never,
      // Scan times. Empty by default, so the unreceived-returns sweep
      // falls back to the row timestamp exactly as it does for a status
      // that was set by hand.
      { reachedStatusAt: async () => new Map<string, Date>() } as never,
      // No labelless waybills by default: most cases are about other
      // watchdogs.
      { retryMissing } as never,
      // Re-provisioning a confirmed order with no shipment goes through
      // the order write facade.
      { reprovisionShipment, retryResellerMoneyRecalculation } as never,
      // The needs-attention alert's inbox leg (NOTIF-14).
      { dispatch: async () => undefined } as never,
    );
    return {
      svc,
      processOrder,
      raise,
      resolveByKey,
      shipmentFindMany,
      retryMissing,
      reprovisionShipment,
      retryResellerMoneyRecalculation,
    };
  }

  // ── The missing-label watchdog (CUR-6) ─────────────────────────────
  const NOW = new Date('2026-09-12T12:00:00Z');
  function labelRow(id: string, awbSince: Date, outcome: Record<string, unknown>): unknown {
    return {
      missing: {
        shipmentId: id,
        shipmentNumber: `SH-${id}`,
        awbNumber: `AWB-${id}`,
        courierCode: 'delhivery',
        status: 'CREATED',
        awbGeneratedAt: awbSince,
        createdAt: awbSince,
        orderId: `ord-${id}`,
        orderNumber: `SD-${id}`,
      },
      outcome: { shipmentId: id, ...outcome },
    };
  }

  it('asks for the label again, pre-dispatch only and never inside the AWB job’s own retry window', async () => {
    const { svc, retryMissing } = makeService({});
    await svc.sweep(NOW);
    expect(retryMissing).toHaveBeenCalledWith({
      scope: 'PRE_DISPATCH',
      limit: 50,
      olderThan: new Date(NOW.getTime() - 10 * 60_000),
    });
  });

  it('with a PARTIAL page, clears an unexamined label issue only once its shipment verifiably needs none', async () => {
    // A page full of permanently-skipped rows used to pass for "saw
    // everything" and clear issues nobody examined.
    const { svc, resolveByKey } = makeService({
      openLabelKeys: ['awb-label-missing:gone', 'awb-label-missing:still'],
      labelSawEverything: false,
      labelStillMissing: ['still'],
    });
    await svc.sweep(NOW);
    expect(resolveByKey).toHaveBeenCalledWith('awb-label-missing:gone', expect.any(String));
    expect(resolveByKey).not.toHaveBeenCalledWith('awb-label-missing:still', expect.any(String));
  });

  // ── The unreceived-returns sweep ───────────────────────────────────
  // The guard here is not "skip the test fixtures". It is that the
  // question this watchdog asks — the courier brought a parcel of ours
  // back and nobody received it — is meaningless about a waybill we
  // never booked. On production five such rows had raised HIGH every
  // hour for a fortnight, 924 occurrences between them, and every
  // shipment that has ever reached RTO_DELIVERED there is one of them.
  // Resolving one by hand cannot help: `raise` only bumps an OPEN row,
  // so the next sweep opens a fresh one under the same key.
  function unreceivedRow(id: string, awbGeneratedAt: Date | null): unknown {
    return {
      id,
      shipmentNumber: `SH-${id}`,
      awbNumber: `AWB-${id}`,
      rtoReceivedAt: null,
      awbGeneratedAt,
      updatedAt: new Date('2026-09-01T12:00:00Z'),
      orderShipments: [
        {
          order: {
            id: `ord-${id}`,
            orderNumber: `SD-${id}`,
            status: 'RTO_IN_TRANSIT',
            sellerId: 'sel-1',
          },
        },
      ],
    };
  }

  it('a return we DID send and nobody received is raised, HIGH', async () => {
    const { svc, raise } = makeService({
      unreceived: [unreceivedRow('ours', new Date('2026-08-30T12:00:00Z'))],
    });
    const summary = await svc.sweep(NOW);
    expect(raise).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'HIGH', dedupeKey: 'rto-unreceived:ours' }),
    );
    expect(summary.unreceivedReturns).toBe(1);
  });

  it('a waybill we never booked is not asked about, and its open issue is CLOSED', async () => {
    const { svc, raise, resolveByKey } = makeService({
      unreceived: [unreceivedRow('never-ours', null)],
    });
    const summary = await svc.sweep(NOW);
    expect(raise).not.toHaveBeenCalledWith(
      expect.objectContaining({ dedupeKey: 'rto-unreceived:never-ours' }),
    );
    // Skipping alone would leave the five production issues open for
    // ever, since nothing else would ever reach their key again.
    expect(resolveByKey).toHaveBeenCalledWith(
      'rto-unreceived:never-ours',
      expect.stringContaining('never booked through Skydrop'),
    );
    expect(summary.unreceivedReturns).toBe(0);
  });

  it('a confirmed order with NO shipment is re-provisioned, booked, and its issue cleared', async () => {
    const { svc, reprovisionShipment, processOrder, resolveByKey, raise } = makeService({
      shipmentless: [{ id: 'ord-bare', orderNumber: 'SD-BARE', status: 'CONFIRMED' }],
    });
    const summary = await svc.sweep(NOW);
    expect(reprovisionShipment).toHaveBeenCalledWith('ord-bare');
    expect(processOrder).toHaveBeenCalledWith('ord-bare');
    expect(resolveByKey).toHaveBeenCalledWith('shipment-missing:ord-bare', expect.any(String));
    expect(raise).not.toHaveBeenCalledWith(
      expect.objectContaining({ dedupeKey: 'shipment-missing:ord-bare' }),
    );
    expect(summary.shipmentless).toBe(0);
  });

  it('a confirmed order that still cannot be given a shipment is RAISED, HIGH, once per order', async () => {
    const { svc, raise, processOrder } = makeService({
      shipmentless: [{ id: 'ord-bare', orderNumber: 'SD-BARE', status: 'CONFIRMED' }],
      reprovisionThrows: 'ops.default_courier_code resolved empty',
    });
    const summary = await svc.sweep(NOW);
    expect(raise).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'HIGH',
        dedupeKey: 'shipment-missing:ord-bare',
        metadata: expect.objectContaining({ orderId: 'ord-bare' }),
      }),
    );
    expect(processOrder).not.toHaveBeenCalledWith('ord-bare');
    expect(summary.shipmentless).toBe(1);
  });

  it('raises a HIGH issue for a label still missing an hour after its waybill — and not before', async () => {
    const pending = { status: 'PENDING', awbNumber: 'x', errorMessage: 'LABEL_NOT_A_PDF' };
    const { svc, raise } = makeService({
      labelResults: [
        labelRow('old', new Date(NOW.getTime() - 2 * 3_600_000), pending),
        labelRow('fresh', new Date(NOW.getTime() - 20 * 60_000), pending),
        labelRow('fixed', new Date(NOW.getTime() - 5 * 3_600_000), {
          status: 'STORED',
          awbNumber: 'x',
          labelSpacesKey: 'k',
          labelVersion: 1,
        }),
      ],
    });
    const summary = await svc.sweep(NOW);
    expect(summary.labelless).toBe(1);
    const labelRaises = (raise.mock.calls as unknown as Array<[Record<string, unknown>]>).filter(
      ([i]) => String(i.dedupeKey).startsWith('awb-label-missing:'),
    );
    expect(labelRaises).toHaveLength(1);
    expect(labelRaises[0]?.[0]).toMatchObject({
      severity: 'HIGH',
      dedupeKey: 'awb-label-missing:old',
      metadata: expect.objectContaining({ lastError: 'LABEL_NOT_A_PDF' }),
    });
  });

  it('clears an open issue once its label is stored, and keeps one that is still failing', async () => {
    const { svc, resolveByKey } = makeService({
      openLabelKeys: ['awb-label-missing:stored', 'awb-label-missing:still'],
      labelResults: [
        labelRow('still', new Date(NOW.getTime() - 3 * 3_600_000), {
          status: 'PENDING',
          awbNumber: 'x',
          errorMessage: 'timeout',
        }),
      ],
    });
    await svc.sweep(NOW);
    const cleared = (resolveByKey.mock.calls as unknown as Array<[string]>).map(([k]) => k);
    expect(cleared).toContain('awb-label-missing:stored');
    expect(cleared).not.toContain('awb-label-missing:still');
  });

  it('asks the courier again BEFORE raising anything', async () => {
    const { svc, processOrder } = makeService({});
    await svc.sweep(new Date('2026-09-02T12:00:00Z'));

    // The retry is the fix for the common case, and it is what delivers
    // the refusal routing (CUR-13/14) to an order that is already past
    // the moment it would otherwise have happened.
    expect(processOrder).toHaveBeenCalledWith(ORDER);
  });

  it('raises a HIGH issue when the retry did not get a waybill either', async () => {
    const { svc, raise, resolveByKey } = makeService({});
    const summary = await svc.sweep(new Date('2026-09-02T12:00:00Z'));

    expect(summary.awbless).toBe(1);
    // Scoped to THIS check's own key rather than the spy as a whole: the
    // sweep runs other unconditional checks that legitimately resolve
    // their own issues, and a blanket assertion here would fail the day
    // one of them does — which is a fact about a different check.
    expect(resolveByKey).not.toHaveBeenCalledWith(
      expect.stringContaining('awb'),
      expect.anything(),
    );
    expect(raise).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'HIGH',
        dedupeKey: `awb-stalled:${ORDER}`,
        title: expect.stringContaining('SD-2026-26-000003'),
      }),
    );
  });

  it('resolves instead of raising when the retry got a waybill', async () => {
    const { svc, raise, resolveByKey } = makeService({
      afterRetry: { awbNumber: 'DL123', supersededAt: null },
    });
    const summary = await svc.sweep(new Date('2026-09-02T12:00:00Z'));

    expect(summary.awbless).toBe(0);
    expect(raise).not.toHaveBeenCalled();
    expect(resolveByKey).toHaveBeenCalledWith(`awb-stalled:${ORDER}`, expect.any(String));
  });

  it('resolves when the refusal routed the order to manual placement', async () => {
    // The courier refused, so the order moved OUT of CONFIRMED and the
    // shipment was superseded (CUR-7). That is a success for this check:
    // the order is somebody's job now, and it is on the manual placement
    // queue rather than sitting silently.
    const { svc, raise, resolveByKey } = makeService({
      orderAfter: 'PENDING_MANUAL_PLACEMENT',
      afterRetry: { awbNumber: null, supersededAt: new Date() },
    });
    const summary = await svc.sweep(new Date('2026-09-02T12:00:00Z'));

    expect(summary.awbless).toBe(0);
    expect(raise).not.toHaveBeenCalled();
    expect(resolveByKey).toHaveBeenCalled();
  });

  it('a courier that throws still leaves the order flagged, not skipped', async () => {
    const { svc, raise } = makeService({});
    (svc as unknown as { awbJob: { processOrder: jest.Mock } }).awbJob.processOrder = jest.fn(
      async () => {
        throw new Error('socket hang up');
      },
    );
    const summary = await svc.sweep(new Date('2026-09-02T12:00:00Z'));

    expect(summary.awbless).toBe(1);
    expect(raise).toHaveBeenCalled();
  });

  describe('OrderAttentionService — a refusal is not a resolution', () => {
    const AT = new Date('2026-09-04T12:00:00Z');

    it('RAISES when the retry was refused, instead of closing itself', async () => {
      // The loop that hid itself: a refusal supersedes the shipment
      // this sweep was watching, and `supersededAt !== null` used to
      // count as settled — so every retry CLOSED the issue it should
      // have raised. SD-2026-26-000001 cycled like that every seven
      // hours for two days: refused, superseded, clock reset, refused
      // again, with nothing anywhere saying so.
      const { svc, raise, resolveByKey } = makeService({
        // No waybill on the live shipment after the retry: still stuck.
        afterRetry: { awbNumber: null, supersededAt: new Date() },
      });
      const summary = await svc.sweep(AT);
      expect(summary.awbless).toBe(1);
      expect(raise).toHaveBeenCalled();
      expect(resolveByKey).not.toHaveBeenCalledWith(
        expect.stringContaining('awb-stalled:'),
        expect.anything(),
      );
    });

    it('STOPS asking a courier that has refused three times', async () => {
      // A refusal is an opinion about the parcel and it will be the
      // same opinion tomorrow (CUR-13). Asking again is a real write
      // against a live account for nothing.
      const { svc, processOrder, raise } = makeService({
        priorSupersedes: 3,
        afterRetry: { awbNumber: null, supersededAt: new Date() },
      });
      await svc.sweep(AT);
      expect(processOrder).not.toHaveBeenCalled();
      expect(raise).toHaveBeenCalledWith(
        expect.objectContaining({
          title: expect.stringContaining('refused this parcel 3 times'),
          metadata: expect.objectContaining({ refusals: 3, retriesExhausted: true }),
        }),
      );
    });

    it('still asks while there is reason to think it was a wobble', async () => {
      const { svc, processOrder } = makeService({
        priorSupersedes: 1,
        afterRetry: { awbNumber: null, supersededAt: null },
      });
      await svc.sweep(AT);
      expect(processOrder).toHaveBeenCalled();
    });

    it('resolves once the LIVE shipment carries a waybill', async () => {
      const { svc, raise, resolveByKey } = makeService({
        afterRetry: { awbNumber: 'DLV-1', supersededAt: null },
      });
      expect((await svc.sweep(AT)).awbless).toBe(0);
      expect(resolveByKey).toHaveBeenCalled();
      expect(raise).not.toHaveBeenCalled();
    });
  });

  describe('OrderAttentionService — the courier says one thing, the order says another', () => {
    const AT = new Date('2026-09-04T12:00:00Z');

    /** Only THIS watchdog's issues. The awbless check is unconditional
     *  too and raises its own in every sweep here, so "raise was never
     *  called" would be asserting something else entirely. */
    function trackingIssues(raise: jest.Mock): unknown[] {
      return raise.mock.calls.filter((c) =>
        String((c[0] as { dedupeKey?: string }).dedupeKey ?? '').startsWith('tracking-stranded:'),
      );
    }

    it('RAISES when a parcel’s scans have nowhere to go', async () => {
      // The shape the two real parcels had: the courier is somewhere
      // the order cannot reach, and the order has never been there.
      // (Their exact pair — DELIVERY_FAILED with a return-leg scan —
      // is a legal route now, which is the fix; this is the NEXT gap
      // of the same kind, whatever it turns out to be.)
      const { svc, raise } = makeService({
        stranded: [{ orderStatus: 'PACKED', shipmentStatus: 'DELIVERED' }],
      });
      const summary = await svc.sweep(AT);
      expect(summary.strandedTracking).toBe(1);
      expect(raise).toHaveBeenCalledWith(
        expect.objectContaining({
          severity: 'HIGH',
          // Both sides named: "tracking is stuck" sends nobody anywhere.
          title: expect.stringContaining('DELIVERED'),
          metadata: expect.objectContaining({
            orderStatus: 'PACKED',
            shipmentStatus: 'DELIVERED',
            expectedOrderStatus: 'DELIVERED',
          }),
        }),
      );
    });

    it('stays QUIET for a stale scan — the order has already been there', async () => {
      // A scan arriving after the order moved past it is the ordinary
      // case the monotonic guard exists for. Flagging those would bury
      // the real one, and a watchdog that cries wolf gets muted.
      const { svc, raise } = makeService({
        stranded: [{ orderStatus: 'DELIVERED', shipmentStatus: 'IN_TRANSIT', timesAtTarget: 1 }],
      });
      const summary = await svc.sweep(AT);
      expect(summary.strandedTracking).toBe(0);
      expect(trackingIssues(raise)).toHaveLength(0);
    });

    it('stays quiet when the order is exactly where the courier says', async () => {
      const { svc, raise, resolveByKey } = makeService({
        stranded: [{ orderStatus: 'IN_TRANSIT', shipmentStatus: 'IN_TRANSIT' }],
      });
      expect((await svc.sweep(AT)).strandedTracking).toBe(0);
      expect(trackingIssues(raise)).toHaveLength(0);
      // ...and clears any issue it had raised before.
      expect(resolveByKey).toHaveBeenCalled();
    });

    it('stays quiet when the order CAN still get there — it just has not yet', async () => {
      // OUT_FOR_DELIVERY is in the allowed-from set for a DELIVERED scan,
      // so the next scan will move it. Nothing is stuck.
      const { svc, raise } = makeService({
        stranded: [{ orderStatus: 'OUT_FOR_DELIVERY', shipmentStatus: 'DELIVERED' }],
      });
      expect((await svc.sweep(AT)).strandedTracking).toBe(0);
      expect(trackingIssues(raise)).toHaveLength(0);
    });

    it('clears itself once the order catches up', async () => {
      const { svc, resolveByKey } = makeService({
        stranded: [{ orderStatus: 'RTO_IN_TRANSIT', shipmentStatus: 'RTO_IN_TRANSIT' }],
      });
      await svc.sweep(AT);
      expect(resolveByKey).toHaveBeenCalledWith(
        expect.stringContaining('tracking-stranded:'),
        expect.any(String),
      );
    });

    it('runs even with the NSA switch OFF — it is not an NSA flag', async () => {
      const { svc, raise } = makeService({
        stranded: [{ orderStatus: 'PACKED', shipmentStatus: 'DELIVERED' }],
      });
      await svc.sweep(AT);
      expect(raise).toHaveBeenCalled();
    });
  });

  /**
   * A cancelled order whose waybill is still live with the courier. The
   * courier charged it at booking and credits it back only once it is
   * cancelled with them; this names each one and never calls anybody.
   */
  describe('OrderAttentionService — a cancelled order’s waybill left live', () => {
    const NOW = new Date('2026-09-12T12:00:00Z');
    const hoursAgo = (h: number): Date => new Date(NOW.getTime() - h * 3_600_000);
    const liveIssues = (raise: jest.Mock): unknown[][] =>
      raise.mock.calls.filter(
        (c: unknown[]) => (c[0] as { kind?: string } | undefined)?.kind === 'LIVE_WAYBILL',
      );

    it('raises a HIGH issue once the waybill has stayed live past the threshold', async () => {
      const { svc, raise, shipmentFindMany } = makeService({
        liveWaybills: [{ id: 's1', voidedAt: hoursAgo(3) }],
      });
      const summary = await svc.sweep(NOW);
      expect(summary.liveWaybills).toBe(1);
      expect(liveIssues(raise)).toHaveLength(1);
      expect(liveIssues(raise)[0]?.[0]).toMatchObject({
        severity: 'HIGH',
        dedupeKey: 'live-waybill:s1',
        metadata: expect.objectContaining({
          orderId: 'ord-s1',
          shipmentId: 's1',
          awbNumber: 'AWB-s1',
          courierCode: 'delhivery',
        }),
      });
      // Only integrated couriers' waybills, and only ones not yet cancelled.
      expect(shipmentFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'CANCELLED',
            isManualCourier: false,
            courierCancelledAt: null,
          }),
        }),
      );
    });

    it('stays quiet before the threshold — a fresh cancel gets time to be closed', async () => {
      const { svc, raise } = makeService({
        liveWaybills: [{ id: 's1', voidedAt: hoursAgo(1) }],
      });
      await svc.sweep(NOW);
      expect(liveIssues(raise)).toHaveLength(0);
    });

    it('clears itself once the waybill is cancelled with the courier', async () => {
      const { svc, raise, resolveByKey } = makeService({
        openLiveWaybillKeys: ['live-waybill:s9'],
        droppedOut: [{ id: 's9', courierCancelledAt: hoursAgo(0.5) }],
      });
      await svc.sweep(NOW);
      expect(resolveByKey).toHaveBeenCalledWith(
        'live-waybill:s9',
        expect.stringMatching(/cancelled with the courier/),
      );
      expect(liveIssues(raise)).toHaveLength(0);
    });

    it('leaves the issue open while the waybill is still live', async () => {
      const { svc, resolveByKey } = makeService({
        liveWaybills: [{ id: 's1', voidedAt: hoursAgo(5) }],
        openLiveWaybillKeys: ['live-waybill:s1'],
      });
      await svc.sweep(NOW);
      expect(resolveByKey).not.toHaveBeenCalledWith('live-waybill:s1', expect.anything());
    });

    it('can never call a courier — the service holds no courier client (CUR-10)', () => {
      // Structural rather than behavioural: the property is that nothing
      // here COULD cancel a waybill, which a mock cannot show.
      const src = readFileSync(
        join(__dirname, '../../src/modules/order-attention/services/order-attention.service.ts'),
        'utf8',
      );
      expect(src).not.toMatch(/courier-ops|courier-delhivery|courier-shiprocket/);
    });
  });

  /**
   * FIX 2 (2026-09-19) — a reseller order whose money was never
   * re-worked-out after it changed is ASKED AGAIN, hourly.
   *
   * The re-pricing is post-commit and swallows its own failure on purpose
   * (the edit is the durable fact, the money is its reflection). Its only
   * trace was a HIGH audit row, and nothing reads audit rows — meanwhile
   * the STALE figure is what the store and the seller would be paid. The
   * open issues are the worklist: nothing on the order records "this still
   * needs pricing", and a column for it would be a second source of truth
   * for what the issue already says.
   */
  describe('OrderAttentionService — a re-pricing that failed is asked again', () => {
    it('retries every open stale-money issue, by the order id in its key', async () => {
      const h = makeService({
        openStaleMoneyKeys: ['reseller-money-stale:o1', 'reseller-money-stale:o2'],
      });
      const out = await h.svc.sweep(new Date('2026-09-19T12:00:00Z'));
      expect(h.retryResellerMoneyRecalculation).toHaveBeenCalledWith('o1');
      expect(h.retryResellerMoneyRecalculation).toHaveBeenCalledWith('o2');
      expect(out.staleResellerMoney).toBe(0);
    });

    it('counts the ones still stuck — those are what a person has to look at', async () => {
      const h = makeService({
        openStaleMoneyKeys: ['reseller-money-stale:o1', 'reseller-money-stale:o2'],
        moneyStillStuck: ['o2'],
      });
      const out = await h.svc.sweep(new Date('2026-09-19T12:00:00Z'));
      expect(out.staleResellerMoney).toBe(1);
    });

    it('with nothing open it asks nobody', async () => {
      const h = makeService({});
      await h.svc.sweep(new Date('2026-09-19T12:00:00Z'));
      expect(h.retryResellerMoneyRecalculation).not.toHaveBeenCalled();
    });

    it('a retry that throws leaves its issue open and does not stop the sweep', async () => {
      const h = makeService({
        openStaleMoneyKeys: ['reseller-money-stale:o1'],
        moneyRetryThrows: 'db blinked',
      });
      const out = await h.svc.sweep(new Date('2026-09-19T12:00:00Z'));
      expect(out.staleResellerMoney).toBe(1);
      expect(out.ranAt).toBeInstanceOf(Date);
    });
  });

  /**
   * TRK-2's master gate is `status !== RECEIVED`, so only a webhook's own
   * job can move it out of RECEIVED. A job that dies for good leaves the
   * row there forever and NOTHING looks at it again — a courier scan
   * dropped in silence. Production held seven such rows for a fortnight
   * (Shiprocket, 12–13 Sep 2026, TRK-3's Invalid Date window), found by
   * counting rows rather than by anything telling anyone.
   */
  describe('webhooks accepted and never processed', () => {
    const stuck = (n: number): NonNullable<Parameters<typeof makeService>[0]['stuckWebhooks']> =>
      Array.from({ length: n }, (_, i) => ({
        id: `wh-${i}`,
        courierCode: 'shiprocket',
        awbNumber: `SR${i}`,
        receivedAt: new Date('2026-09-13T09:22:06Z'),
        retryCount: 0,
        errorMessage: null,
      }));

    it('raises HIGH naming how many and which couriers', async () => {
      const { svc, raise } = makeService({ stuckWebhooks: stuck(7) });
      const summary = await svc.sweep();

      expect(summary.stuckWebhooks).toBe(7);
      const calls = (raise.mock.calls as unknown as Array<[Record<string, unknown>]>).filter(
        ([i]) => i['dedupeKey'] === 'webhooks-unprocessed',
      );
      expect(calls).toHaveLength(1);
      expect(calls[0]?.[0]).toMatchObject({
        severity: 'HIGH',
        metadata: { byCourier: { shiprocket: 7 } },
      });
      expect(String(calls[0]?.[0]['title'])).toContain('7');
    });

    it('is ONE issue for the estate, not one per dropped scan', async () => {
      const { svc, raise } = makeService({ stuckWebhooks: stuck(12) });
      await svc.sweep();

      const keys = (raise.mock.calls as unknown as Array<[Record<string, unknown>]>)
        .map(([i]) => i['dedupeKey'])
        .filter((k) => k === 'webhooks-unprocessed');
      expect(keys).toHaveLength(1);
    });

    it('clears itself when nothing is stuck', async () => {
      const { svc, raise, resolveByKey } = makeService({});
      const summary = await svc.sweep();

      expect(summary.stuckWebhooks).toBe(0);
      expect(
        (raise.mock.calls as unknown as Array<[Record<string, unknown>]>).some(
          ([i]) => i['dedupeKey'] === 'webhooks-unprocessed',
        ),
      ).toBe(false);
      expect(resolveByKey).toHaveBeenCalledWith(
        'webhooks-unprocessed',
        expect.stringContaining('processed'),
      );
    });
  });
});

// ---------------------------------------------------------------------
// WHEN a parcel went out for delivery.
//
// The sweep asked `order_events.created_at`, which is when WE RECORDED
// the courier's scan rather than when the courier made it. On a healthy
// evening the two agree and the bug is invisible. They part company in
// exactly the cases this sweep exists for: a webhook queue stuck for a
// day and then drained writes today's order event for yesterday's scan,
// and a scan recorded by hand (TRK-9, which REQUIRES `eventAtIso` for
// precisely this reason) writes one dated now for a scan a week old.
// Either way the clock restarts at zero — so the parcels whose scans
// were themselves late are the ones never flagged.
//
// Same shape as the returns worklist's `shipments.updatedAt` defect
// (rule 4b): a long wait read as no wait, precisely, and silently.
// ---------------------------------------------------------------------
describe('OrderAttentionService — when a parcel went out for delivery', () => {
  /** 12:30 IST on 12 September. Past no cutoff; four days is four days. */
  const NOW = new Date('2026-09-12T07:00:00Z');
  const ORDER = 'ord-ofd';
  const SHIP = 'ship-ofd';

  function makeSweep(opts: {
    /** The courier's own scan time, as `tracking_events.event_at`. */
    scanAt?: Date;
    /** The flag as an earlier night left it. */
    flag?: { nsaDayCount: number; nsaRaisedAt: Date | null; nsaClearedAt: Date | null };
    /** When the order event recording it was written. */
    eventAt?: Date;
  }) {
    const claims: Array<Record<string, unknown>> = [];
    const enqueue = jest.fn(async () => undefined);
    const client = {
      systemSetting: {
        findUnique: jest.fn(async ({ where }: { where: { key: string } }) =>
          where.key === 'ops.nsa_enabled'
            ? { valueBoolean: true }
            : where.key === 'ops.nsa_cutoff_hour'
              ? { valueInt: 18 }
              : where.key === 'ops.nsa_max_days'
                ? { valueInt: 3 }
                : null,
        ),
        findMany: jest.fn(async () => []),
      },
      fxRate: { findFirst: jest.fn(async () => null) },
      orderShipment: {
        // The NSA lookup asks by orderId; every other consumer in this
        // sweep is fed an empty estate below.
        findMany: jest.fn(async (args: { where?: Record<string, unknown> }) => {
          const where = (args?.where ?? {}) as { orderId?: { in?: readonly string[] } };
          if (where.orderId?.in !== undefined) return [{ orderId: ORDER, shipmentId: SHIP }];
          return [];
        }),
        count: jest.fn(async () => 0),
        findFirst: jest.fn(async () => null),
      },
      orderEvent: {
        count: jest.fn(async () => 0),
        groupBy: jest.fn(async () =>
          opts.eventAt === undefined ? [] : [{ orderId: ORDER, _max: { createdAt: opts.eventAt } }],
        ),
      },
      order: {
        // Scalar status = the NSA candidates; `status: { in: … }` is the
        // shipmentless check, which wants nothing here.
        findMany: jest.fn(async (args: { where?: Record<string, unknown> }) => {
          const where = (args?.where ?? {}) as { status?: unknown };
          if (where.status === 'OUT_FOR_DELIVERY') {
            return [
              {
                id: ORDER,
                sellerId: 'sel-1',
                orderNumber: 'SD-OFD',
                nsaDayCount: 0,
                nsaRaisedAt: null,
                nsaClearedAt: null,
                ...opts.flag,
              },
            ];
          }
          return [];
        }),
        findUnique: jest.fn(async () => ({
          id: ORDER,
          orderNumber: 'SD-OFD',
          status: 'OUT_FOR_DELIVERY',
          recipientName: 'Anita Rao',
          recipientCity: 'Bengaluru',
          seller: { id: 'sel-1', companyName: 'Rangpur Silk House', contactEmail: null },
          orderShipments: [],
        })),
        updateMany: jest.fn(async (args: { where?: Record<string, unknown> }) => {
          const where = (args?.where ?? {}) as { id?: string };
          if (where.id !== undefined) {
            claims.push(args as Record<string, unknown>);
            return { count: 1 };
          }
          return { count: 0 };
        }),
      },
      shipment: { findUnique: jest.fn(async () => null), findMany: jest.fn(async () => []) },
      orderDeliveryActionRequest: { findMany: jest.fn(async () => []) },
      courierWebhook: { findMany: jest.fn(async () => []) },
    };

    const svc = new OrderAttentionService(
      { client } as never,
      { log: jest.fn() } as never,
      { enqueue } as never,
      { sellerAppUrl: 'http://localhost:3003' } as never,
      {
        raise: jest.fn(async () => undefined),
        resolveByKey: jest.fn(async () => undefined),
        openDedupeKeys: jest.fn(async () => []),
      } as never,
      { processOrder: jest.fn(async () => ({ result: 'ERROR' })) } as never,
      new TrackingStatusMappingService(),
      { isTerminalStatus: (st: never) => new OrderStateMachineService().isTerminal(st) } as never,
      {
        reachedStatusAt: jest.fn(async () => new Map()),
        outForDeliverySince: jest.fn(async () =>
          opts.scanAt === undefined ? new Map() : new Map([[SHIP, opts.scanAt]]),
        ),
      } as never,
      { retryMissing: jest.fn(async () => ({ results: [], sawEverything: true })) } as never,
      {
        reprovisionShipment: jest.fn(),
        retryResellerMoneyRecalculation: jest.fn(),
      } as never,
      { dispatch: jest.fn(async () => undefined) } as never,
    );
    return { svc, claims, enqueue };
  }

  it('counts from the COURIER’S SCAN, not from when we recorded it', async () => {
    // Scanned out for delivery on the 8th; the order event was written a
    // minute ago, because the webhook that carried it had been stuck.
    const { svc, claims } = makeSweep({
      scanAt: new Date('2026-09-08T05:00:00Z'), // 10:30 IST, 8 Sep
      eventAt: new Date('2026-09-12T06:59:00Z'), // a minute ago
    });

    const summary = await svc.sweep(NOW);

    expect(summary.raised).toBe(1);
    // Four evenings have passed, capped at the configured three.
    expect(claims[0]?.['data']).toMatchObject({ nsaDayCount: 3 });
  });

  it('falls back to the order event when there is NO scan — a status set by hand', async () => {
    const { svc, claims } = makeSweep({ eventAt: new Date('2026-09-09T05:00:00Z') });

    const summary = await svc.sweep(NOW);

    expect(summary.raised).toBe(1);
    expect(claims[0]?.['data']).toMatchObject({ nsaDayCount: 3 });
  });

  it('raises nothing for a parcel with neither a scan nor an event', async () => {
    const { svc, claims } = makeSweep({});

    const summary = await svc.sweep(NOW);

    expect(summary.raised).toBe(0);
    expect(claims).toHaveLength(0);
  });

  it('does not flag a parcel scanned out this morning', async () => {
    const { svc, claims } = makeSweep({
      scanAt: new Date('2026-09-12T04:30:00Z'), // 10:00 IST today
      // …even though a STALE order event says it went out days ago.
      eventAt: new Date('2026-09-05T05:00:00Z'),
    });

    const summary = await svc.sweep(NOW);

    expect(summary.raised).toBe(0);
    expect(claims).toHaveLength(0);
  });

  const START = new Date('2026-09-12T04:30:00Z'); // out this morning
  const EVENING = new Date('2026-09-12T13:30:00Z'); // 19:00 IST, past the cutoff

  it('brings back a parcel that is stuck AGAIN, from night one, with nobody on it yet', async () => {
    // Last week: three nights, then the courier answered. The old count
    // used to keep this parcel off the list for ever.
    const { svc, claims, enqueue } = makeSweep({
      scanAt: START,
      flag: {
        nsaDayCount: 3,
        nsaRaisedAt: new Date('2026-09-05T13:00:00Z'),
        nsaClearedAt: new Date('2026-09-08T05:00:00Z'),
      },
    });
    const summary = await svc.sweep(EVENING);
    expect(summary.raised).toBe(1);
    expect(claims[0]?.['data']).toMatchObject({
      nsaDayCount: 1,
      nsaClearedAt: null,
      nsaRaisedAt: EVENING,
      nsaAcknowledgedAt: null,
      nsaNote: null,
    });
    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it('puts one back on the list the same night without telling the seller twice', async () => {
    const { svc, claims, enqueue } = makeSweep({
      scanAt: START,
      flag: {
        nsaDayCount: 1,
        nsaRaisedAt: new Date('2026-09-12T12:40:00Z'),
        nsaClearedAt: new Date('2026-09-12T13:00:00Z'),
      },
    });
    await svc.sweep(EVENING);
    expect(claims).toHaveLength(1);
    // Whoever took it earlier tonight still has it.
    expect(claims[0]?.['data']).toEqual({ nsaDayCount: 1, nsaClearedAt: null });
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('changes nothing on a second run the same evening', async () => {
    const { svc, claims } = makeSweep({
      scanAt: START,
      flag: {
        nsaDayCount: 1,
        nsaRaisedAt: new Date('2026-09-12T12:40:00Z'),
        nsaClearedAt: null,
      },
    });
    await svc.sweep(EVENING);
    expect(claims).toHaveLength(0);
  });
});

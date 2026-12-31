import {
  CourierPickupService,
  parcelRebookIssueKey,
} from '../../src/modules/courier-ops/services/courier-pickup.service';
import type { ParcelPickupOutcome } from '../../src/modules/courier-ops/services/courier-ops-dispatch.service';

/**
 * The hourly parcel check (2026-12-05).
 *
 * On 5 Dec nine of eleven Shiprocket pickups came back "Invalid Status
 * for pickup generation": they already had a pickup, or a cancelled one,
 * and two Blue Dart parcels had said "out for pickup" for five days. None
 * of that was visible. These pin that each such parcel is named in ONE
 * issue per warehouse, that the issue clears when the list empties, and
 * that nothing is booked while the courier's auto-pickup switch is off.
 */
type AnyArgs = Record<string, unknown>;

const WH = '0198f3c2-0000-7000-8000-00000000ware';
const DAY = 24 * 60 * 60 * 1000;

function make(opts: {
  autoOn: boolean;
  waiting: Array<{ id: string; order: string; awbDaysAgo: number }>;
  outcomes: Record<string, { outcome: ParcelPickupOutcome['outcome']; status: string | null }>;
  openKeys?: string[];
  lastSheet?: { createdAt: Date };
}) {
  const shipments = opts.waiting.map((w) => ({
    courierShipmentId: w.id,
    courierAccountId: 'acc-1',
    originWarehouseId: WH,
    awbNumber: `AWB-${w.id}`,
    awbGeneratedAt: new Date(Date.now() - w.awbDaysAgo * DAY),
    orderShipments: [{ order: { orderNumber: w.order } }],
  }));
  const findMany = jest.fn(async (_args: AnyArgs) => shipments);
  const requestPickup = jest.fn(
    async (input: { courierShipmentIds: string[]; checkOnly?: boolean }) => ({
      success: true,
      message: null,
      pickupId: null,
      scheduled: 0,
      failed: 0,
      parcels: input.courierShipmentIds.map((id) => ({
        courierShipmentId: id,
        outcome: opts.outcomes[id]?.outcome ?? 'BOOKED',
        courierStatus: opts.outcomes[id]?.status ?? null,
        message: null,
      })),
    }),
  );
  const raise = jest.fn(async (_i: AnyArgs) => ({ id: 'i', isNew: true }));
  const resolveByKey = jest.fn(async (_k: string, _n: string) => 1);
  const openDedupeKeys = jest.fn(async (prefix: string) =>
    (opts.openKeys ?? []).filter((k) => k.startsWith(prefix)),
  );
  const svc = new CourierPickupService(
    {
      client: {
        shipment: { findMany },
        systemSetting: {
          findUnique: jest.fn(async () => ({ valueBoolean: opts.autoOn })),
        },
        warehouse: { findFirst: jest.fn(async () => ({ name: 'Bengaluru DC' })) },
        pickBatch: { findFirst: jest.fn(async () => opts.lastSheet ?? null) },
      },
    } as never,
    { log: jest.fn(async () => undefined) } as never,
    {
      pickupCourierCodes: () => ['delhivery', 'shiprocket'],
      pickupSchedulesPerParcel: (c: string) => c === 'shiprocket',
      requestPickup,
    } as never,
    { raise, resolveByKey, openDedupeKeys } as never,
  );
  return { svc, requestPickup, raise, resolveByKey, findMany };
}

describe('CourierPickupService.checkWaitingParcels', () => {
  it('names every parcel nobody is coming for, in ONE issue per warehouse', async () => {
    const { svc, raise } = make({
      autoOn: true,
      waiting: [
        { id: '535', order: 'SD-2026-26-000535', awbDaysAgo: 5 },
        { id: '619', order: 'SD-2026-26-000619', awbDaysAgo: 5 },
        { id: '576', order: 'SD-2026-26-000576', awbDaysAgo: 5 },
        { id: '726', order: 'SD-2026-26-000726', awbDaysAgo: 1 },
        { id: '900', order: 'SD-2026-26-000900', awbDaysAgo: 0 },
      ],
      outcomes: {
        '535': { outcome: 'NEEDS_REBOOK', status: 'PICKUP EXCEPTION' },
        '619': { outcome: 'ALREADY_BOOKED', status: 'OUT FOR PICKUP' },
        '576': { outcome: 'ALREADY_BOOKED', status: 'PICKUP SCHEDULED' },
        '726': { outcome: 'ALREADY_BOOKED', status: 'OUT FOR PICKUP' },
        '900': { outcome: 'BOOKED', status: 'READY TO SHIP' },
      },
    });

    const r = await svc.checkWaitingParcels();

    expect(r.checked).toBe(5);
    expect(r.booked).toBe(1);
    expect(raise).toHaveBeenCalledTimes(1);
    const issue = raise.mock.calls[0]?.[0] as { dedupeKey: string; detail: string; title: string };
    expect(issue.dedupeKey).toBe(parcelRebookIssueKey('shiprocket', WH));
    expect(issue.title).toContain('2 shiprocket parcels at Bengaluru DC');
    // Cancelled/excepted, and "out for pickup" for days: both named.
    expect(issue.detail).toContain('SD-2026-26-000535 — PICKUP EXCEPTION');
    expect(issue.detail).toContain('SD-2026-26-000619 — still OUT FOR PICKUP');
    // A scheduled pickup, and a fresh "out for pickup", are not problems.
    expect(issue.detail).not.toContain('000576');
    expect(issue.detail).not.toContain('000726');
  });

  it('books nothing while the auto-pickup switch is off, and still reports', async () => {
    const { svc, requestPickup, raise } = make({
      autoOn: false,
      waiting: [{ id: '650', order: 'SD-2026-26-000650', awbDaysAgo: 3 }],
      outcomes: { '650': { outcome: 'NOT_BOOKED', status: 'READY TO SHIP' } },
    });

    await svc.checkWaitingParcels();

    expect(requestPickup.mock.calls[0]?.[0].checkOnly).toBe(true);
    const issue = raise.mock.calls[0]?.[0] as { detail: string };
    expect(issue.detail).toContain('SD-2026-26-000650 — READY TO SHIP, no pickup booked since');
  });

  it('clears the warehouse issue once nothing needs a rebook', async () => {
    const { svc, raise, resolveByKey } = make({
      autoOn: true,
      waiting: [{ id: '1', order: 'SD-1', awbDaysAgo: 1 }],
      outcomes: { '1': { outcome: 'ALREADY_BOOKED', status: 'PICKUP SCHEDULED' } },
    });

    await svc.checkWaitingParcels();

    expect(raise).not.toHaveBeenCalled();
    expect(resolveByKey).toHaveBeenCalledWith(
      parcelRebookIssueKey('shiprocket', WH),
      expect.any(String),
    );
  });

  it('clears an issue for a warehouse with nothing waiting any more', async () => {
    const stale = parcelRebookIssueKey('shiprocket', 'other-warehouse');
    const { svc, resolveByKey } = make({
      autoOn: true,
      waiting: [],
      outcomes: {},
      openKeys: [stale],
    });

    await svc.checkWaitingParcels();

    expect(resolveByKey).toHaveBeenCalledWith(stale, expect.any(String));
  });

  it('asks only per-parcel couriers, and counts a handed-over parcel as still waiting', async () => {
    const { svc, findMany } = make({ autoOn: true, waiting: [], outcomes: {} });

    await svc.checkWaitingParcels();

    expect(findMany).toHaveBeenCalledTimes(1);
    const where = (findMany.mock.calls[0]?.[0] as { where: AnyArgs }).where;
    expect(where.courierCode).toBe('shiprocket');
    expect(JSON.stringify(where.status)).toContain('HANDED_TO_COURIER');
    // A cancelled order's box is waiting for nobody (owner, 2026-12-06).
    const live = JSON.stringify(where.orderShipments);
    expect(live).toContain('DISPATCHED');
    expect(live).not.toContain('CANCELLED');
  });
});

describe('CourierPickupService.checkUnpackedParcels', () => {
  it('names each booked parcel that is not packed, and which are on no picking sheet', async () => {
    const { svc, raise, findMany } = make({
      autoOn: true,
      waiting: [{ id: '2485', order: 'SD-2026-26-002485', awbDaysAgo: 3 }],
      outcomes: {},
    });
    findMany.mockResolvedValueOnce([
      {
        awbNumber: '80221945882',
        awbGeneratedAt: new Date(Date.now() - 3 * DAY),
        pickBatchId: null,
        createdAt: new Date(Date.now() - 3 * DAY),
        originWarehouseId: WH,
        orderShipments: [{ order: { orderNumber: 'SD-2026-26-002485' } }],
      },
    ] as never);
    await svc.checkUnpackedParcels();
    const where = (findMany.mock.calls[0]?.[0] as { where: AnyArgs }).where;
    expect(where.packCompletedAt).toBeNull();
    const issue = raise.mock.calls[0]?.[0] as { detail: string; dedupeKey: string };
    expect(issue.dedupeKey).toBe(`pickup-unpacked:shiprocket:${WH}`);
    expect(issue.detail).toContain(
      'SD-2026-26-002485 — waybill made 3 days ago, on NO picking sheet',
    );
  });

  it('tells at once when the label came after the sheet; a fresh label with no sheet waits', async () => {
    const MIN = 60_000;
    const fresh = {
      awbNumber: '802',
      awbGeneratedAt: new Date(Date.now() - 20 * MIN),
      createdAt: new Date(Date.now() - 46 * MIN),
      pickBatchId: null,
      originWarehouseId: WH,
      orderShipments: [{ order: { orderNumber: 'SD-LATE' } }],
    };
    const missed = make({
      autoOn: true,
      waiting: [],
      outcomes: {},
      lastSheet: { createdAt: new Date(Date.now() - 44 * MIN) },
    });
    missed.findMany.mockResolvedValueOnce([fresh] as never);
    await missed.svc.checkUnpackedParcels();
    expect((missed.raise.mock.calls[0]?.[0] as { detail: string }).detail).toContain(
      'SD-LATE — waybill made 0 hours ago, on NO picking sheet: its label came after',
    );
    const noSheetYet = make({ autoOn: true, waiting: [], outcomes: {} });
    noSheetYet.findMany.mockResolvedValueOnce([fresh] as never);
    await noSheetYet.svc.checkUnpackedParcels();
    expect(noSheetYet.raise).not.toHaveBeenCalled();
  });

  it('clears the issue once everything booked is packed', async () => {
    const key = `pickup-unpacked:shiprocket:${WH}`;
    const { svc, raise, resolveByKey } = make({
      autoOn: true,
      waiting: [],
      outcomes: {},
      openKeys: [key],
    });
    await svc.checkUnpackedParcels();
    expect(raise).not.toHaveBeenCalled();
    expect(resolveByKey).toHaveBeenCalledWith(key, expect.any(String));
  });
});

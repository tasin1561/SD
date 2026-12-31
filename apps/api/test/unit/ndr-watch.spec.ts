/**
 * NdrWatchService — the Failed deliveries read of Delhivery's NDR panel
 * (2026-12-01). Same rule as the portal worker's old board alert; reads
 * only; finished / superseded parcels never show.
 */
import { NdrWatchService } from '../../src/modules/delivery-action/services/ndr-watch.service';

const NOW = new Date('2026-12-01T12:00:00.000Z');
const snap = (shipmentId: string, over: Record<string, unknown> = {}) => ({
  shipmentId,
  open: true,
  attemptsFailed: 1,
  attemptsMax: 3,
  deadlineDays: 3,
  remarkVerified: false,
  reasonText: null,
  readAt: new Date('2026-12-01T06:00:00.000Z'),
  ...over,
});
const ship = (id: string, n: number) => ({
  id,
  shipmentNumber: `SH-${n}`,
  awbNumber: `AWB${n}`,
  orderShipments: [
    {
      order: {
        id: `o${n}`,
        orderNumber: `SD-${n}`,
        recipientName: `R${n}`,
        recipientPhoneE164: `+91${n}`,
      },
    },
  ],
});

function make(snaps: unknown[], ships: unknown[], asked: unknown[] = [], byHand: unknown[] = []) {
  const findSnaps = jest.fn(async () => snaps);
  const findShips = jest.fn(async () => ships);
  const prisma = {
    client: {
      courierNdrPanelSnapshot: { findMany: findSnaps },
      shipment: { findMany: findShips },
      ndrActionRequest: { findMany: jest.fn(async () => asked) },
      auditLog: { findMany: jest.fn(async () => byHand) },
    },
  };
  return { svc: new NdrWatchService(prisma as never), findSnaps, findShips };
}

describe('NdrWatchService.list', () => {
  it('counts a retry a person asked for, but not one the courier refused', async () => {
    const at = new Date('2026-12-01T11:00:00.000Z');
    const press = (entityId: string, success: boolean) => ({
      entityId,
      createdAt: at,
      metadata: { ndrAction: 'RE-ATTEMPT', success },
    });
    const { svc } = make(
      [snap('a', { attemptsFailed: 2 }), snap('c', { deadlineDays: 0 })],
      [ship('a', 1), ship('c', 3)],
      [],
      [press('a', true), press('c', false)],
    );
    const rows = await svc.list(NOW);
    expect(rows.find((r) => r.shipmentId === 'a')?.retryAskedAt).toEqual(at);
    expect(rows.find((r) => r.shipmentId === 'c')?.retryAskedAt).toBeNull();
  });

  it('carries the phone to ring and the last re-attempt asked for', async () => {
    const at = new Date('2026-12-01T10:00:00.000Z');
    const { svc } = make(
      [snap('a', { attemptsFailed: 2 }), snap('c', { deadlineDays: 0 })],
      [ship('a', 1), ship('c', 3)],
      [{ shipmentId: 'a', submittedAt: at, status: 'SUBMITTED' }],
    );
    const rows = await svc.list(NOW);
    expect(rows.find((r) => r.shipmentId === 'a')).toMatchObject({
      recipientPhone: '+911',
      retryAskedAt: at,
      retryStatus: 'SUBMITTED',
    });
    expect(rows.find((r) => r.shipmentId === 'c')).toMatchObject({ retryAskedAt: null });
  });

  it('returns only parcels running out, with the facts and the order, most urgent first', async () => {
    const { svc, findShips } = make(
      [
        snap('a', { attemptsFailed: 2 }), // last attempt left, 3 days
        snap('b'), // 1/3 and 3 days: nothing yet
        snap('c', { deadlineDays: 0 }), // deadline today
        snap('d', { open: false, attemptsFailed: 2 }), // NDR closed
        snap('e', { attemptsFailed: null, deadlineDays: null }), // unread
      ],
      [ship('a', 1), ship('c', 3)],
    );
    const rows = await svc.list(NOW);
    expect(rows.map((r) => r.shipmentId)).toEqual(['c', 'a']);
    expect(rows[1]).toMatchObject({
      awbNumber: 'AWB1',
      orderId: 'o1',
      orderNumber: 'SD-1',
      conditions: ['last-attempt'],
      attemptsFailed: 2,
      attemptsMax: 3,
    });
    expect(rows[0]?.conditions).toEqual(['deadline']);
    // Only the running-out parcels are looked up, and only live ones.
    const where = (findShips.mock.calls[0] as unknown as [{ where: Record<string, unknown> }])[0]
      .where;
    expect(where).toMatchObject({
      id: { in: ['a', 'c'] },
      supersededAt: null,
      deletedAt: null,
    });
    expect(JSON.stringify(where.status)).toContain('DELIVERED');
  });

  it('a parcel the shipment read does not return (finished or superseded) is left out', async () => {
    const { svc } = make([snap('a', { attemptsFailed: 2 })], []);
    expect(await svc.list(NOW)).toEqual([]);
  });

  it('reads only fresh snapshots, newest per parcel, and skips the parcel read when none qualify', async () => {
    const { svc, findSnaps, findShips } = make([snap('b')], []);
    expect(await svc.list(NOW)).toEqual([]);
    const arg = (
      findSnaps.mock.calls[0] as unknown as [
        { where: { readAt: { gte: Date } }; distinct: string[] },
      ]
    )[0];
    expect(arg.distinct).toEqual(['shipmentId']);
    expect(arg.where.readAt.gte.toISOString()).toBe('2026-11-17T12:00:00.000Z');
    expect(findShips).not.toHaveBeenCalled();
  });
});

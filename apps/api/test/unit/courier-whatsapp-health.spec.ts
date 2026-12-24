import { ShipmentStatus } from '@skydrop/db';
import { CourierWhatsappHealthService } from '../../src/modules/courier-whatsapp/services/courier-whatsapp-health.service';
import { whatsappSweepShipmentWhere } from '../../src/modules/courier-whatsapp/sweep-eligibility';

type Args = { where: Record<string, unknown> };

function makeService(oldest: { nextReadAt: Date } | null) {
  const findFirstCheck = jest.fn(async (_a: Args) => oldest);
  const client = {
    courierWhatsappRead: { count: jest.fn(async () => 0), findFirst: jest.fn(async () => null) },
    courierWhatsappCheck: { findFirst: findFirstCheck },
    systemSetting: { findUnique: jest.fn(async () => null) },
  };
  return { svc: new CourierWhatsappHealthService({ client } as never), findFirstCheck };
}

describe('Oldest parcel waiting for a WhatsApp read', () => {
  const now = new Date('2026-12-24T08:00:00Z');

  it('only counts parcels the sweep still reads, never a parcel finished weeks ago', async () => {
    const { svc, findFirstCheck } = makeService(null);
    await svc.snapshot(now);
    const where = findFirstCheck.mock.calls[0]![0].where;
    expect(where['shipment']).toEqual(whatsappSweepShipmentWhere(now.getTime()));
    expect(where['lastOutcome']).toEqual({ not: 'HIDDEN' });
    expect(where['nextReadAt']).toEqual({ lte: now });
  });

  it('reports nothing overdue when no read-able parcel is due', async () => {
    const { svc } = makeService(null);
    expect((await svc.snapshot(now)).oldestDueMinutes).toBeNull();
  });

  it('reports the minutes a read-able parcel is overdue', async () => {
    const { svc } = makeService({ nextReadAt: new Date(now.getTime() - 90 * 60_000) });
    expect((await svc.snapshot(now)).oldestDueMinutes).toBe(90);
  });
});

describe('whatsappSweepShipmentWhere', () => {
  it('reads finished parcels only for the short tail after they finish', () => {
    const w = whatsappSweepShipmentWhere(Date.parse('2026-12-24T08:00:00Z'));
    const finished = (w.OR as Array<Record<string, unknown>>)[1]!;
    expect(finished['status']).toEqual({
      in: expect.arrayContaining([ShipmentStatus.DELIVERED, ShipmentStatus.RTO_DELIVERED]),
    });
    expect(finished['trackingEvents']).toBeDefined();
  });
});

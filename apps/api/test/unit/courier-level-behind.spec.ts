import { ConflictException } from '@nestjs/common';
import { OrderStatus } from '@skydrop/db';
import { CourierCatchUpBackfillService } from '../../src/modules/courier-catch-up/services/courier-catch-up-backfill.service';
import { TrackingStatusMappingService } from '../../src/modules/tracking-events/services/tracking-status-mapping.service';

/**
 * A scan is applied once. Six delivered parcels whose last step failed on
 * 27 Dec 2026 stood at "Out for delivery" for good; now every poll cycle
 * compares the order with its courier's latest scan.
 */
interface Row {
  order_id: string;
  order_number: string;
  order_status: string;
  has_admin_override: boolean;
  came_back: boolean;
  shipment_id: string;
  courier_code: string;
  scan_status: string;
  event_at: Date;
}
const row = (over: Partial<Row>): Row => ({
  order_id: 'o1',
  order_number: 'SD-1',
  order_status: 'out_for_delivery',
  has_admin_override: false,
  came_back: false,
  shipment_id: 's1',
  courier_code: 'shiprocket',
  scan_status: 'delivered',
  event_at: new Date('2026-12-18T15:00:00Z'),
  ...over,
});

function make(rows: Row[], opts: { enabled?: boolean; refuse?: boolean; open?: string[] } = {}) {
  const transition = jest.fn(async (_i: { to: OrderStatus; expectedFrom: OrderStatus }) => {
    if (opts.refuse) throw new ConflictException({ code: 'STALE_ORDER_STATUS' });
  });
  const raise = jest.fn(async (_i: { dedupeKey: string; title: string }) => undefined);
  const resolveByKey = jest.fn(async () => 1);
  const svc = new CourierCatchUpBackfillService(
    {
      client: {
        $queryRaw: async () => rows,
        order: { findUnique: async () => ({ status: OrderStatus.OUT_FOR_DELIVERY }) },
        shipment: { update: async () => ({}) },
      },
    } as never,
    new TrackingStatusMappingService(),
    {
      isEnabled: async () => opts.enabled ?? true,
      bringForward: async (i: { current: OrderStatus }) => i.current,
    } as never,
    { transitionStatus: transition } as never,
    { raise, resolveByKey, openDedupeKeys: async () => opts.open ?? [] } as never,
  );
  return { svc, transition, raise, resolveByKey };
}

describe('levelBehind — an order that did not follow its courier', () => {
  it('lands a delivery whose one attempt was lost', async () => {
    const t = make([row({})], { open: ['courier-ahead:old'] });
    expect(await t.svc.levelBehind()).toEqual({ moved: 1, stuck: 0 });
    expect(t.transition).toHaveBeenCalledWith(
      expect.objectContaining({
        to: OrderStatus.DELIVERED,
        expectedFrom: OrderStatus.OUT_FOR_DELIVERY,
      }),
    );
    expect(t.resolveByKey).toHaveBeenCalledWith('courier-ahead:old', expect.any(String));
  });

  it('leaves an order that is level, ahead, placed by hand, or came back to us', async () => {
    const t = make([
      row({ order_status: 'out_for_delivery', scan_status: 'out_for_delivery' }),
      row({ order_status: 'delivery_failed', scan_status: 'in_transit' }),
      row({ has_admin_override: true }),
      row({ came_back: true }),
    ]);
    expect(await t.svc.levelBehind()).toEqual({ moved: 0, stuck: 0 });
    expect(t.transition).not.toHaveBeenCalled();
  });

  it('names an order that still will not move', async () => {
    const t = make([row({})], { refuse: true });
    expect(await t.svc.levelBehind()).toEqual({ moved: 0, stuck: 1 });
    expect(t.raise.mock.calls[0]?.[0]).toMatchObject({
      dedupeKey: 'courier-ahead:o1',
      title: 'SD-1: the courier says delivered, Skydrop says out for delivery',
    });
  });

  it('does nothing while the catch-up switch is off', async () => {
    const t = make([row({})], { enabled: false });
    expect(await t.svc.levelBehind()).toEqual({ moved: 0, stuck: 0 });
    expect(t.transition).not.toHaveBeenCalled();
  });
});

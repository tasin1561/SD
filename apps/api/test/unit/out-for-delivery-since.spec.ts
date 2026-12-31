import { ShipmentStatus } from '@skydrop/db';
import { TrackingEventAppendService } from '../../src/modules/tracking-events/services/tracking-event-append.service';

const day = (d: number): Date => new Date(Date.UTC(2026, 11, d, 4));
const out = (d: number, shipmentId = 's1') => ({
  shipmentId,
  status: ShipmentStatus.OUT_FOR_DELIVERY,
  eventAt: day(d),
});
const failed = (d: number, shipmentId = 's1') => ({
  shipmentId,
  status: ShipmentStatus.DELIVERY_ATTEMPTED,
  eventAt: day(d),
});

function since(scans: unknown[], ids = ['s1']): Promise<Map<string, Date>> {
  const client = { trackingEvent: { findMany: jest.fn(async () => scans) } };
  return new TrackingEventAppendService({ client } as never).outForDeliverySince(ids);
}

describe('outForDeliverySince', () => {
  it('counts from the FIRST day out when the courier keeps re-loading it in silence', async () => {
    // SD-2026-26-001851, as its courier scanned it.
    const map = await since([out(26), out(28), out(29), out(30), out(31)]);
    expect(map.get('s1')).toEqual(day(26));
  });

  it('starts again after a failed try, which is the courier answering', async () => {
    expect((await since([out(26), failed(27), out(28), out(29)])).get('s1')).toEqual(day(28));
  });

  it('keeps the last date when nothing went out after the failed try', async () => {
    expect((await since([out(26), failed(27)])).get('s1')).toEqual(day(26));
  });

  it('keeps shipments apart, and leaves one with no scan out of the map', async () => {
    const map = await since([out(26), out(27, 's2'), failed(28), out(29)], ['s1', 's2', 's3']);
    expect(map.get('s1')).toEqual(day(29));
    expect(map.get('s2')).toEqual(day(27));
    expect(map.has('s3')).toBe(false);
  });
});

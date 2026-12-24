import { ConflictException } from '@nestjs/common';
import { OrderStatus, RtoDisposition, RtoItemCondition } from '@skydrop/db';
import { RtoBulkService } from '../../src/modules/warehouse-rto/services/rto-bulk.service';

function makeService(opts: { refuseFinalizeFor?: string; refuseReceiveFor?: string } = {}) {
  const receive = jest.fn(async (awb: string) => {
    if (awb === opts.refuseReceiveFor) {
      throw new ConflictException({ code: 'RTO_NOT_RETURNING', message: 'not coming back' });
    }
    return { shipmentId: `s-${awb}`, status: OrderStatus.RTO_RECEIVED };
  });
  const loadShipment = jest.fn(async (id: string) => ({
    items: [
      { shipmentItemId: `${id}-1`, rtoCondition: null, rtoDisposition: null },
      {
        shipmentItemId: `${id}-2`,
        rtoCondition: RtoItemCondition.DAMAGED,
        rtoDisposition: RtoDisposition.WRITE_OFF,
      },
    ],
  }));
  const inspect = jest.fn(async () => ({}));
  const finalize = jest.fn(async (id: string) => {
    if (id === `s-${opts.refuseFinalizeFor}`) {
      throw new ConflictException({ code: 'RTO_NO_DAMAGED_BIN', message: 'no damaged bin' });
    }
    return { status: OrderStatus.RTO_RESTOCKED };
  });
  const svc = new RtoBulkService(
    { receive } as never,
    { loadShipment } as never,
    { inspect } as never,
    { finalize } as never,
  );
  return { svc, receive, inspect, finalize };
}

describe('RtoBulkService', () => {
  it('receives only, when not finishing', async () => {
    const { svc, receive, finalize } = makeService();
    const r = await svc.run(['A1', 'A2', 'A1', ' '], false, 'staff');
    expect(receive).toHaveBeenCalledTimes(2);
    expect(finalize).not.toHaveBeenCalled();
    expect(r).toMatchObject({ received: 2, finished: 0, failed: 0 });
  });

  it('marks only undecided lines good and finishes each return', async () => {
    const { svc, inspect, finalize } = makeService();
    const r = await svc.run(['A1'], true, 'staff');
    expect(inspect).toHaveBeenCalledTimes(1);
    expect(inspect).toHaveBeenCalledWith(
      's-A1-1',
      { condition: RtoItemCondition.GOOD, disposition: RtoDisposition.RESTOCK, notes: null },
      'staff',
      undefined,
    );
    expect(finalize).toHaveBeenCalledWith('s-A1', 'staff', undefined);
    expect(r.rows[0]).toMatchObject({
      ok: true,
      reached: 'FINISHED',
      orderStatus: 'RTO_RESTOCKED',
    });
  });

  it('reports a refused parcel by name and carries on with the rest', async () => {
    const { svc } = makeService({ refuseFinalizeFor: 'A2', refuseReceiveFor: 'A3' });
    const r = await svc.run(['A1', 'A2', 'A3'], true, 'staff');
    expect(r.rows.map((x) => [x.awbNumber, x.ok, x.reached, x.code])).toEqual([
      ['A1', true, 'FINISHED', null],
      ['A2', false, 'RECEIVED', 'RTO_NO_DAMAGED_BIN'],
      ['A3', false, 'NONE', 'RTO_NOT_RETURNING'],
    ]);
    expect(r).toMatchObject({ received: 2, finished: 1, failed: 2 });
  });
});

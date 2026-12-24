import { OrderStatus, SellerStoreKind } from '@skydrop/db';
import {
  CustomerReputationService,
  UNPACKED_OPEN_STATUSES,
} from '../../src/modules/order/services/customer-reputation.service';

type Where = Record<string, unknown>;

function makeService(rows: unknown[] = []) {
  const findMany = jest.fn(async (_args: { where: Where }) => rows);
  const svc = new CustomerReputationService({ client: { order: { findMany } } } as never);
  return { svc, findMany };
}

describe('findPlacedOrdersWithRef — a re-uploaded sheet', () => {
  const now = new Date('2026-12-24T06:00:00Z');

  it('matches reference, phone and PIN on orders past packing, last 30 days, not cancelled', async () => {
    const { svc, findMany } = makeService();
    await svc.findPlacedOrdersWithRef('s1', 'Sabir GT8', '+919002135551', '721253', undefined, now);
    const where = findMany.mock.calls[0]![0].where;
    expect(where).toMatchObject({
      sellerId: 's1',
      sellerOrderRef: 'Sabir GT8',
      recipientPhoneE164: '+919002135551',
      recipientPostalCode: '721253',
      deletedAt: null,
    });
    expect((where['createdAt'] as { gte: Date }).gte.toISOString()).toBe(
      '2026-11-24T06:00:00.000Z',
    );
    const notIn = (where['status'] as { notIn: OrderStatus[] }).notIn;
    expect(notIn).toEqual(
      expect.arrayContaining([...UNPACKED_OPEN_STATUSES, OrderStatus.CANCELLED]),
    );
    expect(notIn).not.toContain(OrderStatus.PACKED);
  });

  it('is scoped to the store for a member-store upload', async () => {
    const { svc, findMany } = makeService();
    await svc.findPlacedOrdersWithRef(
      's1',
      'R1',
      '+91',
      '700001',
      { kind: 'STORE', storeId: 'st1' },
      now,
    );
    expect(findMany.mock.calls[0]![0].where).toMatchObject({
      storeId: 'st1',
      storeKind: SellerStoreKind.RESELLER,
    });
  });

  it('never looks anything up for a blank reference', async () => {
    const { svc, findMany } = makeService();
    expect(await svc.findPlacedOrdersWithRef('s1', '  ', '+91', '700001')).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });
});

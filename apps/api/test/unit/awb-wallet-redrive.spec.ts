import {
  AwbWalletRedriveService,
  REDRIVE_MAX_PER_ACCOUNT,
} from '../../src/modules/courier-awb/services/awb-wallet-redrive.service';

/**
 * A topped-up courier wallet books the parcels that waited on it
 * (owner, 2026-12-17): before, labels came only when the stalled-order
 * sweep came round, a day later.
 */
type Link = { orderId: string; shipment: { courierCode: string; courierAccountId: string } };
type JobResult = 'GENERATED' | 'ERROR' | 'SUPERSEDED';

function make(opts: {
  links: Link[];
  balances: Record<string, number | null>;
  results?: Record<string, JobResult>;
}) {
  const asked: string[] = [];
  const reads: string[] = [];
  let where: Record<string, unknown> = {};
  const prisma = {
    client: {
      orderShipment: {
        findMany: async (a: { where: Record<string, unknown> }) => {
          where = a.where;
          return opts.links;
        },
      },
    },
  };
  const opsDispatch = {
    pickupCourierCodes: () => ['delhivery', 'shiprocket'],
    readWalletBalance: async (code: string, account: string) => {
      reads.push(`${code}:${account}`);
      return opts.balances[`${code}:${account}`] ?? null;
    },
  };
  const awbJob = {
    processOrder: async (orderId: string) => {
      asked.push(orderId);
      return { orderId, shipmentId: 's', result: opts.results?.[orderId] ?? 'GENERATED' };
    },
  };
  const svc = new AwbWalletRedriveService(prisma as never, opsDispatch as never, awbJob as never);
  return { svc, asked, reads, where: () => where };
}

const link = (orderId: string, code = 'shiprocket', account = 'a1'): Link => ({
  orderId,
  shipment: { courierCode: code, courierAccountId: account },
});

describe('AwbWalletRedriveService.sweep', () => {
  it('nothing waiting: no balance read, no booking', async () => {
    const t = make({ links: [], balances: {} });
    expect(await t.svc.sweep()).toEqual({ waiting: 0, accountsTooLow: 0, tried: 0, booked: 0 });
    expect(t.reads).toEqual([]);
  });

  it('a topped-up wallet books every waiting parcel on it', async () => {
    const t = make({ links: [link('o1'), link('o2')], balances: { 'shiprocket:a1': 5000 } });
    const r = await t.svc.sweep();
    expect(t.asked).toEqual(['o1', 'o2']);
    expect(r).toMatchObject({ tried: 2, booked: 2 });
  });

  it('a wallet still too low: one read, nothing booked', async () => {
    const t = make({ links: [link('o1')], balances: { 'shiprocket:a1': 35.36 } });
    const r = await t.svc.sweep();
    expect(t.asked).toEqual([]);
    expect(t.reads).toEqual(['shiprocket:a1']);
    expect(r.accountsTooLow).toBe(1);
  });

  it('a courier with no wallet is left to the stall sweep', async () => {
    const t = make({ links: [link('o1', 'delhivery', 'd1')], balances: {} });
    await t.svc.sweep();
    expect(t.asked).toEqual([]);
  });

  it('stops on an account at the first failure (wallet ran dry, courier down)', async () => {
    const t = make({
      links: [link('o1'), link('o2'), link('o3')],
      balances: { 'shiprocket:a1': 5000 },
      results: { o2: 'ERROR' },
    });
    await t.svc.sweep();
    expect(t.asked).toEqual(['o1', 'o2']);
  });

  it('a refusal the job routed out does not stop the run', async () => {
    const t = make({
      links: [link('o1'), link('o2')],
      balances: { 'shiprocket:a1': 5000 },
      results: { o1: 'SUPERSEDED' },
    });
    await t.svc.sweep();
    expect(t.asked).toEqual(['o1', 'o2']);
  });

  it('asks for at most a bounded number per account per run', async () => {
    const links = Array.from({ length: REDRIVE_MAX_PER_ACCOUNT + 5 }, (_, i) => link(`o${i}`));
    const t = make({ links, balances: { 'shiprocket:a1': 50_000 } });
    await t.svc.sweep();
    expect(t.asked).toHaveLength(REDRIVE_MAX_PER_ACCOUNT);
  });

  it('only live, waybill-less shipments between ten minutes and a week old', async () => {
    const now = new Date('2026-12-17T12:00:00Z');
    const t = make({ links: [], balances: {} });
    await t.svc.sweep(now);
    const shipment = t.where()['shipment'] as Record<string, unknown>;
    expect(shipment).toMatchObject({ awbNumber: null, supersededAt: null, deletedAt: null });
    const created = shipment['createdAt'] as { lt: Date; gte: Date };
    expect(created.lt).toEqual(new Date('2026-12-17T11:50:00Z'));
    expect(created.gte).toEqual(new Date('2026-12-10T12:00:00Z'));
  });
});

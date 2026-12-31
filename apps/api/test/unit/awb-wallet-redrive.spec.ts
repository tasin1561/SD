import {
  AwbWalletRedriveService,
  REDRIVE_MAX_PER_ACCOUNT,
} from '../../src/modules/courier-awb/services/awb-wallet-redrive.service';

/**
 * A topped-up courier wallet books the parcels that waited on it
 * (owner, 2026-12-17): before, labels came only when the stalled-order
 * sweep came round, a day later.
 */
type Link = {
  orderId: string;
  shipment: { courierCode: string; courierAccountId: string; createdAt?: Date };
};
type JobResult = 'GENERATED' | 'ERROR' | 'SUPERSEDED';

function make(opts: {
  links: Link[];
  balances: Record<string, number | null>;
  results?: Record<string, JobResult>;
  openAlerts?: string[];
  error?: string;
  /** Orders whose confirmation-time tries are still going. */
  busy?: string[];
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
      return {
        orderId,
        shipmentId: 's',
        result: opts.results?.[orderId] ?? 'GENERATED',
        error: opts.error,
      };
    },
  };
  const raised: Array<{ dedupeKey: string; detail: string }> = [];
  const resolved: string[] = [];
  const issues = {
    raise: async (i: { dedupeKey: string; detail: string }) => {
      raised.push(i);
    },
    openDedupeKeys: async (prefix: string) =>
      (opts.openAlerts ?? []).filter((k) => k.startsWith(prefix)),
    resolveByKey: async (key: string) => {
      resolved.push(key);
      return 1;
    },
  };
  const svc = new AwbWalletRedriveService(
    prisma as never,
    opsDispatch as never,
    awbJob as never,
    issues as never,
    { isOrderBusy: async (id: string) => opts.busy?.includes(id) ?? false } as never,
  );
  return { svc, asked, reads, raised, resolved, where: () => where };
}

const link = (orderId: string, code = 'shiprocket', account = 'a1'): Link => ({
  orderId,
  shipment: { courierCode: code, courierAccountId: account, createdAt: new Date() },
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

  it('one parcel that fails does not block the labels behind it', async () => {
    const t = make({
      links: [link('o1'), link('o2'), link('o3')],
      balances: { 'shiprocket:a1': 5000 },
      results: { o1: 'ERROR' },
    });
    const r = await t.svc.sweep();
    expect(t.asked).toEqual(['o1', 'o2', 'o3']);
    expect(r.booked).toBe(2);
  });

  it('gives up on an account after three failures, and at once on a dry wallet', async () => {
    const links = ['o1', 'o2', 'o3', 'o4', 'o5'].map((o) => link(o));
    const down = make({
      links,
      balances: { 'shiprocket:a1': 5000 },
      results: { o1: 'ERROR', o2: 'ERROR', o3: 'ERROR' },
    });
    await down.svc.sweep();
    expect(down.asked).toEqual(['o1', 'o2', 'o3']);
    const dry = make({
      links,
      balances: { 'shiprocket:a1': 5000 },
      results: { o1: 'ERROR' },
      error: 'WALLET_EMPTY: top up the Shiprocket wallet',
    });
    await dry.svc.sweep();
    expect(dry.asked).toEqual(['o1']);
  });

  it('a label still missing after five minutes is told to a person, with the reason', async () => {
    const now = new Date('2026-12-31T10:00:00Z');
    const waiting = (orderId: string, minutes: number): Link => ({
      orderId,
      shipment: {
        courierCode: 'shiprocket',
        courierAccountId: 'a1',
        createdAt: new Date(now.getTime() - minutes * 60_000),
      },
    });
    const t = make({
      links: [waiting('old', 6), waiting('new', 3)],
      balances: { 'shiprocket:a1': 5000 },
      results: { old: 'ERROR', new: 'ERROR' },
      error: 'courier is not available',
      openAlerts: ['awb-late:gone'],
    });
    await t.svc.sweep(now);
    expect(t.raised.map((r) => r.dedupeKey)).toEqual(['awb-late:old']);
    expect(t.raised[0]!.detail).toContain('courier is not available');
    expect(t.resolved).toContain('awb-late:gone');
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

  it('only live, waybill-less shipments between a minute and a week old', async () => {
    const now = new Date('2026-12-17T12:00:00Z');
    const t = make({ links: [], balances: {} });
    await t.svc.sweep(now);
    const shipment = t.where()['shipment'] as Record<string, unknown>;
    expect(shipment).toMatchObject({ awbNumber: null, supersededAt: null, deletedAt: null });
    const created = shipment['createdAt'] as { lt: Date; gte: Date };
    expect(created.lt).toEqual(new Date('2026-12-17T11:59:00Z'));
    expect(created.gte).toEqual(new Date('2026-12-10T12:00:00Z'));
  });

  it('a short wallet raises one alert with the top-up and the fallback window', async () => {
    const t = make({ links: [link('o1'), link('o2')], balances: { 'shiprocket:a1': 35 } });
    await t.svc.sweep();
    expect(t.raised).toHaveLength(1);
    expect(t.raised[0]!.dedupeKey).toBe('courier-wallet-short:shiprocket:a1');
    expect(t.raised[0]!.detail).toContain('₹35.00');
    expect(t.raised[0]!.detail).toContain('Top up about ₹200');
    expect(t.raised[0]!.detail).toContain('after 30 minutes');
  });

  it('a short wallet sends parcels that waited 30 minutes on to the alternate courier', async () => {
    const now = new Date('2026-12-24T12:00:00Z');
    const old = {
      ...link('o-old'),
      shipment: { ...link('o-old').shipment, createdAt: new Date('2026-12-24T11:20:00Z') },
    };
    const young = {
      ...link('o-new'),
      shipment: { ...link('o-new').shipment, createdAt: new Date('2026-12-24T11:50:00Z') },
    };
    const t = make({ links: [old, young], balances: { 'shiprocket:a1': 10 } });
    const r = await t.svc.sweep(now);
    expect(t.asked).toEqual(['o-old']);
    expect(r).toMatchObject({ accountsTooLow: 1, tried: 1 });
  });

  it('closes the alert once the wallet can pay again', async () => {
    const t = make({
      links: [link('o1')],
      balances: { 'shiprocket:a1': 5000 },
      openAlerts: ['courier-wallet-short:shiprocket:a1'],
    });
    await t.svc.sweep();
    expect(t.raised).toHaveLength(0);
    expect(t.resolved).toEqual(['courier-wallet-short:shiprocket:a1']);
  });

  it('never books an order whose first tries are still going', async () => {
    const t = make({
      links: [link('o1'), link('o2')],
      balances: { 'shiprocket:a1': 5000 },
      busy: ['o1'],
    });
    await t.svc.sweep();
    expect(t.asked).toEqual(['o2']);
  });

  it('a parcel refused for half an hour is asked every fifth minute, and its alert stays', async () => {
    const at = (iso: string) => ({
      now: new Date(iso),
      t: make({
        links: [
          {
            orderId: 'o1',
            shipment: {
              courierCode: 'shiprocket',
              courierAccountId: 'a1',
              createdAt: new Date('2026-12-31T09:00:00Z'),
            },
          },
        ],
        balances: { 'shiprocket:a1': 5000 },
        results: { o1: 'ERROR' },
        openAlerts: ['awb-late:o1'],
      }),
    });
    const between = at('2026-12-31T10:03:00Z');
    await between.t.svc.sweep(between.now);
    expect(between.t.asked).toEqual([]);
    expect(between.t.resolved).not.toContain('awb-late:o1');
    const fifth = at('2026-12-31T10:05:00Z');
    await fifth.t.svc.sweep(fifth.now);
    expect(fifth.t.asked).toEqual(['o1']);
  });
});

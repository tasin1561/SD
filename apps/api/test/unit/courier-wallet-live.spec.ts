import {
  CourierWalletLiveService,
  LIVE_KEY_PREFIX,
  LIVE_TTL_SECONDS,
} from '../../src/modules/courier-wallet/services/courier-wallet-live.service';
import { CourierWalletReadService } from '../../src/modules/courier-wallet/services/courier-wallet-read.service';

/**
 * Courier wallet balances every 20 minutes where the courier answers
 * (owner, 2026-12-18). Kept in Redis, so the nightly snapshots the cost
 * sync explains movements against are untouched.
 */
function fakeRedis() {
  const store = new Map<string, string>();
  const sets: Array<{ key: string; ttl: number }> = [];
  return {
    store,
    sets,
    client: {
      set: async (key: string, value: string, _ex: string, ttl: number) => {
        store.set(key, value);
        sets.push({ key, ttl });
        return 'OK';
      },
      mget: async (...keys: string[]) => keys.map((k) => store.get(k) ?? null),
    },
  };
}

const accounts = [
  { id: 'sr-1', courier: { code: 'shiprocket' } },
  { id: 'dl-1', courier: { code: 'delhivery' } },
];

function live(balances: Record<string, number | null | Error>) {
  const redis = fakeRedis();
  const prisma = { client: { courierAccount: { findMany: async () => accounts } } };
  const ops = {
    readWalletBalance: async (_code: string, id: string) => {
      const v = balances[id];
      if (v instanceof Error) throw v;
      return v ?? null;
    },
  };
  return {
    svc: new CourierWalletLiveService(prisma as never, redis as never, ops as never),
    redis,
  };
}

describe('CourierWalletLiveService', () => {
  it('stores a reading for a courier with a balance API, with a TTL', async () => {
    const t = live({ 'sr-1': 4250.5, 'dl-1': null });
    const now = new Date('2026-12-18T04:20:00Z');
    expect(await t.svc.poll(now)).toEqual({ read: 1, failed: 0 });
    expect(JSON.parse(t.redis.store.get(`${LIVE_KEY_PREFIX}sr-1`) as string)).toEqual({
      balanceInr: '4250.50',
      capturedAt: now.toISOString(),
    });
    expect(t.redis.sets[0]?.ttl).toBe(LIVE_TTL_SECONDS);
  });

  it('a courier with no balance API keeps its nightly read', async () => {
    const t = live({ 'sr-1': null, 'dl-1': null });
    await t.svc.poll();
    expect(t.redis.store.size).toBe(0);
  });

  it('one account failing does not stop the others', async () => {
    const t = live({ 'sr-1': new Error('timeout'), 'dl-1': 900 });
    expect(await t.svc.poll()).toEqual({ read: 1, failed: 1 });
  });
});

describe('CourierWalletReadService.accounts — live over nightly', () => {
  function read(opts: {
    nightly: { balanceInr: number; capturedAt: Date } | null;
    live: { balanceInr: string; capturedAt: string } | null;
  }) {
    const dec = (n: number) => ({ toFixed: (d: number) => n.toFixed(d) });
    const prisma = {
      client: {
        courierAccount: {
          findMany: async () => [
            {
              id: 'sr-1',
              label: 'Shiprocket - primary',
              courier: { code: 'shiprocket' },
              walletBalances:
                opts.nightly === null
                  ? []
                  : [
                      {
                        balanceInr: dec(opts.nightly.balanceInr),
                        capturedAt: opts.nightly.capturedAt,
                        totalCreditInr: null,
                        totalDebitInr: null,
                      },
                    ],
            },
          ],
        },
        courierWalletRecharge: { groupBy: async () => [] },
      },
    };
    const liveSvc = {
      readings: async () => new Map(opts.live === null ? [] : [['sr-1', opts.live]]),
    };
    return new CourierWalletReadService(prisma as never, liveSvc as never).accounts();
  }

  it('a fresher live reading wins and says so', async () => {
    const [a] = await read({
      nightly: { balanceInr: 35.36, capturedAt: new Date('2026-12-17T22:20:00Z') },
      live: { balanceInr: '5035.36', capturedAt: '2026-12-18T04:20:00.000Z' },
    });
    expect(a).toMatchObject({ balanceInr: '5035.36', balanceSource: 'LIVE' });
  });

  it('no live reading: the nightly figure, marked NIGHTLY', async () => {
    const [a] = await read({
      nightly: { balanceInr: 35.36, capturedAt: new Date('2026-12-17T22:20:00Z') },
      live: null,
    });
    expect(a).toMatchObject({ balanceInr: '35.36', balanceSource: 'NIGHTLY' });
  });

  it('never read is null, not zero', async () => {
    const [a] = await read({ nightly: null, live: null });
    expect(a).toMatchObject({ balanceInr: null, balanceSource: null });
  });
});

import { isWalletRefusal } from '../../src/modules/courier-shiprocket/services/shiprocket-client.service';
import {
  CourierPickupService,
  walletLowIssueKey,
} from '../../src/modules/courier-ops/services/courier-pickup.service';

/**
 * An empty Shiprocket wallet (2026-12-05): a refusal that only needs a
 * top-up must never read as "will not carry", and a low wallet must be
 * said out loud before bookings start failing.
 */
describe('isWalletRefusal', () => {
  it.each([
    ['generate/pickup failed (400): Insufficient balance in wallet', true],
    ['Please recharge your wallet to continue', true],
    ['assign/awb failed (400): Your wallet balance is low', true],
    ['Pincode not serviceable', false],
    ['assign/awb failed (500): Internal Server Error', false],
  ])('%s → %s', (message, expected) => {
    expect(isWalletRefusal(message)).toBe(expected);
  });
});

type AnyArgs = Record<string, unknown>;

function make(opts: { balance: number | null; floor?: string; spentLast14Days?: string | null }) {
  const raise = jest.fn(async (_i: AnyArgs) => ({ id: 'i', isNew: true }));
  const resolveByKey = jest.fn(async (_k: string, _n: string) => 1);
  const svc = new CourierPickupService(
    {
      client: {
        courierAccount: {
          findMany: jest.fn(async (args: { where: { courier: { code: string } } }) =>
            args.where.courier.code === 'shiprocket'
              ? [{ id: 'acc-sr', label: 'Shiprocket main' }]
              : [],
          ),
        },
        systemSetting: {
          findUnique: jest.fn(async () => ({ valueDecimal: opts.floor ?? '1000.00' })),
        },
        shipment: {
          aggregate: jest.fn(async () => ({
            _sum: { actualCourierCostInr: opts.spentLast14Days ?? null },
          })),
        },
      },
    } as never,
    { log: jest.fn() } as never,
    {
      pickupCourierCodes: () => ['delhivery', 'shiprocket'],
      readWalletBalance: jest.fn(async (code: string) =>
        code === 'shiprocket' ? opts.balance : null,
      ),
    } as never,
    { raise, resolveByKey, openDedupeKeys: jest.fn(async () => []) } as never,
  );
  return { svc, raise, resolveByKey };
}

describe('CourierPickupService.checkWallets', () => {
  it('warns below three days of spend even when above the fixed floor', async () => {
    // ₹14,000 over 14 days = ₹1,000 a day → warn below ₹3,000.
    const { svc, raise } = make({ balance: 2500, spentLast14Days: '14000' });
    const [w] = await svc.checkWallets();
    expect(w?.low).toBe(true);
    expect(w?.warnBelowInr).toBe('3000.00');
    const issue = raise.mock.calls[0]?.[0] as {
      dedupeKey: string;
      severity: string;
      title: string;
    };
    expect(issue.dedupeKey).toBe(walletLowIssueKey('shiprocket', 'acc-sr'));
    expect(issue.severity).toBe('HIGH');
    expect(issue.title).toContain('about 2.5 days');
  });

  it('is CRITICAL under one day of spend', async () => {
    const { svc, raise } = make({ balance: 400, spentLast14Days: '14000' });
    await svc.checkWallets();
    expect((raise.mock.calls[0]?.[0] as { severity: string }).severity).toBe('CRITICAL');
  });

  it('clears the issue once topped up', async () => {
    const { svc, raise, resolveByKey } = make({ balance: 9000, spentLast14Days: '14000' });
    await svc.checkWallets();
    expect(raise).not.toHaveBeenCalled();
    expect(resolveByKey).toHaveBeenCalledWith(
      walletLowIssueKey('shiprocket', 'acc-sr'),
      expect.any(String),
    );
  });

  it('uses the floor when there is no spend history', async () => {
    const { svc, raise } = make({ balance: 800, floor: '1000.00', spentLast14Days: null });
    const [w] = await svc.checkWallets();
    expect(w?.warnBelowInr).toBe('1000.00');
    expect(raise).toHaveBeenCalledTimes(1);
  });

  it('an unreadable balance raises nothing', async () => {
    const { svc, raise, resolveByKey } = make({ balance: null });
    expect(await svc.checkWallets()).toEqual([]);
    expect(raise).not.toHaveBeenCalled();
    expect(resolveByKey).not.toHaveBeenCalled();
  });
});

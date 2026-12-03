import { raiseLedgerFindings } from '../../src/modules/courier-portal/services/ledger-findings';
import type { WalletImportResult } from '../../src/modules/wallet-ledger/services/wallet-import.service';

/**
 * "N of our parcels net below zero" closes itself once nothing is short.
 *
 * 3 Dec 2026: a week of seven-day reads raised it for 70 parcels whose
 * charges fell before the window; the 90-day read that netted all of them
 * left it open, because the finding had a raise and no clear.
 */
function run(incomplete: number, dryRun = false) {
  const raise = jest.fn(async () => ({ id: 'i', isNew: true }));
  const resolveByKey = jest.fn(async () => 1);
  const result = {
    incompleteHistory: incomplete,
    incomplete: Array.from({ length: incomplete }, (_, i) => ({
      awbNumber: `A${i}`,
      netInr: '-1.37',
    })),
    mutated: [],
    missing: [],
    txnsMutated: 0,
    txnsMissing: 0,
    dryRun,
  } as unknown as WalletImportResult;
  const go = raiseLedgerFindings({ raise, resolveByKey } as never, {
    courierName: 'Delhivery',
    source: 'WalletSyncService',
    account: { id: 'acct-1', label: 'Delhivery — primary' },
    result,
  });
  return { go, raise, resolveByKey };
}

describe('the below-zero finding', () => {
  it('is raised while parcels are short', async () => {
    const { go, raise, resolveByKey } = run(70);
    await go;
    expect(raise).toHaveBeenCalledWith(
      expect.objectContaining({ dedupeKey: 'wallet-negative-net:acct-1' }),
    );
    expect(resolveByKey).not.toHaveBeenCalledWith('wallet-negative-net:acct-1', expect.anything());
  });

  it('closes itself on a read that leaves none short', async () => {
    const { go, resolveByKey } = run(0);
    await go;
    expect(resolveByKey).toHaveBeenCalledWith('wallet-negative-net:acct-1', expect.any(String));
  });

  it('but not on a dry run, which nets against a ledger it did not write', async () => {
    const { go, resolveByKey } = run(0, true);
    await go;
    expect(resolveByKey).not.toHaveBeenCalledWith('wallet-negative-net:acct-1', expect.anything());
  });
});

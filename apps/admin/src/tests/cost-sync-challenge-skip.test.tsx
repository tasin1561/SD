/**
 * /cost-sync: a night the Delhivery sync SKIPPED because a sign-in check
 * was open must not read "Worked".
 *
 * From 28 Oct to 3 Dec 2026 every nightly run was skipped that way — no
 * error, no rows — and the page showed a green "Worked" for each, so the
 * five missing weeks of costs were invisible on the page made to show
 * whether the costs are moving.
 */
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { ToastProvider } from '@skydrop/ui/app/toast';
import { CostSyncIndex } from '@/app/(authed)/cost-sync/_components/cost-sync-index';
import { buildFetchMock, renderWithProviders } from './helpers';

const account = (over: Record<string, unknown>) => ({
  label: 'Delhivery — primary',
  courierAccountId: 'acct-1',
  error: null,
  outcome: 'READ',
  fileBytes: null,
  rowsRead: null,
  awbsInFile: null,
  unknownAwbs: null,
  forwardWritten: null,
  rtoWritten: null,
  revised: null,
  unchanged: null,
  sumInr: null,
  statedTotalInr: null,
  totalsAgree: null,
  periodFrom: null,
  periodTo: null,
  coveredDays: null,
  rangeApplied: null,
  dryRun: null,
  writes: [],
  writesTruncated: 0,
  txnsMissing: 0,
  failureArtifact: null,
  ...over,
});

const run = (at: string, acc: Record<string, unknown>) => ({
  at,
  ok: true,
  skipped: null,
  wrote: true,
  windowDays: 90,
  accounts: [account(acc)],
});

function panel(last: ReturnType<typeof run>, history: ReturnType<typeof run>[]) {
  return {
    enabled: true,
    writesEnabled: true,
    windowDays: 90,
    schedule: '40 2 * * *',
    last,
    history,
    cost: {
      dispatched: 10,
      withForwardCost: 1,
      returned: 0,
      withRtoCost: 0,
      forwardTotalInr: '0.00',
      rtoTotalInr: '0.00',
    },
  };
}

function render(body: unknown) {
  const f = buildFetchMock([
    {
      match: /\/api\/admin\/courier-portal\/wallet-sync$/,
      responses: [{ status: 200, body }],
    },
  ]);
  renderWithProviders(
    <ToastProvider>
      <CostSyncIndex />
    </ToastProvider>,
    { fetchImpl: f },
  );
}

describe('a night skipped for an open sign-in check', () => {
  it('says skipped — on the last run and in the history — never "Worked"', async () => {
    const skipped = run('2026-12-02T21:10:00.000Z', { outcome: 'CHALLENGE' });
    render(panel(skipped, [skipped, run('2026-12-01T21:10:00.000Z', { outcome: 'CHALLENGE' })]));

    expect((await screen.findAllByText('Skipped — sign-in check open')).length).toBeGreaterThan(1);
    expect(screen.queryByText('Worked')).toBeNull();
    expect(screen.getByText(/nothing was read this night/i)).toBeTruthy();
  });

  it('a night that read the file still says Worked', async () => {
    const read = run('2026-12-03T04:23:22.000Z', {
      outcome: 'READ',
      rowsRead: 3568,
      awbsInFile: 2152,
      unknownAwbs: 0,
      forwardWritten: 253,
      rtoWritten: 5,
      revised: 0,
      periodFrom: '2026-11-25T18:32:28.000Z',
      periodTo: '2026-12-03T04:12:18.000Z',
      coveredDays: 7,
    });
    render(panel(read, [read]));
    expect((await screen.findAllByText('Worked')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Skipped — sign-in check open')).toBeNull();
  });
});

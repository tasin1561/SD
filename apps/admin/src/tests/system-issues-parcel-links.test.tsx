/**
 * A system issue that names a parcel's waybill but not its order — the
 * duplicate-scan holds — links to the order search and to tracking
 * (2026-12-01). The 12 open on 1 Dec sat "being looked at" for 26h with no
 * way from the card to the parcel.
 */
import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { ToastProvider } from '@skydrop/ui/app/toast';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(''),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/system-issues',
}));

import { SystemIssuesIndex } from '@/app/(authed)/system-issues/_components/system-issues-index';
import { makeStaff, renderWithProviders } from './helpers';

const issue = (id: string, title: string, metadata: unknown) => ({
  id,
  kind: 'WAREHOUSE_SCAN',
  severity: 'HIGH',
  title,
  detail: 'detail',
  source: 'scan-block',
  occurrenceCount: 1,
  firstSeenAt: '2026-11-23T11:04:00.000Z',
  lastSeenAt: '2026-11-23T11:04:00.000Z',
  acknowledgedAt: null,
  resolvedAt: null,
  resolutionNote: null,
  metadata,
});

function render(rows: unknown[]) {
  const fetchImpl = vi.fn(async (input: RequestInfo | URL) =>
    String(input).includes('/api/admin/system-issues')
      ? new Response(JSON.stringify(rows), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      : new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }),
  );
  renderWithProviders(
    <ToastProvider>
      <SystemIssuesIndex audience="OPERATIONS" />
    </ToastProvider>,
    {
      identity: makeStaff(['OPS'], ['issues.operations.view', 'issues.operations.resolve']),
      fetchImpl,
    },
  );
}

describe('system issues — links to the parcel', () => {
  it('a waybill with no order: find the order by waybill, and see where the courier says it is', async () => {
    render([
      issue('i1', 'SH-2026-11-000259 was scanned again at the handover bench — parcel on hold', {
        flow: 'HANDOVER',
        shipmentId: 's1',
        shipmentNumber: 'SH-2026-11-000259',
        awbNumber: '38061110660332',
      }),
    ]);
    const find = await screen.findByRole('link', { name: 'Find the order' });
    expect(find.getAttribute('href')).toBe('/orders?search=38061110660332');
    const track = screen.getByRole('link', { name: 'Where the courier says it is' });
    expect(track.getAttribute('href')).toBe('https://track.skydrop.global/38061110660332');
    expect(track.getAttribute('target')).toBe('_blank');
    expect(screen.queryByRole('link', { name: 'Open the order' })).toBeNull();
  });

  it('an issue that names its order keeps "Open the order" and adds tracking when it has a waybill', async () => {
    render([
      issue('i2', 'SD-1: the courier returned this parcel and nobody has received it', {
        orderId: '0192f3a0-0000-7000-8000-000000000001',
        awb: '38061110655981',
      }),
    ]);
    const open = await screen.findByRole('link', { name: 'Open the order' });
    expect(open.getAttribute('href')).toBe('/orders/0192f3a0-0000-7000-8000-000000000001');
    expect(screen.queryByRole('link', { name: 'Find the order' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Where the courier says it is' })).toBeTruthy();
  });

  it('an issue with neither shows no parcel links', async () => {
    render([
      issue('i3', 'The P&L for November 2026 is locked PROVISIONALLY', { month: '2026-11' }),
    ]);
    await screen.findByText(/locked PROVISIONALLY/);
    expect(screen.queryByRole('link', { name: 'Find the order' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Where the courier says it is' })).toBeNull();
  });
});

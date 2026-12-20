/**
 * The RTO station's AWB field — `(authed)/warehouse/rto/_components/rto-station.tsx`.
 *
 * Enter receives (owner, 2026-12-20: "make the return more easy") — a scan
 * gun types the AWB and presses Enter, like the pack and handover benches.
 * The server knows every returning AWB, so a typo is refused rather than
 * mis-received. The body Enter and the button send is the same.
 */
import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams('tab=receive'),
}));

import { RtoStation } from '@/app/(authed)/warehouse/rto/_components/rto-station';
import { renderWithProviders } from './helpers';
import { scanFetch, writesSeen, type ScanRoute } from './scan-fetch';

const BACKGROUND: ScanRoute[] = [
  {
    match: /\/api\/warehouse\/rto\/awaiting-receipt$/,
    method: 'GET',
    reply: { status: 200, body: { items: [] } },
  },
  {
    match: /\/api\/warehouse\/rto\/shipments$/,
    method: 'GET',
    reply: { status: 200, body: { items: [] } },
  },
  {
    match: /\/api\/warehouse\/rto\/shipments\/[^/]+\/putaway$/,
    method: 'GET',
    reply: { status: 200, body: [] },
  },
  {
    match: /\/api\/warehouse\/rto\/shipments\/[^/]+$/,
    method: 'GET',
    reply: { status: 404, body: { code: 'NOT_FOUND', message: 'Not found' } },
  },
];

const RECEIVED = {
  status: 201,
  body: {
    shipmentId: 'sh-1',
    orderId: 'ord-1',
    orderStatus: 'RTO_RECEIVED',
    rtoReceivedAt: '2026-09-23T10:00:00.000Z',
    alreadyReceived: false,
    holdBooking: { outcome: 'BOOKED', unitsBooked: 1 },
  },
};

function awbField(): HTMLInputElement {
  return screen.getByPlaceholderText('DL12345678') as HTMLInputElement;
}

describe('RTO station — AWB field', () => {
  it('pressing Enter receives the parcel, with the same body as the button', async () => {
    const user = userEvent.setup();
    const { fetchImpl } = renderWithProviders(<RtoStation />, {
      fetchImpl: scanFetch([
        { match: /\/api\/warehouse\/rto\/receive$/, method: 'POST', reply: RECEIVED },
        ...BACKGROUND,
      ]),
    });
    await user.type(awbField(), 'AWB-RTO-1{Enter}');
    await waitFor(() =>
      expect(writesSeen(fetchImpl)).toEqual([
        { url: '/api/warehouse/rto/receive', method: 'POST', body: { awbNumber: 'AWB-RTO-1' } },
      ]),
    );
  });

  // :228-235, :139-147 — the Receive button POSTs the trimmed AWB, exactly.
  it('clicking Receive POSTs /api/warehouse/rto/receive with { awbNumber }', async () => {
    const user = userEvent.setup();
    const { fetchImpl } = renderWithProviders(<RtoStation />, {
      fetchImpl: scanFetch([
        { match: /\/api\/warehouse\/rto\/receive$/, method: 'POST', reply: RECEIVED },
        ...BACKGROUND,
      ]),
    });
    await user.type(awbField(), '  AWB-RTO-1  ');
    await user.click(screen.getByRole('button', { name: 'Receive' }));
    await waitFor(() =>
      expect(writesSeen(fetchImpl)).toEqual([
        { url: '/api/warehouse/rto/receive', method: 'POST', body: { awbNumber: 'AWB-RTO-1' } },
      ]),
    );
  });

  // :231 — Receive is disabled until something other than spaces is typed.
  it('Receive is disabled while the AWB field is empty or blank', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RtoStation />, { fetchImpl: scanFetch(BACKGROUND) });
    expect(screen.getByRole('button', { name: 'Receive' })).toBeDisabled();
    await user.type(awbField(), '   ');
    expect(screen.getByRole('button', { name: 'Receive' })).toBeDisabled();
  });
});

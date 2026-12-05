import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { PackQueueList } from '../app/(authed)/warehouse/pack/_components/pack-queue-list';
import { buildFetchMock, renderWithProviders } from './helpers';

/**
 * The Pack station heading counts every parcel waiting, not the list the
 * server sends — that stops at 100, and a heading that counted it read
 * "100 waiting" all day however many were packed (owner, 2026-12-05).
 */
const pack = (id: string) => ({
  shipmentId: id,
  shipmentNumber: `SHP-${id}`,
  courierCode: 'delhivery',
  awbNumber: `AWB-${id}`,
  orderNumber: `SD-${id}`,
  recipientName: 'Asha',
  labelPrintedAtIso: '2026-12-05T05:00:00.000Z',
  pickCompletedAtIso: '2026-12-05T04:00:00.000Z',
  itemCount: 1,
});

function render(body: Record<string, unknown>) {
  const fetchImpl = buildFetchMock([
    { match: /\/api\/warehouse\/packs\/queue/, responses: [{ status: 200, body }] },
    { match: /\/warehouse\/bulk\/access/, responses: [{ status: 200, body: { allowed: false } }] },
  ]);
  renderWithProviders(<PackQueueList />, { fetchImpl });
}

describe('Pack station waiting count', () => {
  it('shows the real total and says only the oldest are listed', async () => {
    render({ waiting: [pack('a'), pack('b')], inProgress: [], waitingTotal: 312 });
    await screen.findByText('AWB-a');
    expect(screen.getByText('312')).toBeInTheDocument();
    expect(
      screen.getByText('Showing the oldest 2. Scan any label to start on it.'),
    ).toBeInTheDocument();
  });

  it('falls back to the list length when the server sends no total', async () => {
    render({ waiting: [pack('a'), pack('b')], inProgress: [] });
    await screen.findByText('AWB-a');
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.queryByText(/Showing the oldest/)).toBeNull();
  });
});

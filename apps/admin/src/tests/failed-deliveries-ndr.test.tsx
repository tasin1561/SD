/**
 * Failed deliveries shows Delhivery's NDR facts (2026-12-01, owner:
 * "delivery NDR should be shown on Failed deliveries, not here"): a
 * "Running out on Delhivery" section, and the same chips on the queue row
 * of a parcel that is in it.
 */
import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(''),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/delivery-actions',
}));

import { DeliveryActionsIndex } from '@/app/(authed)/delivery-actions/_components/delivery-actions-index';
import { makeStaff, renderWithProviders } from './helpers';

const json = (body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

const ndrRow = (n: number, over: Record<string, unknown> = {}) => ({
  shipmentId: `s${n}`,
  shipmentNumber: `SH-${n}`,
  awbNumber: `3806111000000${n}`,
  orderId: `0192f3a0-0000-7000-8000-00000000000${n}`,
  orderNumber: `SD-${n}`,
  recipientName: `Ravi ${n}`,
  conditions: ['last-attempt'],
  attemptsFailed: 2,
  attemptsMax: 3,
  deadlineDays: 2,
  remarkVerified: false,
  reasonText: 'Consignee unavailable',
  readAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
  ...over,
});

const queueRow = {
  id: 'r1',
  action: 'REATTEMPT',
  reason: 'Customer asked for tomorrow',
  status: 'PENDING',
  decisionNote: null,
  executionError: null,
  createdAt: new Date().toISOString(),
  waitingOnSeller: false,
  resellerStore: null,
  order: { orderNumber: 'SD-1', status: 'UNDELIVERED', recipientName: 'Ravi 1' },
  seller: { companyName: 'Acme' },
  shipment: { shipmentNumber: 'SH-1', awbNumber: '38061110000001' },
};

function render(ndr: unknown[], queue: unknown[] = [queueRow]) {
  const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/delivery-actions/ndr-watch')) return json(ndr);
    if (url.includes('/api/admin/delivery-actions')) return json(queue);
    return json({});
  });
  renderWithProviders(<DeliveryActionsIndex />, {
    identity: makeStaff(['OPS'], ['orders.view', 'courier.ops.write']),
    fetchImpl,
  });
  return fetchImpl;
}

describe('Failed deliveries — running out on Delhivery', () => {
  it('lists the parcels with their facts, links each to its order, and marks the queued one', async () => {
    render([ndrRow(2, { conditions: ['deadline'], deadlineDays: 0 }), ndrRow(1)]);
    const table = await screen.findByRole('table', { name: 'Running out on Delhivery' });
    const link = within(table).getByRole('link', { name: 'SD-1' });
    expect(link.getAttribute('href')).toBe('/orders/0192f3a0-0000-7000-8000-000000000001');
    expect(within(table).getByText('Last attempt left · 2/3 failed')).toBeTruthy();
    expect(within(table).getByText('Deadline today')).toBeTruthy();
    expect(within(table).getAllByText('Remark not verified')).toHaveLength(2);
    expect(within(table).getAllByText('Consignee unavailable').length).toBeGreaterThan(0);
    expect(within(table).getAllByText('Read 3h ago from Delhivery')).toHaveLength(2);
    // SD-1 also has a request waiting in the queue below; SD-2 does not.
    expect(within(table).getAllByText('Waiting on a decision below')).toHaveLength(1);
  });

  it('puts the same chip on the queue row of a parcel that is running out', async () => {
    render([ndrRow(1)]);
    const queue = await screen.findByRole('table', { name: 'Failed-delivery requests' });
    expect(within(queue).getByText('Last attempt left · 2/3 failed')).toBeTruthy();
  });

  it('says so plainly when nothing is running out', async () => {
    const f = render([], []);
    expect(await screen.findByText('Nothing is running out on Delhivery.')).toBeTruthy();
    expect(f.mock.calls.some((c) => String(c[0]).includes('/ndr-watch'))).toBe(true);
  });
});

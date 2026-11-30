/**
 * The Courier filter on admin Orders: All · Delhivery · Shiprocket ·
 * Manual. It rides the list request as `courier`, lives in the URL with
 * the other filters, resets to page 1 when it changes, and goes into the
 * filter an "all matching" export sends.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

let searchString = '';
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(searchString),
  useRouter: () => ({ push: vi.fn(), replace }),
  usePathname: () => '/orders',
}));

import { OrdersIndex } from '@/app/(authed)/orders/_components/orders-index';
import { makeStaff, renderWithProviders } from './helpers';

const row = (n: number) => ({
  id: `0192f3a0-0000-7000-8000-00000000000${n}`,
  orderNumber: `SD-20${n}`,
  sellerOrderRef: null,
  status: 'CONFIRMED',
  source: 'MANUAL',
  recipientName: 'Ravi',
  recipientPhoneE164: '+919876543210',
  recipientCity: 'Bengaluru',
  recipientStateProvince: 'KA',
  recipientPostalCode: '560001',
  codAmountInr: '1000.00',
  placedAt: '2026-11-01T05:00:00.000Z',
  sellerId: 'sel-acme',
  shipment: null,
});

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

function routed(): ReturnType<typeof vi.fn> {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/orders/bulk/export')) {
      return new Response('a,b\n', { status: 200, headers: { 'content-type': 'text/csv' } });
    }
    if (url.includes('/api/admin/sellers'))
      return json({ items: [], total: 0, page: 1, pageSize: 100 });
    if (/\/api\/admin\/orders(\?|$)/.test(url)) {
      return json({ items: [row(1), row(2)], total: 57, page: 1, pageSize: 2 });
    }
    return json({});
  });
}

const listCalls = (f: ReturnType<typeof vi.fn>): URL[] =>
  f.mock.calls
    .map((c) => String(c[0]))
    .filter((u) => /\/api\/admin\/orders(\?|$)/.test(u))
    .map((u) => new URL(u, 'http://x'));

const staff = () => makeStaff(['OPS'], ['orders.view', 'sellers.view']);

beforeEach(() => {
  replace.mockClear();
  Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() });
});
afterEach(() => {
  searchString = '';
});

describe('courier filter — admin orders', () => {
  it('sends the courier from the URL, and an all-matching export carries it', async () => {
    searchString = 'courier=delhivery&status=CONFIRMED';
    const f = routed();
    renderWithProviders(<OrdersIndex />, { identity: staff(), fetchImpl: f });
    await screen.findAllByText('SD-201');
    expect(listCalls(f).at(-1)?.searchParams.get('courier')).toBe('delhivery');
    expect((screen.getByLabelText('Courier') as HTMLSelectElement).value).toBe('delhivery');

    fireEvent.click(screen.getAllByRole('checkbox', { name: /select all on this page/i })[0]!);
    const bar = await screen.findByRole('region', { name: 'Bulk actions' });
    fireEvent.click(within(bar).getByRole('button', { name: /Select all 57 matching/ }));
    fireEvent.click(within(bar).getByRole('button', { name: 'Export CSV' }));
    await waitFor(() =>
      expect(f.mock.calls.some((c) => String(c[0]).includes('/bulk/export'))).toBe(true),
    );
    const exp = f.mock.calls.find((c) => String(c[0]).includes('/bulk/export'));
    expect(JSON.parse(String((exp?.[1] as RequestInit).body))).toEqual({
      filter: { status: 'CONFIRMED', courier: 'delhivery' },
    });
  });

  it('puts a new courier in the URL with the other filters and goes back to page 1', async () => {
    searchString = 'status=CONFIRMED&search=ravi&page=3';
    renderWithProviders(<OrdersIndex />, { identity: staff(), fetchImpl: routed() });
    await screen.findAllByText('SD-201');
    fireEvent.change(screen.getByLabelText('Courier'), { target: { value: 'manual' } });
    expect(replace).toHaveBeenLastCalledWith('/orders?status=CONFIRMED&courier=manual&search=ravi');
  });

  it('counts towards the filters, and Reset clears it', async () => {
    searchString = 'courier=shiprocket';
    renderWithProviders(<OrdersIndex />, { identity: staff(), fetchImpl: routed() });
    await screen.findAllByText('SD-201');
    fireEvent.click(screen.getByRole('button', { name: 'Reset (1)' }));
    expect(replace).toHaveBeenLastCalledWith('/orders');
  });
});

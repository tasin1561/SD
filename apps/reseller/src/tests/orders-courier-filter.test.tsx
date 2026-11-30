/**
 * The Courier filter on the store's order list: All · Delhivery ·
 * Shiprocket · Manual. It rides the list request as `courier`, lives in
 * the URL with the other filters, resets to page 1 when it changes, and
 * goes into the filter an "all matching" export sends.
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

import OrdersPage from '@/app/(authed)/orders/page';
import { makeStoreUser, renderStoreScreen } from './helpers';

const row = (n: number) => ({
  id: `0192f3a0-0000-7000-8000-00000000000${n}`,
  awbNumber: null,
  orderNumber: `SD-20${n}`,
  sellerOrderRef: null,
  status: 'CONFIRMED',
  source: 'MANUAL',
  placedAt: '2026-11-01T05:00:00.000Z',
  recipientName: 'Ravi',
  recipientPhoneE164: '+919876543210',
  recipientCity: 'Bengaluru',
  recipientPostalCode: '560001',
  paymentMode: 'COD',
  codAmountInr: '1000.00',
  itemCount: 1,
});

function routed(): ReturnType<typeof vi.fn> {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/orders/bulk/export')) {
      return new Response('a,b\n', { status: 200, headers: { 'content-type': 'text/csv' } });
    }
    if (url.includes('/api/store/orders')) {
      return new Response(
        JSON.stringify({ items: [row(1), row(2)], total: 57, page: 1, pageSize: 2 }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    return new Response(JSON.stringify({}), { status: 200 });
  });
}

const listCalls = (f: ReturnType<typeof vi.fn>): URL[] =>
  f.mock.calls
    .map((c) => String(c[0]))
    .filter((u) => /\/api\/store\/orders(\?|$)/.test(u))
    .map((u) => new URL(u, 'http://x'));

beforeEach(() => {
  replace.mockClear();
  Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() });
});
afterEach(() => {
  searchString = '';
});

describe('courier filter — member store orders', () => {
  it('sends the courier from the URL, and an all-matching export carries it', async () => {
    searchString = 'courier=manual&status=CONFIRMED';
    const f = routed();
    renderStoreScreen(<OrdersPage />, {
      identity: makeStoreUser({ permissions: ['orders.view'] }),
      fetchImpl: f,
    });
    await screen.findByText('SD-201');
    expect(listCalls(f).at(-1)?.searchParams.get('courier')).toBe('manual');
    expect((screen.getByLabelText('Filter by courier') as HTMLSelectElement).value).toBe('manual');

    fireEvent.click(screen.getAllByRole('checkbox', { name: /select all on this page/i })[0]!);
    const bar = await screen.findByRole('region', { name: 'Bulk actions' });
    fireEvent.click(within(bar).getByRole('button', { name: /Select all 57 matching/ }));
    fireEvent.click(within(bar).getByRole('button', { name: 'Export CSV' }));
    await waitFor(() =>
      expect(f.mock.calls.some((c) => String(c[0]).includes('/bulk/export'))).toBe(true),
    );
    const exp = f.mock.calls.find((c) => String(c[0]).includes('/bulk/export'));
    expect(JSON.parse(String((exp?.[1] as RequestInit).body))).toEqual({
      filter: { status: 'CONFIRMED', courier: 'manual' },
    });
  });

  it('puts a new courier in the URL with the other filters and goes back to page 1', async () => {
    searchString = 'status=CONFIRMED&search=ravi&page=3';
    renderStoreScreen(<OrdersPage />, {
      identity: makeStoreUser({ permissions: ['orders.view'] }),
      fetchImpl: routed(),
    });
    await screen.findByText('SD-201');
    fireEvent.change(screen.getByLabelText('Filter by courier'), {
      target: { value: 'shiprocket' },
    });
    expect(replace).toHaveBeenLastCalledWith(
      '/orders?status=CONFIRMED&courier=shiprocket&search=ravi',
    );

    fireEvent.change(screen.getByLabelText('Filter by courier'), { target: { value: '' } });
    expect(replace).toHaveBeenLastCalledWith('/orders?status=CONFIRMED&search=ravi');
  });

  it('ignores a courier it does not offer', async () => {
    searchString = 'courier=bluedart';
    const f = routed();
    renderStoreScreen(<OrdersPage />, {
      identity: makeStoreUser({ permissions: ['orders.view'] }),
      fetchImpl: f,
    });
    await screen.findByText('SD-201');
    expect(listCalls(f).at(-1)?.searchParams.has('courier')).toBe(false);
  });
});

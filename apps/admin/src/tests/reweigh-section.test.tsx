/** Courier cost sync: what Delhivery's re-weigh cost us, and its download. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { ReweighSection } from '@/app/(authed)/cost-sync/_components/reweigh-section';
import { reweighCsv } from '@/app/(authed)/cost-sync/_components/reweigh-csv';
import { makeStaff, renderWithProviders } from './helpers';

const row = (n: number, kind: 'RETURN' | 'DELIVERY') => ({
  orderId: `o${n}`,
  orderNumber: `SD-${n}`,
  awbNumber: `3806111066927${n}`,
  kind,
  bookedGrams: 110,
  chargedGrams: 280,
  beforeInr: '58.64',
  afterInr: '114.93',
  extraInr: '56.29',
  at: '2026-12-02T18:22:23.000Z',
});

describe('extra weight', () => {
  it('opens on returns, and names returns with no cost beside what was charged', async () => {
    renderWithProviders(<ReweighSection />, {
      identity: makeStaff(['OPS'], ['courier.accounts.view']),
      fetchImpl: vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              rows: [row(1, 'RETURN'), row(2, 'DELIVERY')],
              returnExtraInr: '56.29',
              deliveryExtraInr: '56.29',
              allExtraInr: '112.58',
              unpricedReturns: [
                {
                  orderId: 'o9',
                  orderNumber: 'SD-9',
                  awbNumber: '999',
                  courierCode: 'delhivery',
                  receivedAt: '2026-12-31T06:00:00.000Z',
                  deliveryCostInr: '60.01',
                  charges: [
                    {
                      kind: 'DEBIT',
                      status: 'Manifested',
                      amountInr: '60.01',
                      at: '2026-12-01T06:00:00.000Z',
                    },
                  ],
                },
              ],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
      ),
    });
    expect(await screen.findByText('SD-1')).toBeTruthy();
    expect(screen.queryByText('SD-2')).toBeNull();
    expect(screen.getByText('SD-9')).toBeTruthy();
    expect(screen.getByText(/Manifested/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(screen.getByText('SD-2')).toBeTruthy();
    expect(screen.getByText(/112\.58/)).toBeTruthy();
  });

  it('writes the waybill as text, and the India date', () => {
    const csv = reweighCsv([row(1, 'RETURN')]);
    expect(csv).toContain('"=""38061110669271"""');
    expect(csv).toContain('Return,110,280,58.64,114.93,56.29,2026-12-02');
  });
});

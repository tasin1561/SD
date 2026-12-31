/**
 * Printing says which orders have no label yet, before a sheet leaves them
 * behind (2026-12-31).
 */
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { PrintingStation } from '@/app/(authed)/warehouse/printing/_components/printing-station';
import { renderWithProviders } from './helpers';
import { scanFetch } from './scan-fetch';

function open(waiting: unknown[]): void {
  renderWithProviders(<PrintingStation />, {
    fetchImpl: scanFetch([
      {
        match: /\/printing\/waiting-for-waybill$/,
        method: 'GET',
        reply: { status: 200, body: waiting },
      },
      { match: /\/label-groups/, method: 'GET', reply: { status: 200, body: { groups: [] } } },
      { match: /\/printing\//, method: 'GET', reply: { status: 200, body: [] } },
    ]),
  });
}

describe('labels still coming', () => {
  it('names the orders a sheet printed now would leave out', async () => {
    open([
      {
        orderId: 'o1',
        orderNumber: 'SD-2026-26-002485',
        courierCode: 'shiprocket',
        waitingSinceIso: '2026-12-31T09:00:00.000Z',
      },
    ]);
    expect(await screen.findByText('Labels still coming: 1')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'SD-2026-26-002485' }).getAttribute('href')).toBe(
      '/orders/o1',
    );
  });

  it('says nothing when every label is in', async () => {
    open([]);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(/Labels still coming/)).toBeNull();
  });
});

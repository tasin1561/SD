/**
 * Courier decisions: each waiting parcel shows who it is for and the
 * client's own order id (owner, 2026-12-05) — what a person picking a
 * carrier is asked about on the phone. No ref line when the client gave none.
 */
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { ToastProvider } from '@skydrop/ui/app/toast';
import { CourierDecisionIndex } from '@/app/(authed)/courier-decisions/_components/courier-decision-index';
import { buildFetchMock, renderWithProviders } from './helpers';

const parcel = (n: number, recipientName: string, sellerOrderRef: string | null) => ({
  orderId: `o${n}`,
  orderNumber: `SD-000${n}`,
  shipmentId: `s${n}`,
  shipmentNumber: `SH-000${n}`,
  sellerId: 'sel',
  sellerCompanyName: 'Acme',
  recipientName,
  sellerOrderRef,
  destCity: 'Kolkata',
  destPostalCode: '700001',
  totalWeightGrams: 500,
  codAmountInr: null,
  waitingSince: new Date().toISOString(),
  options: [{ courierCompanyId: 7, courierName: 'Xpress', rateInr: '80.00', estimatedDays: 3 }],
  optionsFetchedAt: null,
});

describe('customer name and client order ref on Courier decisions', () => {
  it('shows the full name and the ref, and no ref line when there is none', async () => {
    const f = buildFetchMock([
      {
        match: /\/api\/admin\/courier-decisions$/,
        responses: [
          {
            status: 200,
            body: {
              parcels: [
                parcel(1, 'Tasir Uddin Mallick', 'Achia (SR.P)5'),
                parcel(2, 'Runa Gazi', null),
              ],
            },
          },
        ],
      },
    ]);
    renderWithProviders(
      <ToastProvider>
        <CourierDecisionIndex />
      </ToastProvider>,
      { fetchImpl: f },
    );
    await screen.findByText('SD-0001');
    expect(screen.getByText('Tasir Uddin Mallick')).toBeInTheDocument();
    expect(screen.getByText('Client ref: Achia (SR.P)5')).toBeInTheDocument();
    expect(screen.getByText('Runa Gazi')).toBeInTheDocument();
    expect(screen.getAllByText(/^Client ref:/)).toHaveLength(1);
  });
});

import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { ToastProvider } from '@skydrop/ui/app/toast';
import { CourierParcels } from '../app/(authed)/warehouse/pickups/_components/courier-parcels';
import { buildFetchMock, makeStaff, renderWithProviders } from './helpers';

/**
 * The Shiprocket parcels on /warehouse/pickups (owner, 2026-12-05): each
 * parcel's live Shiprocket status, the ones nobody is coming for first,
 * a Rebook button for those who may cancel at the courier, and a loud
 * wallet line when the prepaid balance runs low.
 */
const parcel = (over: Record<string, unknown>) => ({
  shipmentId: '0198f3c2-0000-7000-8000-000000000001',
  orderId: 'o-1',
  orderNumber: 'SD-2026-26-000535',
  sellerOrderRef: 'SR.M-77',
  recipientName: 'Sona Moni',
  awbNumber: '80207432410',
  codAmountInr: '1000.00',
  ourStatus: 'AWB_GENERATED',
  awbGeneratedAt: '2026-11-30T11:23:00.000Z',
  warehouseName: 'Kolkata DC',
  courierStatus: 'PICKUP EXCEPTION',
  standing: 'NEEDS_REBOOK',
  attention: 'REBOOK',
  ...over,
});

function render(
  body: Record<string, unknown>,
  permissions: readonly string[] = ['courier.pickups.manage', 'courier.ops.write'],
) {
  const fetchImpl = buildFetchMock([
    { match: /\/pickups\/parcels/, responses: [{ status: 200, body }] },
  ]);
  renderWithProviders(
    <ToastProvider>
      <CourierParcels />
    </ToastProvider>,
    {
      fetchImpl,
      identity: makeStaff([], permissions),
    },
  );
}

describe('Shiprocket parcels on the Pickups screen', () => {
  it('shows the live Shiprocket status, why it needs a person, and Rebook', async () => {
    render({
      parcels: [
        parcel({}),
        parcel({
          shipmentId: '0198f3c2-0000-7000-8000-000000000002',
          orderNumber: 'SD-2026-26-000576',
          courierStatus: 'PICKUP SCHEDULED',
          standing: 'ALREADY_BOOKED',
          attention: null,
        }),
      ],
      wallets: [],
    });
    expect(await screen.findByText('SD-2026-26-000535')).toBeInTheDocument();
    expect(screen.getByText(/pickup exception/i)).toBeInTheDocument();
    expect(screen.getByText(/Nobody is coming/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Rebook/ })).toBeInTheDocument();
    // "Need action" is the default view: the booked one waits under "All".
    expect(screen.queryByText('SD-2026-26-000576')).toBeNull();
    expect(screen.getByText('Need action (1)')).toBeInTheDocument();
  });

  it('hides Rebook from someone who may not cancel at the courier', async () => {
    render({ parcels: [parcel({})], wallets: [] }, ['courier.pickups.manage']);
    expect(await screen.findByText('SD-2026-26-000535')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Rebook/ })).toBeNull();
  });

  it('says a low wallet out loud', async () => {
    render({
      parcels: [],
      wallets: [
        {
          courierCode: 'shiprocket',
          accountId: 'a',
          accountLabel: 'Shiprocket main',
          balanceInr: '640.00',
          warnBelowInr: '3000.00',
          averageDailySpendInr: '1000.00',
          low: true,
        },
      ],
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(/Low — top up the wallet/);
  });
});

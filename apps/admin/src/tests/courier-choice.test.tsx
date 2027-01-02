/** The per-client switch, and why a parcel is in manual placement. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { ToastProvider } from '@skydrop/ui/app/toast';
import {
  COURIER_CHOICE_KEY,
  CourierChoicePanel,
} from '@/app/(authed)/sellers/_components/seller-courier-choice-panel';
import { ManualPlacementIndex } from '@/app/(authed)/manual-placement/_components/manual-placement-index';
import { makeStaff, renderWithProviders } from './helpers';

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

describe('the switch on a client', () => {
  it('saves ON through the per-client setting', async () => {
    const fetchImpl = vi.fn(async (..._a: unknown[]) => json({}));
    renderWithProviders(
      <CourierChoicePanel
        sellerId="s1"
        settings={[
          {
            key: COURIER_CHOICE_KEY,
            valueType: 'BOOLEAN',
            value: false,
            source: 'SYSTEM_DEFAULT',
            systemDefault: false,
          },
        ]}
      />,
      { fetchImpl },
    );
    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() => expect(fetchImpl).toHaveBeenCalled());
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toContain(`/sellers/s1/settings/${COURIER_CHOICE_KEY}`);
    expect(JSON.parse(String(init.body))).toMatchObject({ value: true, valueType: 'BOOLEAN' });
  });
});

describe('why it is in manual placement', () => {
  const base = {
    orderId: 'o1',
    orderNumber: 'SD-1',
    sellerId: 's1',
    sellerCompanyName: 'Shop',
    shipmentId: 'sh1',
    shipmentNumber: 'SH-1',
    destCity: 'Janka',
    destPostalCode: '721431',
    codAmountInr: '1700.00',
    waitingHours: 2,
    arrivedAt: new Date().toISOString(),
    reason: 'x',
    reasonCode: 'AWB_REJECTED',
    needsPicking: true,
  };
  const mount = (row: object) =>
    renderWithProviders(
      <ToastProvider>
        <ManualPlacementIndex />
      </ToastProvider>,
      {
        identity: makeStaff(['X'], ['courier.manual_placement']),
        fetchImpl: vi.fn(async () => json([{ ...base, ...row }])),
      },
    );

  it('the client chose a courier that refused', async () => {
    mount({
      requestedCourier: 'SHIPROCKET',
      tried: [{ courierCode: 'shiprocket', message: 'Invalid Customer Address' }],
    });
    expect(await screen.findByText(/The client chose Shiprocket/)).toBeInTheDocument();
    expect(screen.getByText('Shiprocket said')).toBeInTheDocument();
    expect(screen.getByText(/Invalid Customer Address/)).toBeInTheDocument();
    expect(screen.getByText(/No other courier was tried/)).toBeInTheDocument();
  });

  it('the client chose Other: nobody refused it', async () => {
    mount({ requestedCourier: 'OTHER', tried: [] });
    expect(await screen.findByText('The client chose Other')).toBeInTheDocument();
    expect(screen.queryByText('Courier refused it')).toBeNull();
  });

  it('both couriers refused a Default order: each one’s answer is shown', async () => {
    mount({
      requestedCourier: null,
      tried: [
        { courierCode: 'delhivery', message: 'PIN not served' },
        { courierCode: 'shiprocket', message: 'No courier here' },
      ],
    });
    expect(await screen.findByText('Delhivery said')).toBeInTheDocument();
    expect(screen.getByText('Shiprocket said')).toBeInTheDocument();
    expect(screen.queryByText(/No other courier was tried/)).toBeNull();
  });
});

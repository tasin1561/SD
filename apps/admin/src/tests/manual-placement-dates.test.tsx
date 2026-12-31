/** Manual placement says WHEN each order came, not only how long ago. */
import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { ToastProvider } from '@skydrop/ui/app/toast';
import { ManualPlacementIndex } from '@/app/(authed)/manual-placement/_components/manual-placement-index';
import { formatDateTime } from '@/i18n/format';
import { makeStaff, renderWithProviders } from './helpers';

describe('manual placement dates', () => {
  it('shows the date and time, and minutes under an hour', async () => {
    const arrivedAt = new Date(Date.now() - 55 * 60_000 - 5_000).toISOString();
    const row = {
      orderId: 'o1',
      orderNumber: 'SD-1',
      sellerId: 's1',
      sellerCompanyName: 'Shop',
      shipmentId: 'sh1',
      shipmentNumber: 'SH-1',
      destCity: 'Janka',
      destPostalCode: '721431',
      codAmountInr: '1700.00',
      waitingHours: 0,
      arrivedAt,
      reason: 'Invalid Customer Address',
      reasonCode: 'AWB_REJECTED',
      needsPicking: true,
    };
    renderWithProviders(
      <ToastProvider>
        <ManualPlacementIndex />
      </ToastProvider>,
      {
        identity: makeStaff(['X'], ['courier.manual_placement']),
        fetchImpl: vi.fn(
          async () =>
            new Response(JSON.stringify([row]), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            }),
        ),
      },
    );
    expect(await screen.findByText('55 min')).toBeTruthy();
    expect(screen.getByText(formatDateTime(arrivedAt, 'en'))).toBeTruthy();
  });
});

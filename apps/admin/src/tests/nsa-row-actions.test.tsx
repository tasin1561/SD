/** Needs attention: a stuck parcel can be acted on from its own row. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(''),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/nsa',
}));

import { ToastProvider } from '@skydrop/ui/app/toast';
import { NsaIndex } from '@/app/(authed)/nsa/_components/nsa-index';
import { makeStaff, renderWithProviders } from './helpers';

const json = (body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
const row = (over: Record<string, unknown> = {}) => ({
  orderId: 'o1',
  orderNumber: 'SD-1',
  sellerId: 'sel-1',
  sellerName: 'Acme',
  status: 'OUT_FOR_DELIVERY',
  recipientName: 'Ravi',
  recipientCity: 'Pune',
  recipientPhoneE164: '+919876543211',
  codAmountInr: '1500.00',
  awbNumber: '3806111',
  courierCode: 'delhivery',
  dayCount: 1,
  raisedAt: '2026-12-31T12:30:00.000Z',
  outForDeliveryAt: '2026-12-30T04:00:00.000Z',
  acknowledgedAt: null,
  note: null,
  acknowledgedBy: null,
  courierTicket: null,
  ...over,
});
const scan = (rawStatus: string, eventAtIso: string) => ({
  rawStatus,
  statusType: null,
  nslCode: null,
  courierTimestamp: eventAtIso,
  eventAtIso,
  location: 'Pune',
  description: null,
  normalisedTo: '',
});

function render(rows: unknown[], permissions?: string[]) {
  const fetchImpl = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/ask-courier'))
      return json({ created: true, ticket: { id: 't1', number: 'TK-1' }, handling: 'MANUAL' });
    if (url.includes('/poll/lookup'))
      return json({
        stubMode: false,
        unaskedCouriers: [],
        results: [
          {
            awbNumber: '3806111',
            known: true,
            ourShipmentId: 's1',
            latest: null,
            scans: [
              scan('In Transit', '2026-12-30T01:00:00.000Z'),
              scan('Dispatched', '2026-12-31T04:00:00.000Z'),
            ],
          },
        ],
      });
    if (url.includes('/acknowledge')) return json({ orderId: 'o1', acknowledgedAt: 'x' });
    return json(rows);
  });
  renderWithProviders(
    <ToastProvider>
      <NsaIndex />
    </ToastProvider>,
    {
      identity: makeStaff(
        ['OPS'],
        permissions ?? [
          'orders.view',
          'orders.tracking.manual_scan',
          'orders.tracking.run_poll',
          'courier.ops.write',
        ],
      ),
      fetchImpl,
    },
  );
  return fetchImpl;
}

describe('Needs attention — acting on the row', () => {
  it('asks the courier with a message already written, and says it still has to be sent', async () => {
    const f = render([row()]);
    fireEvent.click(await screen.findByRole('button', { name: 'Ask the courier' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open the ticket' }));
    await waitFor(() => {
      const call = f.mock.calls.find((c) => String(c[0]).includes('/nsa/o1/ask-courier'));
      const { message } = JSON.parse(String(call?.[1]?.body)) as { message: string };
      expect(message).toContain('AWB 3806111 has been out for delivery since 30 Dec');
      expect(message.length).toBeLessThanOrEqual(300);
    });
    expect((await screen.findAllByText(/It is not sent by itself/)).length).toBeGreaterThan(0);
  });

  it('shows the courier’s scans, newest first', async () => {
    render([row()]);
    fireEvent.click(await screen.findByRole('button', { name: 'Latest from courier' }));
    const dialog = await screen.findByRole('dialog');
    const items = await within(dialog).findAllByRole('listitem');
    expect(items[0]?.textContent).toContain('Dispatched');
    expect(items[1]?.textContent).toContain('In Transit');
  });

  it('links the open ticket instead of asking twice, and names who is on it', async () => {
    render([
      row({
        courierTicket: { id: 't9', number: 'TK-9' },
        acknowledgedAt: '2026-12-31T13:00:00.000Z',
        acknowledgedBy: 'ops@example.test',
      }),
    ]);
    const link = await screen.findByRole('link', { name: 'Open TK-9' });
    expect(link.getAttribute('href')).toBe('/tickets?ticketId=t9');
    expect(screen.queryByRole('button', { name: 'Ask the courier' })).toBeNull();
    expect(screen.getByText('ops@example.test')).toBeTruthy();
  });

  it('fills the result with one tap', async () => {
    const f = render([row()]);
    fireEvent.click(await screen.findByRole('button', { name: "I'm on it" }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Courier did not answer' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      const call = f.mock.calls.find((c) => String(c[0]).includes('/acknowledge'));
      expect(JSON.parse(String(call?.[1]?.body))).toEqual({ note: 'Courier did not answer' });
    });
  });

  it('offers no action to someone who may only look', async () => {
    render([row()], ['orders.view']);
    await screen.findByText('SD-1');
    // The date it first went out, under the night chip.
    expect(screen.getByText(/Out since/).textContent).toMatch(/30 Dec 2026/);
    expect(screen.queryByRole('button', { name: 'Ask the courier' })).toBeNull();
    expect(screen.queryByRole('button', { name: "I'm on it" })).toBeNull();
  });
});

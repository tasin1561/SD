/**
 * Failed deliveries shows Delhivery's NDR facts (2026-12-01, owner:
 * "delivery NDR should be shown on Failed deliveries, not here"): a
 * "Running out on Delhivery" section, and the same chips on the queue row
 * of a parcel that is in it.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(''),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/delivery-actions',
}));

import { ToastProvider } from '@skydrop/ui/app/toast';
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
  recipientPhone: `+91987654321${n}`,
  retryAskedAt: null,
  retryStatus: null,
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

const recipient = {
  name: 'Ravi 1',
  phone: '+919876543211',
  address: '12 MG Road, Near Temple',
  addressLine2: null,
  city: 'Pune',
  state: 'Maharashtra',
  pincode: '411001',
  corrected: null,
};

function render(ndr: unknown[], queue: unknown[] = [queueRow], ok = true) {
  const fetchImpl = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/delivery-actions/ndr-watch')) return json(ndr);
    if (url.includes('/api/admin/delivery-actions')) return json(queue);
    if (url.endsWith('/edit')) return json({ success: true, message: null });
    if (url.includes('/recipient')) return json(recipient);
    if (url.includes('ndr-action'))
      return json({ success: ok, message: ok ? null : 'Attempt count 3' });
    return json({});
  });
  renderWithProviders(
    <ToastProvider>
      <DeliveryActionsIndex />
    </ToastProvider>,
    {
      identity: makeStaff(['OPS'], ['orders.view', 'courier.ops.write']),
      fetchImpl,
    },
  );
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

describe('Failed deliveries — acting on the row', () => {
  it('rings the customer, and asks for another try only after a confirm', async () => {
    const fetchImpl = render([ndrRow(1)], []);
    const table = await screen.findByRole('table', { name: 'Running out on Delhivery' });
    expect(within(table).getByRole('link', { name: 'Call Ravi 1' }).getAttribute('href')).toBe(
      'tel:+919876543211',
    );
    fireEvent.click(within(table).getByRole('button', { name: 'Try delivery again' }));
    const sent = (): string[] =>
      fetchImpl.mock.calls.map((c) => String(c[0])).filter((u) => u.includes('ndr-action'));
    expect(sent()).toEqual([]);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Try delivery again' }));
    await waitFor(() =>
      expect(sent()).toEqual([expect.stringContaining('/shipments/s1/ndr-action')]),
    );
  });

  it('says what fits the reason, and when a try was already asked for', async () => {
    render(
      [
        ndrRow(1, { reasonText: 'Consignee refused to accept/order cancelled' }),
        ndrRow(2, { attemptsFailed: 3, retryAskedAt: '2026-12-31T10:00:00.000Z' }),
      ],
      [],
    );
    expect(await screen.findByText(/If not, send it back/)).toBeTruthy();
    expect(screen.getByText(/All tries are used/)).toBeTruthy();
    expect(screen.getByText(/Another try asked:/)).toBeTruthy();
  });

  it("shows a refusal in the courier's words, never as sent", async () => {
    render([ndrRow(1)], [], false);
    fireEvent.click(await screen.findByRole('button', { name: 'Try delivery again' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Try delivery again' }));
    expect((await screen.findAllByText(/Attempt count 3/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Sent. The courier confirms later/)).toBeNull();
  });

  it('explains all four actions behind one info button', async () => {
    render([ndrRow(1)], []);
    const guide = await screen.findByRole('button', { name: /What each button does/ });
    // Phones hide the table header, so the guide must live outside the table.
    expect(guide.closest('table')).toBeNull();
    fireEvent.click(guide);
    for (const words of [/Opens a call/, /once more/, /corrected name/, /return the parcel/])
      expect(screen.getByText(words)).toBeTruthy();
  });

  it('opens the correction filled in, and sends only what changed', async () => {
    const fetchImpl = render([ndrRow(1)], []);
    fireEvent.click(await screen.findByRole('button', { name: 'Fix address or phone' }));
    const dialog = await screen.findByRole('dialog');
    const phone = await within(dialog).findByLabelText<HTMLInputElement>('Phone');
    expect(phone.value).toBe('+919876543211');
    expect(within(dialog).getByLabelText<HTMLInputElement>('Name').value).toBe('Ravi 1');
    expect(within(dialog).getByLabelText<HTMLTextAreaElement>('Address').value).toBe(
      '12 MG Road, Near Temple',
    );
    expect(within(dialog).getByText(/Pune, Maharashtra, 411001/)).toBeTruthy();
    const send = within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Send correction' });
    expect(send.disabled).toBe(true);
    fireEvent.change(phone, { target: { value: '+919000000001' } });
    expect(within(dialog).getByText('Before: +919876543211')).toBeTruthy();
    fireEvent.click(send);
    await waitFor(() => {
      const call = fetchImpl.mock.calls.find((c) => String(c[0]).endsWith('/edit'));
      expect(JSON.parse(String(call?.[1]?.body))).toEqual({ phone: '+919000000001' });
    });
  });
});

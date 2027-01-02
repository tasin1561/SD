/**
 * Choosing the courier (owner, 2027-01-02): a client it is turned on for
 * sees it, a client it is not turned on for sees nothing anywhere.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { ToastProvider } from '@skydrop/ui/app/toast';
import { CourierChoiceField } from '@/components/courier-choice-field';
import { NewOrderForm } from '@/app/(authed)/orders/new/_components/new-order-form';
import { NewOrderForm as NewOrderFormV2 } from '@/app/(authed)/orders/new-v2/_components/new-order-form';
import { PendingOrdersIndex } from '@/app/(authed)/orders/pending/_components/pending-orders-index';
import { buildFetchMock, makeSeller, renderWithProviders } from './helpers';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/orders',
  useSearchParams: () => new URLSearchParams(),
}));

const CHOICE = /order-defaults\/courier-choice$/;
const ON = { enabled: true, options: ['DEFAULT', 'DELHIVERY', 'SHIPROCKET', 'OTHER'] };
const OFF = { enabled: false, options: [] };
const route = (body: unknown) => ({
  match: CHOICE,
  responses: Array.from({ length: 6 }, () => ({ status: 200, body })),
});
const asked = (f: ReturnType<typeof buildFetchMock>) =>
  f.mock.calls.some((c) => CHOICE.test(String(c[0])));

describe('the field', () => {
  it('says what happens when the chosen courier refuses', async () => {
    renderWithProviders(<CourierChoiceField value="SHIPROCKET" onChange={vi.fn()} />, {
      fetchImpl: buildFetchMock([route(ON)]),
    });
    expect(await screen.findByLabelText(/Send with/)).toHaveValue('SHIPROCKET');
    expect(screen.getByText(/If Shiprocket does not take this parcel/)).toBeInTheDocument();
  });

  it('keeps an order’s own courier listed after that courier stops taking parcels', async () => {
    renderWithProviders(<CourierChoiceField value="SHIPROCKET" onChange={vi.fn()} />, {
      fetchImpl: buildFetchMock([route({ enabled: true, options: ['DEFAULT', 'OTHER'] })]),
    });
    expect(await screen.findByLabelText(/Send with/)).toHaveValue('SHIPROCKET');
  });
});

describe.each([
  ['the order form', NewOrderForm],
  ['the order form v2', NewOrderFormV2],
])('%s', (_name, Form) => {
  const mount = (body: unknown) => {
    const fetchImpl = buildFetchMock([route(body)]);
    renderWithProviders(
      <ToastProvider>
        <Form />
      </ToastProvider>,
      { fetchImpl },
    );
    return fetchImpl;
  };
  it('on: offers the couriers, on Default', async () => {
    mount(ON);
    expect(await screen.findByLabelText(/Send with/)).toHaveValue('DEFAULT');
  });
  it('off: shows nothing', async () => {
    const f = mount(OFF);
    await waitFor(() => expect(asked(f)).toBe(true));
    expect(screen.queryByLabelText(/Send with/)).toBeNull();
  });
});

describe('the rows waiting to be fixed', () => {
  const row = {
    id: 'r1',
    uploadId: 'u1',
    rowNumber: 2,
    status: 'NEEDS_INPUT',
    data: { externalRef: 'FB-1', productSku: 'S', quantity: '1', requestedCourier: 'Blue Dart' },
    problems: [{ field: 'requestedCourier', reason: 'Courier must be Delhivery…' }],
    duplicateOf: null,
    resolvedOrderId: null,
    createdAt: '2026-11-19T10:00:00Z',
  };
  const line = {
    id: 'r1',
    rowNumber: 2,
    externalRef: 'FB-1',
    customerName: '',
    phone: '',
    pinCode: '',
    sku: 'S',
    qty: '1',
    codAmount: '',
    problemCount: 1,
    status: 'NEEDS_INPUT',
    createdAt: '2026-11-19T10:00:00Z',
  };
  const many = (body: unknown) => Array.from({ length: 6 }, () => ({ status: 200, body }));
  const mount = (body: unknown) => {
    const fetchImpl = buildFetchMock([
      route(body),
      { match: /orders-pending\/compact$/, responses: many([line]) },
      { match: /orders-pending\/bulk-fix$/, responses: many({ groups: [] }) },
      { match: /orders-pending$/, responses: many([row]) },
    ]);
    renderWithProviders(
      <ToastProvider>
        <PendingOrdersIndex />
      </ToastProvider>,
      {
        fetchImpl,
        identity: makeSeller({
          permissions: ['orders.view', 'orders.create', 'orders.pending.manage'],
        }),
      },
    );
    return fetchImpl;
  };

  it('on: the unknown courier stays in view with the four to pick from', async () => {
    mount(ON);
    fireEvent.click(await screen.findByRole('button', { name: 'Open row 2' }));
    const select = await screen.findByLabelText(/^Courier/);
    expect(select).toHaveValue('Blue Dart');
    fireEvent.change(select, { target: { value: 'Shiprocket' } });
    expect(select).toHaveValue('Shiprocket');
  });

  it('off: there is no courier box', async () => {
    const f = mount(OFF);
    fireEvent.click(await screen.findByRole('button', { name: 'Open row 2' }));
    await screen.findByRole('button', { name: 'Import as order' });
    await waitFor(() => expect(asked(f)).toBe(true));
    expect(screen.queryByLabelText(/^Courier/)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { PackQueueList } from '../app/(authed)/warehouse/pack/_components/pack-queue-list';
import { HandoverQueue } from '../app/(authed)/warehouse/handover/_components/handover-queue';
import { buildFetchMock, renderWithProviders } from './helpers';

/**
 * Super-admin bulk pack / bulk handover (owner, 2026-12-03; server LBL-4a).
 *
 * Pinned: the ticks appear only when the server says this person may use
 * them; a bulk pack cannot be confirmed without a 20-character reason, and
 * sends the ticked shipment ids with a click key; a bulk handover offers ONE
 * courier's parcels at a time — never one already scanned at the door — and
 * sends that courier; and the server's own words for every skipped parcel
 * are shown as sent.
 */

const pack = (id: string, awb: string) => ({
  shipmentId: id,
  shipmentNumber: `SHP-${id}`,
  courierCode: 'delhivery',
  awbNumber: awb,
  orderNumber: `SD-${id}`,
  recipientName: 'Asha',
  labelPrintedAtIso: '2026-12-03T05:00:00.000Z',
  pickCompletedAtIso: '2026-12-03T04:00:00.000Z',
  itemCount: 1,
});
const PACK_QUEUE = { waiting: [pack('a', 'AWB-A'), pack('b', 'AWB-B')], inProgress: [] };

const ho = (id: string, courierCode: string, scanned = false) => ({
  shipmentId: id,
  shipmentNumber: `SHP-${id}`,
  awbNumber: `AWB-${id.toUpperCase()}`,
  courierCode,
  orderNumber: `SD-${id}`,
  recipientName: null,
  orderStatus: 'PACKED',
  packedAtIso: '2026-12-03T05:00:00.000Z',
  handoverScannedAtIso: scanned ? '2026-12-03T06:00:00.000Z' : null,
});
const HO_QUEUE = {
  waiting: [
    ho('d1', 'delhivery'),
    ho('d2', 'delhivery'),
    ho('d3', 'delhivery', true),
    ho('s1', 'shiprocket'),
  ],
};

function bodyOf(fetchImpl: ReturnType<typeof buildFetchMock>, rx: RegExp): Record<string, unknown> {
  const call = fetchImpl.mock.calls.find((c) => rx.test(String(c[0])));
  if (call === undefined) throw new Error(`no call to ${String(rx)}`);
  const init = call[1] as RequestInit | undefined;
  return JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
}

describe('bulk pack on the Pack station', () => {
  it('shows no ticks to anyone the server does not allow', async () => {
    const fetchImpl = buildFetchMock([
      { match: /\/api\/warehouse\/packs\/queue/, responses: [{ status: 200, body: PACK_QUEUE }] },
      {
        match: /\/warehouse\/bulk\/access/,
        responses: [{ status: 200, body: { allowed: false } }],
      },
    ]);
    renderWithProviders(<PackQueueList />, { fetchImpl });
    await screen.findByText('AWB-A');
    await waitFor(() =>
      expect(fetchImpl.mock.calls.some((c) => /bulk\/access/.test(String(c[0])))).toBe(true),
    );
    expect(screen.queryByText('Select all waiting')).toBeNull();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });

  it('packs the ticked parcels with a reason, and lists what the server skipped', async () => {
    const fetchImpl = buildFetchMock([
      {
        match: /\/api\/warehouse\/packs\/queue/,
        responses: [
          { status: 200, body: PACK_QUEUE },
          { status: 200, body: { waiting: [], inProgress: [] } },
        ],
      },
      { match: /\/warehouse\/bulk\/access/, responses: [{ status: 200, body: { allowed: true } }] },
      {
        match: /\/warehouse\/bulk\/pack/,
        responses: [
          {
            status: 200,
            body: {
              action: 'pack',
              done: 1,
              skipped: 1,
              failed: 0,
              replayed: false,
              results: [
                { shipmentId: 'a', outcome: 'DONE' },
                {
                  shipmentId: 'b',
                  outcome: 'SKIPPED',
                  code: 'PACK_IN_PROGRESS',
                  message: 'Being packed at a bench right now',
                },
              ],
            },
          },
        ],
      },
    ]);
    renderWithProviders(<PackQueueList />, { fetchImpl });

    fireEvent.click(await screen.findByLabelText('Select all waiting'));
    fireEvent.click(await screen.findByRole('button', { name: /pack without scanning/i }));

    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Pack them' });
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'too short' } });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: 'Label printer down all afternoon, checked by hand' },
    });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);

    await screen.findByText('Being packed at a bench right now');
    const body = bodyOf(fetchImpl, /\/warehouse\/bulk\/pack/);
    expect(body.shipmentIds).toEqual(['a', 'b']);
    expect(body.reason).toBe('Label printer down all afternoon, checked by hand');
    expect(typeof body.idempotencyKey).toBe('string');
  });
});

describe('bulk handover on the Handover bench', () => {
  it('offers one courier at a time, never a parcel already scanned, and sends that courier', async () => {
    const fetchImpl = buildFetchMock([
      {
        match: /\/api\/admin\/courier\/handover-queue/,
        responses: [
          { status: 200, body: HO_QUEUE },
          { status: 200, body: HO_QUEUE },
        ],
      },
      { match: /\/warehouse\/bulk\/access/, responses: [{ status: 200, body: { allowed: true } }] },
      {
        match: /\/warehouse\/bulk\/handover/,
        responses: [
          {
            status: 200,
            body: {
              action: 'handover',
              done: 2,
              skipped: 0,
              failed: 0,
              replayed: false,
              results: [
                { shipmentId: 'd1', outcome: 'DONE' },
                { shipmentId: 'd2', outcome: 'DONE' },
              ],
            },
          },
        ],
      },
    ]);
    renderWithProviders(<HandoverQueue />, { fetchImpl });

    // Delhivery has the most parcels still to go, so it is chosen first.
    const delhivery = await screen.findByRole('button', { name: /DELHIVERY/ });
    expect(delhivery).toHaveAttribute('aria-pressed', 'true');
    // d1 and d2 tick; d3 (already scanned) and s1 (another courier) do not.
    expect(screen.getByLabelText('AWB-D1')).toBeInTheDocument();
    expect(screen.getByLabelText('AWB-D2')).toBeInTheDocument();
    expect(screen.queryByLabelText('AWB-D3')).toBeNull();
    expect(screen.queryByLabelText('AWB-S1')).toBeNull();

    fireEvent.click(screen.getByLabelText('Select all waiting'));
    fireEvent.click(screen.getByRole('button', { name: /hand over to DELHIVERY/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hand them over' }));

    await waitFor(() =>
      expect(fetchImpl.mock.calls.some((c) => /bulk\/handover/.test(String(c[0])))).toBe(true),
    );
    const body = bodyOf(fetchImpl, /\/warehouse\/bulk\/handover/);
    expect(body).toMatchObject({ shipmentIds: ['d1', 'd2'], courierCode: 'delhivery' });
    expect(typeof body.idempotencyKey).toBe('string');

    // The results sheet opens over the list; close it.
    const sheet = await screen.findByRole('dialog');
    const closers = within(sheet).getAllByRole('button', { name: 'Close' });
    const done = closers[closers.length - 1];
    if (done === undefined) throw new Error('no Close button');
    fireEvent.click(done);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // Switching van clears the ticks and offers only that courier's parcel.
    fireEvent.click(screen.getByRole('button', { name: /SHIPROCKET/ }));
    expect(screen.getByLabelText('AWB-S1')).toBeInTheDocument();
    expect(screen.queryByLabelText('AWB-D1')).toBeNull();
  });
});

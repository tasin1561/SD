/** "At our door": filter by the day handed back, and a list to check boxes with. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import type { AwaitingRtoRow } from '@/lib/api-hooks';
import { AtOurDoorList } from '@/app/(authed)/warehouse/rto/_components/awaiting-returns';
import {
  handedBackDay,
  inHandedBackRange,
  returnsCsv,
} from '@/app/(authed)/warehouse/rto/_components/returns-list';
import { renderWithProviders } from './helpers';

function row(awb: string, returnedAt: string | null, over: Partial<AwaitingRtoRow> = {}) {
  return {
    shipmentId: awb,
    shipmentNumber: `SH-${awb}`,
    awbNumber: awb,
    courierCode: 'delhivery',
    stage: 'RETURNED',
    shipmentStatus: 'RTO_DELIVERED',
    orderId: `o-${awb}`,
    orderNumber: `SD-${awb}`,
    orderStatus: 'RTO_IN_TRANSIT',
    sellerName: 'Skydrop(COD)',
    returnedAt,
    waitingHours: 50,
    itemCount: 1,
    ...over,
  } as AwaitingRtoRow;
}

describe('returns list', () => {
  it('counts the day in India, not in UTC', () => {
    expect(handedBackDay(row('1', '2026-12-23T19:00:00.000Z'))).toBe('2026-12-24');
  });

  it('includes both ends, and hides an undated row once a date is chosen', () => {
    const r = row('1', '2026-12-24T06:00:00.000Z');
    expect(inHandedBackRange(r, { from: '2026-12-24', to: '2026-12-24' })).toBe(true);
    expect(inHandedBackRange(r, { from: '2026-12-25', to: '' })).toBe(false);
    expect(inHandedBackRange(row('2', null), { from: '', to: '' })).toBe(true);
    expect(inHandedBackRange(row('2', null), { from: '', to: '2026-12-31' })).toBe(false);
  });

  it('writes the waybill as text and never lets a name run as a formula', () => {
    const csv = returnsCsv(
      [row('38061110698784', '2026-12-24T06:00:00.000Z', { sellerName: '=HACK(1,2)' })],
      ['#', 'Found', 'Waybill'],
    );
    expect(csv).toContain('"=""38061110698784"""');
    expect(csv).toContain(`"'=HACK(1,2)"`);
    expect(csv).toContain('2026-12-24,2,');
  });

  it('shows only the parcels in the chosen dates', async () => {
    renderWithProviders(
      <AtOurDoorList
        rows={[row('OLD1', '2026-12-20T06:00:00.000Z'), row('NEW1', '2026-12-30T06:00:00.000Z')]}
        onPick={vi.fn()}
      />,
    );
    expect(screen.getAllByText('OLD1').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /Handed back/ }));
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-24' } });
    expect(await screen.findByText('Showing 1 of 2')).toBeTruthy();
    expect(screen.queryAllByText('NEW1')).toHaveLength(0);
    expect(screen.getAllByText('OLD1').length).toBeGreaterThan(0);
  });
});

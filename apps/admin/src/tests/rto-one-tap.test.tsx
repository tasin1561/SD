import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { RtoShipmentItem } from '@skydrop/api-client';
import {
  RtoItemRow,
  type RtoInspectPayload,
} from '../app/(authed)/warehouse/rto/_components/rto-item-row';
import { asGood, finishLabelKey } from '../app/(authed)/warehouse/rto/_components/quick-return';

/**
 * Returns in one tap (owner, 2026-12-20: "make the return more easy",
 * "too many selections"). A line opens on "Good — back to stock"; the
 * condition / what-happens editor sits behind "Problem with it".
 */
const item = {
  shipmentItemId: 'si-1',
  skuCode: 'AVIATO-GREE-BLAC',
  productName: 'Aviator OG Sunglass',
  variantLabel: null,
  quantity: 1,
  rtoCondition: null,
  rtoDisposition: null,
  rtoInspectionNotes: null,
  thumbnailUrl: null,
};

function line(over: Partial<RtoShipmentItem> = {}): RtoShipmentItem {
  return {
    ...item,
    orderItemId: 'oi-1',
    rtoInspections: [],
    ...over,
  } as RtoShipmentItem;
}

describe('RTO one-tap line', () => {
  it('opens on one button, with no dropdowns, and that button saves good → back in stock', () => {
    const onSave = vi.fn<(p: RtoInspectPayload) => Promise<void>>(async () => undefined);
    render(<RtoItemRow item={item} saving={false} onSave={onSave} />);
    expect(screen.queryByLabelText('Condition')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Good — back to stock/ }));
    expect(onSave).toHaveBeenCalledWith({ condition: 'GOOD', disposition: 'RESTOCK' });
  });

  it('"Problem with it" opens the editor already set to damaged, kept aside', () => {
    render(<RtoItemRow item={item} saving={false} onSave={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Problem with it/ }));
    expect((screen.getByLabelText('Condition') as HTMLSelectElement).value).toBe('DAMAGED');
    expect((screen.getByLabelText('What happens to it') as HTMLSelectElement).value).toBe(
      'HOLD_DAMAGED',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.queryByLabelText('Condition')).toBeNull();
  });

  it('a line already saved good shows that, with Change', () => {
    render(
      <RtoItemRow
        item={{ ...item, rtoCondition: 'GOOD', rtoDisposition: 'RESTOCK' }}
        saving={false}
        onSave={vi.fn()}
      />,
    );
    expect(screen.getByText(/Good — back to stock/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Change' })).toBeTruthy();
    expect(screen.queryByLabelText('Condition')).toBeNull();
  });

  it('a line already decided otherwise opens in the editor, so its decision is on screen', () => {
    render(
      <RtoItemRow
        item={{ ...item, rtoCondition: 'DAMAGED', rtoDisposition: 'WRITE_OFF' }}
        saving={false}
        onSave={vi.fn()}
      />,
    );
    expect((screen.getByLabelText('What happens to it') as HTMLSelectElement).value).toBe(
      'WRITE_OFF',
    );
  });
});

describe('finishing a return', () => {
  it('treats undecided lines as good → back in stock, and keeps decided ones', () => {
    const out = asGood([
      line(),
      line({ shipmentItemId: 'si-2', rtoCondition: 'DAMAGED', rtoDisposition: 'WRITE_OFF' }),
    ]);
    expect(out.map((i) => [i.rtoCondition, i.rtoDisposition])).toEqual([
      ['GOOD', 'RESTOCK'],
      ['DAMAGED', 'WRITE_OFF'],
    ]);
  });

  it('labels the button by what is left to decide', () => {
    expect(finishLabelKey([line()])).toBe('warehouseRtoRtoStation.allGoodFinish');
    expect(
      finishLabelKey([
        line(),
        line({ shipmentItemId: 'si-2', rtoCondition: 'GOOD', rtoDisposition: 'RESTOCK' }),
      ]),
    ).toBe('warehouseRtoRtoStation.finishRestGood');
    expect(finishLabelKey([line({ rtoCondition: 'GOOD', rtoDisposition: 'RESTOCK' })])).toBe(
      'warehouseRtoRtoStation.finishReturn',
    );
  });
});

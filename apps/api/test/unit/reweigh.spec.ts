import { Prisma } from '@skydrop/db';
import { reweighOf, type ReweighTxn } from '../../src/modules/courier-cost-sync/services/reweigh';

let clock = 0;
const row = (
  kind: 'DEBIT' | 'CREDIT',
  shipmentStatus: string,
  amount: string,
  cgm: number,
): ReweighTxn => ({
  kind,
  shipmentStatus,
  amountInr: new Prisma.Decimal(amount),
  occurredAt: new Date(Date.UTC(2026, 10, 1) + (clock += 3_600_000)),
  detail: { cgm },
});

describe('reweighOf', () => {
  it('a return: the heavier charge less the return charge it replaced', () => {
    // 38061110669270, as Delhivery's own export has it.
    const r = reweighOf([
      row('DEBIT', 'Manifested', '60.01', 110),
      row('CREDIT', 'In Transit', '60.01', 110),
      row('DEBIT', 'In Transit', '58.64', 110),
      row('CREDIT', 'RTO', '58.64', 280),
      row('DEBIT', 'RTO', '114.93', 280),
    ]);
    expect(r).toMatchObject({ kind: 'RETURN', bookedGrams: 110, chargedGrams: 280 });
    expect(r?.extraInr.toFixed(2)).toBe('56.29');
  });

  it('a second re-weigh is measured from the charge at the booked weight', () => {
    const r = reweighOf([
      row('DEBIT', 'In Transit', '58.64', 110),
      row('DEBIT', 'RTO', '114.93', 280),
      row('DEBIT', 'RTO', '171.22', 600),
    ]);
    expect(r?.extraInr.toFixed(2)).toBe('112.58');
  });

  it('a delivered parcel too', () => {
    const r = reweighOf([
      row('DEBIT', 'Manifested', '60.01', 170),
      row('CREDIT', 'Delivered', '60.01', 340),
      row('DEBIT', 'Delivered', '88.14', 340),
    ]);
    expect(r?.kind).toBe('DELIVERY');
    expect(r?.extraInr.toFixed(2)).toBe('28.13');
  });

  it('claims nothing where the difference would mix two price lists', () => {
    expect(
      reweighOf([row('DEBIT', 'Manifested', '60.01', 110), row('DEBIT', 'RTO', '114.93', 300)]),
    ).toBeNull();
    expect(
      reweighOf([
        row('DEBIT', 'In Transit', '58.64', 110),
        row('DEBIT', 'Delivered', '88.14', 300),
      ]),
    ).toBeNull();
  });

  it('claims nothing when it was not heavier, cost no more, or has no weight', () => {
    const base = row('DEBIT', 'In Transit', '114.93', 280);
    expect(reweighOf([base, row('DEBIT', 'RTO', '58.64', 110)])).toBeNull();
    expect(reweighOf([base, row('DEBIT', 'RTO', '114.93', 320)])).toBeNull();
    expect(reweighOf([base, { ...row('DEBIT', 'RTO', '200.00', 900), detail: null }])).toBeNull();
    expect(reweighOf([base])).toBeNull();
    expect(reweighOf([])).toBeNull();
  });
});

import { shiprocketOrderMoney } from '../../src/modules/courier-awb/services/shiprocket-order-money';

/**
 * 5 Dec 2026: a ₹1,000 COD parcel was booked with Shiprocket as a ₹1,400
 * order (its declared value), so the courier was asked to collect ₹1,400.
 * For COD the order total Shiprocket collects must BE the COD amount.
 */
describe('shiprocketOrderMoney', () => {
  it('COD: the total is the COD amount, never the declared value', () => {
    const m = shiprocketOrderMoney({
      codAmountInr: '1000.00',
      declaredValueInr: '1400.00',
      items: [{ quantity: 1, unitPriceInr: 1400 }],
    });
    expect(m).toEqual({ subTotalInr: 1000, unitPricesInr: [1000] });
  });

  it('COD: item prices are scaled to the COD in proportion to their worth', () => {
    const m = shiprocketOrderMoney({
      codAmountInr: '1500.00',
      declaredValueInr: '3000.00',
      items: [
        { quantity: 2, unitPriceInr: 1000 },
        { quantity: 1, unitPriceInr: 1000 },
      ],
    });
    expect(m.subTotalInr).toBe(1500);
    expect(m.unitPricesInr).toEqual([500, 500]);
  });

  it('COD with no item prices: split by units', () => {
    const m = shiprocketOrderMoney({
      codAmountInr: '900.00',
      declaredValueInr: '0',
      items: [
        { quantity: 1, unitPriceInr: 0 },
        { quantity: 2, unitPriceInr: 0 },
      ],
    });
    expect(m).toEqual({ subTotalInr: 900, unitPricesInr: [300, 300] });
  });

  it('prepaid: unchanged — the declared value and the given prices', () => {
    const m = shiprocketOrderMoney({
      codAmountInr: null,
      declaredValueInr: '1400.00',
      items: [{ quantity: 1, unitPriceInr: 1400 }],
    });
    expect(m).toEqual({ subTotalInr: 1400, unitPricesInr: [1400] });
  });
});

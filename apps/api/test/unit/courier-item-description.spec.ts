import {
  courierItemDescription,
  courierItemName,
} from '../../src/modules/courier-awb/services/courier-item-description';

describe('courierItemDescription — the courier export reads the client SKU and quantity', () => {
  it('is the SKU exactly as kept, with the quantity in brackets', () => {
    expect(courierItemDescription([{ skuCode: 'Food Supplement(NHS)', quantity: 1 }])).toBe(
      'Food Supplement(NHS)(1)',
    );
    expect(courierItemDescription([{ skuCode: 'Elite Collagen', quantity: 2 }])).toBe(
      'Elite Collagen(2)',
    );
  });

  it('joins several lines with a comma, never a semicolon', () => {
    const d = courierItemDescription([
      { skuCode: 'Elite Collagen', quantity: 1 },
      { skuCode: 'Keto Blue Tea', quantity: 2 },
    ]);
    expect(d).toBe('Elite Collagen(1), Keto Blue Tea(2)');
    expect(d).not.toContain(';');
  });

  it('trims stray spaces around a SKU', () => {
    expect(courierItemDescription([{ skuCode: '  Slim Juice ', quantity: 1 }])).toBe(
      'Slim Juice(1)',
    );
  });
});

describe('courierItemDescription — a line with no SKU', () => {
  it('falls back to the product name', () => {
    expect(courierItemDescription([{ skuCode: '', productName: 'Slim Juice', quantity: 1 }])).toBe(
      'Slim Juice(1)',
    );
  });
});

describe('courierItemName — the name Shiprocket stores is the client SKU', () => {
  it('is the SKU, not the catalogue name', () => {
    expect(courierItemName({ skuCode: 'Coffee', productName: 'Elite Collagen' })).toBe('Coffee');
  });

  it('trims the SKU', () => {
    expect(courierItemName({ skuCode: '  Food Supplement(NHS) ', productName: 'X' })).toBe(
      'Food Supplement(NHS)',
    );
  });

  it('falls back to the product name when there is no SKU', () => {
    expect(courierItemName({ skuCode: null, productName: 'Slim Juice' })).toBe('Slim Juice');
  });
});

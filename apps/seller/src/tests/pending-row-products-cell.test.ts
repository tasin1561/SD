import { describe, expect, it } from 'vitest';
import { composeCell } from '../app/(authed)/orders/pending/_components/row-products';
import type { PickedLine } from '@/components/product-picker';

/**
 * The waiting-row product picker writes the ONE cell the importer reads
 * (server `sku-cell.ts`): a plain SKU and its quantity for one product,
 * "SKU x2, SKU" with quantity 1 for several.
 */
const line = (skuCode: string, quantity: string): PickedLine => ({
  key: 1,
  variantId: `v:${skuCode}`,
  skuCode,
  productName: skuCode,
  variantLabel: null,
  imageUrl: null,
  weightGrams: null,
  catalogueValueInr: null,
  quantity,
  unitPriceInr: '',
});

describe('composeCell', () => {
  it('one product is its SKU and its quantity', () => {
    expect(composeCell([line('Coffee', '3')], [])).toEqual({ productSku: 'Coffee', quantity: '3' });
  });
  it('several products are one cell with counts, quantity 1', () => {
    expect(composeCell([line('Blue Tea', '2'), line('Coffee', '1')], [])).toEqual({
      productSku: 'Blue Tea x2, Coffee',
      quantity: '1',
    });
  });
  it('an unknown part stays in the cell, so the row stays stopped', () => {
    expect(composeCell([line('Coffee', '1')], ['Cofee'])).toEqual({
      productSku: 'Coffee, Cofee',
      quantity: '1',
    });
  });
});

import {
  expandGroups,
  resolveSkuCell,
  skuLookupKeys,
} from '../../src/modules/order-csv-import/services/sku-cell';
import type { CoercedOrderGroup } from '../../src/modules/order-csv-import/services/order-csv-parser.service';

/**
 * Several products in one SKU cell (owner, 2026-12-12): "Blue Tea, Coffee"
 * with quantity 1 is ONE order with two lines, one of each.
 */
const catalogue = new Set([
  'Blue Tea',
  'Coffee',
  'Food supplement( BMC)',
  'Food supplement (BBS)',
  // A real SKU of this client that contains a comma.
  'Food supplement(NSG), Food Supplement(VFM)',
  'Food supplement(NSG)',
]);

describe('resolveSkuCell', () => {
  it('a SKU is itself', () => {
    expect(resolveSkuCell('Coffee', catalogue)).toEqual(new Map([['Coffee', 1]]));
  });
  it('a list of SKUs is each of them', () => {
    expect(resolveSkuCell('Blue Tea, Coffee', catalogue)).toEqual(
      new Map([
        ['Blue Tea', 1],
        ['Coffee', 1],
      ]),
    );
    expect(resolveSkuCell('Food supplement( BMC), Food supplement (BBS)', catalogue)).toEqual(
      new Map([
        ['Food supplement( BMC)', 1],
        ['Food supplement (BBS)', 1],
      ]),
    );
  });
  it('a real SKU containing a comma stays ONE product', () => {
    expect(resolveSkuCell('Food supplement(NSG), Food Supplement(VFM)', catalogue)).toEqual(
      new Map([['Food supplement(NSG), Food Supplement(VFM)', 1]]),
    );
  });
  it('a product named twice is that product twice', () => {
    expect(resolveSkuCell('Coffee, Coffee', catalogue)).toEqual(new Map([['Coffee', 2]]));
  });
  it('a part may carry its own count: "Blue Tea x2, Coffee"', () => {
    expect(resolveSkuCell('Blue Tea x2, Coffee', catalogue)).toEqual(
      new Map([
        ['Blue Tea', 2],
        ['Coffee', 1],
      ]),
    );
    expect(resolveSkuCell('Coffee ×3', catalogue)).toEqual(new Map([['Coffee', 3]]));
    expect(resolveSkuCell('Blue Tea*2, Coffee X 4', catalogue)).toEqual(
      new Map([
        ['Blue Tea', 2],
        ['Coffee', 4],
      ]),
    );
  });
  it('a count on an unknown product still refuses the cell', () => {
    expect(resolveSkuCell('Cofee x2, Blue Tea', catalogue)).toBeNull();
  });
  it('one unknown part refuses the whole cell — nothing silently dropped', () => {
    expect(resolveSkuCell('Blue Tea, Cofee', catalogue)).toBeNull();
    expect(resolveSkuCell('Nothing', catalogue)).toBeNull();
    expect(resolveSkuCell('  ', catalogue)).toBeNull();
  });
  it('looks up each cell whole and its parts', () => {
    expect(skuLookupKeys([' Blue Tea, Coffee ', 'Coffee'])).toEqual([
      'Blue Tea, Coffee',
      'Blue Tea',
      'Coffee',
    ]);
  });
});

describe('expandGroups', () => {
  const group = (sku: string, quantity: number): CoercedOrderGroup =>
    ({
      ref: 'Napisa (MM)12',
      rowNumbers: [102],
      lines: [{ productSku: sku, quantity, retailUnitPrice: 2300 }],
    }) as unknown as CoercedOrderGroup;
  const lookup = async (skus: readonly string[]) => new Set(skus.filter((s) => catalogue.has(s)));

  it('turns one "Blue Tea, Coffee" line into two, each with the row quantity', async () => {
    const [g] = await expandGroups([group('Blue Tea, Coffee', 2)], lookup);
    expect(g!.lines).toEqual([
      { productSku: 'Blue Tea', quantity: 2 },
      { productSku: 'Coffee', quantity: 2 },
    ]);
  });
  it("multiplies a part's own count by the row quantity", async () => {
    const [g] = await expandGroups([group('Blue Tea x2, Coffee', 3)], lookup);
    expect(g!.lines).toEqual([
      { productSku: 'Blue Tea', quantity: 6 },
      { productSku: 'Coffee', quantity: 3 },
    ]);
  });
  it('leaves a plain SKU, its price included, exactly as it was', async () => {
    const [g] = await expandGroups([group('Coffee', 1)], lookup);
    expect(g!.lines).toEqual([{ productSku: 'Coffee', quantity: 1, retailUnitPrice: 2300 }]);
  });
  it('leaves an unknown list alone, for the importer to refuse by name', async () => {
    const [g] = await expandGroups([group('Blue Tea, Cofee', 1)], lookup);
    expect(g!.lines).toEqual([
      { productSku: 'Blue Tea, Cofee', quantity: 1, retailUnitPrice: 2300 },
    ]);
  });
});

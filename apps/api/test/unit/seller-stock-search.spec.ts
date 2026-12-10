import { SellerStockService } from '../../src/modules/inventory-stock/services/seller-stock.service';

/**
 * Inventory search (owner, 2026-12-10): SKU, variant label or product
 * name, any case, filtered BEFORE paging so page 1 holds the matches.
 */
function row(skuCode: string, productId: string, variantLabel: string | null = null) {
  return {
    variantId: `v-${skuCode}`,
    productId,
    skuCode,
    variantLabel,
    status: 'ACTIVE',
    qtyOnHand: 1,
    qtyReserved: 0,
    qtyAvailable: 1,
    lowStockThreshold: null,
    isLowStock: false,
    warehouseCount: 1,
    qtyInTransit: 0,
  };
}

function svc() {
  const rows = [
    row('Food supplement (BMS)', 'p-mango'),
    row('Food supplement (BBS)', 'p-bio'),
    row('Blue Tea', 'p-keto', '250g'),
    row('Coffee', 'p-collagen'),
  ];
  const names: Record<string, string> = {
    'p-mango': 'Mango Breast Enlargement Spray Cream',
    'p-bio': 'Bio Balance Stretch Mark Cream',
    'p-keto': 'Keto Blue',
    'p-collagen': 'Elite Collagen',
  };
  const prisma = {
    client: {
      product: {
        findMany: async (a: { where: { name: { contains: string } } }) =>
          Object.entries(names)
            .filter(([, n]) => n.toLowerCase().includes(a.where.name.contains.toLowerCase()))
            .map(([id]) => ({ id })),
      },
    },
  };
  const s = new SellerStockService(prisma as never, {} as never);
  (s as unknown as { merged: () => Promise<Map<string, unknown>> }).merged = async () =>
    new Map(rows.map((r) => [r.variantId, r]));
  return s;
}

const skus = async (search?: string, page = 1, pageSize = 20) =>
  (
    await svc().list('s1', { ...(search === undefined ? {} : { search }), page, pageSize })
  ).items.map((r) => r.skuCode);

describe('SellerStockService.list search', () => {
  it('no search lists everything, sorted by SKU', async () => {
    expect(await skus()).toEqual([
      'Blue Tea',
      'Coffee',
      'Food supplement (BBS)',
      'Food supplement (BMS)',
    ]);
  });
  it('matches part of a SKU, any case', async () => {
    expect(await skus('bms')).toEqual(['Food supplement (BMS)']);
  });
  it('matches the product name', async () => {
    expect(await skus('mango')).toEqual(['Food supplement (BMS)']);
    expect(await skus('collagen')).toEqual(['Coffee']);
  });
  it('matches the variant label', async () => {
    expect(await skus('250')).toEqual(['Blue Tea']);
  });
  it('filters before paging, and the total is the match count', async () => {
    const r = await svc().list('s1', { search: 'cream', page: 1, pageSize: 1 });
    expect(r.total).toBe(2);
    expect(r.items).toHaveLength(1);
  });
});

import { CatalogVariantService } from '../../src/modules/catalog-variant/services/catalog-variant.service';
import type { PrismaService } from '../../src/infrastructure/prisma/prisma.service';

type Any = Record<string, unknown>;

const ctx = { ipAddress: null, userAgent: null, requestId: 'r1' } as never;

/**
 * Editing a SKU (owner, 2026-12-10). The scannable code is
 * `barcode ?? skuCode` (LBL-2), so a rename on a variant with no barcode
 * of its own must hand the OLD SKU to `barcode`, or every sticker already
 * on the shelf stops scanning.
 */
function makeSut(
  current: { skuCode: string; barcode: string | null },
  barcodeOwner: { skuCode: string } | null = null,
) {
  const updates: Any[] = [];
  const audits: Any[] = [];
  const tx: Any = {
    productVariant: {
      update: async (a: Any) => {
        updates.push(a);
        return { id: 'v1' };
      },
    },
  };
  const client: Any = {
    product: { findFirst: async () => ({ id: 'p1' }) },
    productVariant: {
      findFirst: async (a: { where: Any }) =>
        'barcode' in a.where ? barcodeOwner : { id: 'v1', status: 'ACTIVE', ...current },
    },
    $transaction: async (fn: (t: Any) => Promise<unknown>) => fn(tx),
  };
  const audit = {
    log: async (a: Any) => {
      audits.push(a);
    },
  };
  const svc = new CatalogVariantService(
    { client } as unknown as PrismaService,
    audit as never,
    {} as never,
  );
  return { svc, updates, audits };
}

describe('CatalogVariantService.update — SKU rename', () => {
  it('keeps the old SKU scannable by making it the barcode', async () => {
    const sut = makeSut({ skuCode: 'Dietary Supplement(PLC)', barcode: null });
    await sut.svc.update('s1', 'p1', 'v1', { skuCode: '  Food Supplement(PLC) ' }, ctx);
    const data = sut.updates[0]?.['data'] as Any;
    expect(data['skuCode']).toBe('Food Supplement(PLC)');
    expect(data['barcode']).toBe('Dietary Supplement(PLC)');
    const changes = sut.audits[0]?.['changes'] as Any;
    expect(changes['previousSkuCode']).toBe('Dietary Supplement(PLC)');
  });

  it('leaves a real barcode alone', async () => {
    const sut = makeSut({ skuCode: 'OLD', barcode: '8901234567890' });
    await sut.svc.update('s1', 'p1', 'v1', { skuCode: 'NEW' }, ctx);
    const data = sut.updates[0]?.['data'] as Any;
    expect(data['skuCode']).toBe('NEW');
    expect(data['barcode']).toBeUndefined();
  });

  it('a barcode sent with the rename wins over the old SKU', async () => {
    const sut = makeSut({ skuCode: 'OLD', barcode: null });
    await sut.svc.update('s1', 'p1', 'v1', { skuCode: 'NEW', barcode: 'EAN1' }, ctx);
    expect((sut.updates[0]?.['data'] as Any)['barcode']).toBe('EAN1');
  });

  it('the same SKU sent back is not a rename', async () => {
    const sut = makeSut({ skuCode: 'SAME', barcode: null });
    await sut.svc.update('s1', 'p1', 'v1', { skuCode: 'SAME', weightGrams: 120 }, ctx);
    const data = sut.updates[0]?.['data'] as Any;
    expect(data['skuCode']).toBeUndefined();
    expect(data['barcode']).toBeUndefined();
  });

  it('refuses a blank SKU', async () => {
    const sut = makeSut({ skuCode: 'OLD', barcode: null });
    await expect(sut.svc.update('s1', 'p1', 'v1', { skuCode: '   ' }, ctx)).rejects.toMatchObject({
      response: { code: 'SKU_REQUIRED' },
    });
    expect(sut.updates).toHaveLength(0);
  });

  it("refuses a SKU that is another product's barcode", async () => {
    const sut = makeSut({ skuCode: 'NEW-B', barcode: null }, { skuCode: 'A-RENAMED' });
    await expect(sut.svc.update('s1', 'p1', 'v1', { skuCode: 'OLD-A' }, ctx)).rejects.toMatchObject(
      {
        response: { code: 'SKU_IS_ANOTHER_BARCODE' },
      },
    );
    expect(sut.updates).toHaveLength(0);
  });
});

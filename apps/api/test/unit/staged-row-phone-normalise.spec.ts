import { StagedOrderRowService } from '../../src/modules/order-csv-import/services/staged-order-row.service';

/**
 * Owner, 2026-12-10: a client typed 7586884042 into a waiting CSV row and
 * was told "Must be E.164". The uploaded file's phones are normalised at
 * the import boundary (`normalizeIndianPhone`); a hand edit is the same
 * boundary, so the same national formats are accepted and stored as +91.
 */
const base = {
  externalRef: 'Burhan Uddin (S. SK)100',
  productSku: 'Dietary Supplement(PLC)',
  quantity: 1,
  customerName: 'Burhan Uddin',
  addressLine1: 'Village: Kodalia',
  city: 'Basirhat',
  state: 'West Bengal',
  pinCode: '743429',
  codAmount: 0,
};

function svc(stored: Record<string, unknown>) {
  const writes: Array<Record<string, unknown>> = [];
  const row = {
    id: 'r1',
    uploadId: 'u1',
    sellerId: 's1',
    rowNumber: 78,
    data: stored,
    problems: [],
    status: 'NEEDS_INPUT',
    duplicateOf: null,
    resolvedOrderId: null,
    createdAt: new Date(),
  };
  const prisma = {
    client: {
      stagedOrderRow: {
        findFirst: async () => row,
        update: async (a: { data: Record<string, unknown> }) => {
          writes.push(a.data);
          return { ...row, ...a.data };
        },
      },
    },
  };
  return { s: new StagedOrderRowService(prisma as never, {} as never), writes };
}

const phoneProblems = (s: StagedOrderRowService, phone: string) =>
  s.validate({ ...base, customerPhone: phone }).filter((p) => p.field === 'customerPhone');

describe('a waiting row accepts an Indian phone the way the file does', () => {
  const { s } = svc(base);

  it.each(['7586884042', '07586884042', '917586884042', '+917586884042', '75868 84042'])(
    '%s is a valid phone',
    (phone) => {
      expect(phoneProblems(s, phone)).toEqual([]);
    },
  );

  it.each(['COD', '12345', '1586884042'])('%s is still refused', (phone) => {
    expect(phoneProblems(s, phone)).toHaveLength(1);
  });

  it('a hand edit stores the phone as +91…', async () => {
    const { s: sut, writes } = svc(base);
    await sut.patch('s1', 'r1', { customerPhone: '7586884042' });
    expect((writes[0]!['data'] as Record<string, unknown>)['customerPhone']).toBe('+917586884042');
  });
});

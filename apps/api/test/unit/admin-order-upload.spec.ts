import { NotFoundException } from '@nestjs/common';
import { BulkUploadStatus, StagedRowStatus } from '@skydrop/db';
import type { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import type { SpacesService } from '../../src/infrastructure/spaces/spaces.service';
import { AdminOrderUploadService } from '../../src/modules/order-csv-import/services/admin-order-upload.service';

function upload(over: Record<string, unknown> = {}) {
  return {
    id: 'u-1',
    createdAt: new Date('2026-12-16T05:00:00Z'),
    fileName: '16 dec orders.csv',
    fileSizeBytes: 2048,
    status: BulkUploadStatus.COMPLETED,
    sellerId: 's-1',
    rowCount: 40,
    ordersCreated: 37,
    rowsFailed: 1,
    rowsSkipped: 0,
    errorReportKey: null,
    uploadedByStaffId: null,
    uploadedByStoreUserId: null,
    seller: { companyName: 'MS Exports' },
    resellerStore: null,
    uploadedBySeller: { companyName: 'MS Exports' },
    uploadedByStaff: null,
    ...over,
  };
}

function makeSut(opts: {
  rows?: ReturnType<typeof upload>[];
  waiting?: Array<{ uploadId: string; _count: { _all: number } }>;
  one?: { fileName: string; spacesKey: string; errorReportKey: string | null } | null;
  bytes?: Buffer | null;
}) {
  const findMany = jest.fn(async (args: { distinct?: unknown }) =>
    args.distinct !== undefined
      ? [{ sellerId: 's-1', seller: { companyName: 'MS Exports' } }]
      : (opts.rows ?? []),
  );
  const groupBy = jest.fn(async (_a: unknown) => opts.waiting ?? []);
  const prisma = {
    client: {
      bulkOrderUpload: {
        findMany,
        count: jest.fn(async () => (opts.rows ?? []).length),
        findFirst: jest.fn(async () => (opts.one === undefined ? null : opts.one)),
      },
      stagedOrderRow: { groupBy },
    },
  } as unknown as PrismaService;
  const spaces = {
    getObject: jest.fn(async () => (opts.bytes === undefined ? null : opts.bytes)),
  } as unknown as SpacesService;
  return { svc: new AdminOrderUploadService(prisma, spaces), findMany, groupBy };
}

describe('AdminOrderUploadService', () => {
  it('lists uploads across clients with who uploaded and the rows still waiting', async () => {
    const { svc, groupBy } = makeSut({
      rows: [
        upload(),
        upload({
          id: 'u-2',
          uploadedByStaffId: 'st-1',
          uploadedByStaff: { emailDisplay: 'nurin@x.in' },
        }),
      ],
      waiting: [{ uploadId: 'u-1', _count: { _all: 2 } }],
    });
    const r = await svc.list({});
    expect(r.items.map((i) => [i.uploadedBy, i.uploadedByName, i.rowsWaiting])).toEqual([
      ['CLIENT', 'MS Exports', 2],
      ['STAFF', 'nurin@x.in', 0],
    ]);
    expect(r.sellers).toEqual([{ id: 's-1', name: 'MS Exports' }]);
    const where = (groupBy.mock.calls[0]?.[0] as { where: { status: { in: string[] } } }).where;
    expect(where.status.in).toEqual([
      StagedRowStatus.NEEDS_INPUT,
      StagedRowStatus.DUPLICATE_SUSPECTED,
    ]);
  });

  it('filters by client when asked', async () => {
    const { svc, findMany } = makeSut({ rows: [] });
    await svc.list({ sellerId: 's-1' });
    expect((findMany.mock.calls[0]?.[0] as { where: unknown }).where).toMatchObject({
      sellerId: 's-1',
      deletedAt: null,
    });
  });

  it('returns the original file exactly, base64', async () => {
    const { svc } = makeSut({
      one: { fileName: '16 dec orders.csv', spacesKey: 'k', errorReportKey: null },
      bytes: Buffer.from('SKU,Qty\nFood Supplement(NHS),1\n'),
    });
    const f = await svc.originalFile('u-1');
    expect(f.fileName).toBe('16 dec orders.csv');
    expect(f.contentType).toContain('text/csv');
    expect(Buffer.from(f.base64, 'base64').toString()).toContain('Food Supplement(NHS)');
  });

  it('says so when the upload or its file is missing', async () => {
    await expect(makeSut({ one: null }).svc.originalFile('x')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      makeSut({
        one: { fileName: 'a.csv', spacesKey: 'k', errorReportKey: null },
      }).svc.originalFile('x'),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      makeSut({ one: { fileName: 'a.csv', spacesKey: 'k', errorReportKey: null } }).svc.errorReport(
        'x',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

import { Injectable, NotFoundException } from '@nestjs/common';
import { BulkUploadStatus, Prisma, StagedRowStatus } from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { SpacesService } from '../../../infrastructure/spaces/spaces.service';

export interface AdminOrderUploadRow {
  readonly id: string;
  readonly createdAt: string;
  readonly fileName: string;
  readonly fileSizeBytes: number;
  readonly status: BulkUploadStatus;
  readonly sellerId: string;
  readonly sellerName: string;
  /** A member store's upload carries the store; a client's own does not. */
  readonly storeName: string | null;
  /** Who pressed upload: a client login, a staff member, or a store user. */
  readonly uploadedBy: 'CLIENT' | 'STAFF' | 'STORE';
  readonly uploadedByName: string | null;
  readonly rowCount: number;
  readonly ordersCreated: number;
  readonly rowsFailed: number;
  readonly rowsSkipped: number;
  /** Rows still in the client's waiting list from this file. */
  readonly rowsWaiting: number;
  readonly hasErrorReport: boolean;
}

export interface AdminOrderUploadPage {
  readonly items: readonly AdminOrderUploadRow[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  /** Every client that has uploaded, for the filter. */
  readonly sellers: ReadonlyArray<{ readonly id: string; readonly name: string }>;
}

export interface AdminUploadFile {
  readonly fileName: string;
  readonly contentType: string;
  /** The bytes, base64 — inline, so there is no second fetch or link to share. */
  readonly base64: string;
}

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * ORDER UPLOADS for staff (owner, 2026-12-23: "see all the bulk csv
 * uploads"). Every order CSV a client (or staff on their behalf, or a
 * member store) uploaded, newest first, with the counts the importer
 * kept and the ORIGINAL file, exactly as uploaded, to download.
 *
 * Read-only. The file is fetched from storage on request and returned
 * inline; nothing here changes an upload, a row or an order.
 */
@Injectable()
export class AdminOrderUploadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly spaces: SpacesService,
  ) {}

  async list(query: {
    readonly sellerId?: string | undefined;
    readonly page?: number | undefined;
    readonly pageSize?: number | undefined;
  }): Promise<AdminOrderUploadPage> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 25));
    const where: Prisma.BulkOrderUploadWhereInput = {
      deletedAt: null,
      ...(query.sellerId === undefined ? {} : { sellerId: query.sellerId }),
    };
    const [rows, total, sellerIds] = await Promise.all([
      this.prisma.client.bulkOrderUpload.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: pageSize,
        skip: (page - 1) * pageSize,
        select: {
          id: true,
          createdAt: true,
          fileName: true,
          fileSizeBytes: true,
          status: true,
          sellerId: true,
          rowCount: true,
          ordersCreated: true,
          rowsFailed: true,
          rowsSkipped: true,
          errorReportKey: true,
          uploadedByStaffId: true,
          uploadedByStoreUserId: true,
          seller: { select: { companyName: true } },
          resellerStore: { select: { name: true } },
          uploadedBySeller: { select: { companyName: true } },
          uploadedByStaff: { select: { emailDisplay: true } },
        },
      }),
      this.prisma.client.bulkOrderUpload.count({ where }),
      this.prisma.client.bulkOrderUpload.findMany({
        where: { deletedAt: null },
        distinct: ['sellerId'],
        select: { sellerId: true, seller: { select: { companyName: true } } },
      }),
    ]);

    const waiting =
      rows.length === 0
        ? []
        : await this.prisma.client.stagedOrderRow.groupBy({
            by: ['uploadId'],
            where: {
              uploadId: { in: rows.map((r) => r.id) },
              status: { in: [StagedRowStatus.NEEDS_INPUT, StagedRowStatus.DUPLICATE_SUSPECTED] },
            },
            _count: { _all: true },
          });
    const waitingBy = new Map(waiting.map((w) => [w.uploadId, w._count._all]));

    return {
      items: rows.map((r) => ({
        id: r.id,
        createdAt: r.createdAt.toISOString(),
        fileName: r.fileName,
        fileSizeBytes: r.fileSizeBytes,
        status: r.status,
        sellerId: r.sellerId,
        sellerName: r.seller.companyName,
        storeName: r.resellerStore?.name ?? null,
        uploadedBy:
          r.uploadedByStaffId !== null
            ? 'STAFF'
            : r.uploadedByStoreUserId !== null
              ? 'STORE'
              : 'CLIENT',
        uploadedByName:
          r.uploadedByStaff !== null
            ? r.uploadedByStaff.emailDisplay
            : (r.uploadedBySeller?.companyName ?? null),
        rowCount: r.rowCount,
        ordersCreated: r.ordersCreated,
        rowsFailed: r.rowsFailed,
        rowsSkipped: r.rowsSkipped,
        rowsWaiting: waitingBy.get(r.id) ?? 0,
        hasErrorReport: r.errorReportKey !== null,
      })),
      total,
      page,
      pageSize,
      sellers: sellerIds
        .map((s) => ({ id: s.sellerId, name: s.seller.companyName }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  /** The file exactly as it was uploaded. */
  async originalFile(id: string): Promise<AdminUploadFile> {
    const u = await this.find(id);
    const bytes = await this.spaces.getObject(u.spacesKey);
    if (bytes === null) {
      throw new NotFoundException({
        code: 'UPLOAD_FILE_UNREADABLE',
        message: 'The uploaded file could not be read from storage.',
      });
    }
    return {
      fileName: u.fileName,
      contentType: /\.xlsx$/i.test(u.fileName) ? XLSX : 'text/csv; charset=utf-8',
      base64: bytes.toString('base64'),
    };
  }

  /** The rows that failed, as the client was given them. */
  async errorReport(id: string): Promise<AdminUploadFile> {
    const u = await this.find(id);
    if (u.errorReportKey === null) {
      throw new NotFoundException({
        code: 'NO_ERROR_REPORT',
        message: 'This upload has no error report (no failed rows).',
      });
    }
    const bytes = await this.spaces.getObject(u.errorReportKey);
    if (bytes === null) {
      throw new NotFoundException({
        code: 'ERROR_REPORT_UNREADABLE',
        message: 'Error report could not be read from storage',
      });
    }
    return {
      fileName: `${u.fileName.replace(/\.(csv|xlsx)$/i, '')}-errors.csv`,
      contentType: 'text/csv; charset=utf-8',
      base64: bytes.toString('base64'),
    };
  }

  private async find(
    id: string,
  ): Promise<{ fileName: string; spacesKey: string; errorReportKey: string | null }> {
    const u = await this.prisma.client.bulkOrderUpload.findFirst({
      where: { id, deletedAt: null },
      select: { fileName: true, spacesKey: true, errorReportKey: true },
    });
    if (u === null) {
      throw new NotFoundException({
        code: 'UPLOAD_NOT_FOUND',
        message: 'Order CSV import not found',
      });
    }
    return u;
  }
}

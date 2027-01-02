import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ActorType, BulkUploadStatus, StoreOrderScope, type Prisma } from '@skydrop/db';
import { EnvService } from '../../../config/env.service';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { SpacesService } from '../../../infrastructure/spaces/spaces.service';
import { AuditLogService } from '../../auth-common/services/audit-log.service';
import { ResellerOrderService } from '../../order/services/reseller-order.service';
import { ORDER_CSV_STORE_REQUIRED_FIELDS, type OrderCsvField } from '../order-csv-fields';
import { buildStoreOrderCsvKey, parseStoreOrderCsvKey } from '../order-csv-key';
import { OrderCsvImportQueue } from '../queue/order-csv-import.queue';
import type {
  PresignOrderCsvDto,
  PreviewOrderCsvDto,
  ProcessOrderCsvDto,
} from '../dto/order-csv-import.dto';
import { OrderCsvParserService } from './order-csv-parser.service';
import type {
  BulkOrderUploadView,
  CsvPresignResult,
  OrderCsvPreviewResult,
} from './order-csv-import.service';
import { buildTemplateXlsx, XLSX_CONTENT_TYPE } from '../order-xlsx';
import { xlsxReportKeyFor } from '../order-csv-key';
import { presignContentType } from './order-csv-import.service';
import { CSV_TEMPLATE_PREFIX } from '../../../common/text/csv-separator-hint';
import { COURIER_CHOICE_OFF_REASON, withoutRequestedCourier } from '../order-csv-fields';

/**
 * The store's template: the seller's columns plus the SELLING PRICE.
 *
 * The column is offered but not REQUIRED (2026-09-19): a row that leaves
 * it blank is priced at the seller's suggested retail for this store. It
 * stays on the template because stating it is the common case and a
 * column nobody can see is a column nobody fills in.
 */
export const STORE_TEMPLATE_COLUMNS: Array<[string, string, string]> = [
  ['Product SKU', 'TSHIRT-001-RED-M', 'CAP-001-NAVY'],
  ['Quantity', '2', '1'],
  ['Retail Price', '499', '299'],
  ['Customer Name', 'Asha Verma', 'Asha Verma'],
  ['Customer Phone', '+919876543210', '+919876543210'],
  ['Customer Email', 'asha@example.com', 'asha@example.com'],
  ['Address Line1', '12 MG Road', '12 MG Road'],
  ['Address Line2', 'Near City Hospital', 'Near City Hospital'],
  ['City', 'Bengaluru', 'Bengaluru'],
  ['State', 'Karnataka', 'Karnataka'],
  ['Pin Code', '560001', '560001'],
  ['COD Amount', '1297', '1297'],
  ['External Ref', 'STORE-1001', 'STORE-1001'],
];

const UPLOAD_VIEW_SELECT = {
  id: true,
  fileName: true,
  status: true,
  rowCount: true,
  ordersCreated: true,
  rowsFailed: true,
  rowsSkipped: true,
  errorReportKey: true,
  startedAt: true,
  completedAt: true,
  createdAt: true,
} as const;

type StoreUserRef = { readonly id: string; readonly storeId: string; readonly sellerId: string };

/**
 * ASSOC-1 — whose imports this caller may read.
 *
 * `bulk_order_uploads.uploaded_by_store_user_id` has always recorded who
 * pressed Import, so this is a filter rather than a schema change. It
 * matters for the ERROR REPORT above all: that file is the rejected rows
 * of somebody's upload, customer names, phones and addresses included,
 * so a store-wide scope let an associate download a colleague's
 * customers — "only his customers" breached by a different door.
 *
 * Absent means the whole store, which is what every caller meant before
 * associates existed.
 */
function ownUploads(storeId: string, viewer?: StoreUploadViewer): Prisma.BulkOrderUploadWhereInput {
  return {
    resellerStoreId: storeId,
    deletedAt: null,
    ...(viewer === undefined || viewer.orderScope !== StoreOrderScope.OWN
      ? {}
      : { uploadedByStoreUserId: viewer.storeUserId }),
  };
}

export interface StoreUploadViewer {
  readonly storeUserId: string;
  readonly orderScope: StoreOrderScope;
}

/**
 * RS-5 — a reseller store's order CSV, on the SAME machinery as a
 * seller's: the parser, the `order-csv-import` queue and worker, and the
 * processor, which places each row through `ResellerOrderService` (every
 * portal refusal applies). The upload row carries `reseller_store_id`, so
 * it is listed to this store only and never to the seller; its key sits
 * under the store's own prefix, so neither side can process the other's
 * file.
 */
@Injectable()
export class StoreOrderCsvImportService {
  constructor(
    private readonly env: EnvService,
    private readonly prisma: PrismaService,
    private readonly spaces: SpacesService,
    private readonly parser: OrderCsvParserService,
    private readonly audit: AuditLogService,
    private readonly queue: OrderCsvImportQueue,
    // ASSOC-1 — the one create path owns "may this person place orders";
    // this service asks it rather than reading `orders_paused_at` itself,
    // or the two would eventually disagree about what a pause means.
    private readonly orders: ResellerOrderService,
  ) {}

  /** The same sheet as the CSV, as `.xlsx`, with the phone column formatted as Text. */
  buildTemplateXlsx(): Promise<Buffer> {
    return buildTemplateXlsx(
      STORE_TEMPLATE_COLUMNS.map(([h]) => h),
      [1, 2].map((n) => STORE_TEMPLATE_COLUMNS.map((c) => c[n] ?? '')),
    );
  }

  buildTemplate(): string {
    const cell = (v: string): string => (v.includes(',') ? `"${v}"` : v);
    const headers = STORE_TEMPLATE_COLUMNS.map(([h]) => h).join(',');
    // Two rows sharing `STORE-1001`: one order, two lines (ORD-9).
    const first = STORE_TEMPLATE_COLUMNS.map(([, a]) => cell(a)).join(',');
    const second = STORE_TEMPLATE_COLUMNS.map(([, , b]) => cell(b)).join(',');
    return `${CSV_TEMPLATE_PREFIX}${headers}\n${first}\n${second}\n`;
  }

  async presign(user: StoreUserRef, input: PresignOrderCsvDto): Promise<CsvPresignResult> {
    const key = buildStoreOrderCsvKey(user.sellerId, user.storeId);
    const ttl = this.env.csvPresignTtlSeconds;
    const uploadUrl = await this.spaces.presignPutUrl(key, presignContentType(input), ttl);
    return { spacesKey: key, uploadUrl, expiresInSeconds: ttl };
  }

  async preview(user: StoreUserRef, input: PreviewOrderCsvDto): Promise<OrderCsvPreviewResult> {
    const buffer = await this.loadOwnedCsv(user, input.spacesKey);
    const parsed = await this.parser.parseUpload(buffer, this.env.csvMaxRows);
    const detected = this.parser.detectMapping(parsed.headers);
    // The courier is the client's choice, never their member store's.
    const { mapping, dropped } = withoutRequestedCourier(
      resolveMapping(parsed.headers, detected.mapping, input.mappingOverride),
    );
    // The importer's OWN grouping, over the whole file — the only way a
    // preview can promise that a clean check means a clean import.
    const dry = this.parser.groupRows(parsed.rows, mapping);
    return {
      rowCount: parsed.rowCount,
      orderCount: dry.groups.length,
      headers: parsed.headers,
      sampleRows: parsed.rows.slice(0, 5),
      mapping,
      missingRequired: ORDER_CSV_STORE_REQUIRED_FIELDS.filter((f) => mapping[f] === undefined),
      unmatchedHeaders: detected.unmatchedHeaders.map((h) =>
        h.suggestion === 'requestedCourier' ? { ...h, suggestion: null } : h,
      ),
      ignoredHeaders:
        dropped === null
          ? detected.ignoredHeaders
          : [...detected.ignoredHeaders, { header: dropped, reason: COURIER_CHOICE_OFF_REASON }],
      rowsWithProblems: dry.rowErrors.length,
      problems: dry.rowErrors.slice(0, 10).map((r) => ({
        rowNumber: r.rowNumber,
        field: r.errors[0]?.field ?? '',
        reason: r.errors[0]?.reason ?? 'This row could not be read',
      })),
      exceedsRowLimit: parsed.rowCount > this.env.csvMaxRows,
      rowLimit: this.env.csvMaxRows,
      // A RESELLER store's order takes no at-placement hold at all (R5 /
      // RS-5), so there is no promise here that an oversell could break.
      // What a store may not do is order more than it is SHOWN, and that
      // is already refused at create by name (`RESELLER_QTY_EXCEEDS_VISIBLE`,
      // ORD-10) — a second count here would be a different number for the
      // same question.
      stockCheck: null,
    };
  }

  async createAndEnqueue(
    user: StoreUserRef,
    input: ProcessOrderCsvDto,
  ): Promise<BulkOrderUploadView> {
    /*
      ASSOC-1 — a person whose order creation is switched off is refused
      HERE, before the upload row exists.

      The worker refuses every row anyway (`ResellerOrderService.create`
      is the one create boundary and the pause lives there), so this is
      not what makes the rule true — it is what makes it legible. Without
      it a paused associate uploads a file, waits, and is handed an error
      report in which all two hundred rows failed for the same reason,
      which reads as a broken import rather than as a switch somebody
      turned off.
    */
    await this.orders.assertMayPlaceOrders({ storeId: user.storeId, storeUserId: user.id });
    const buffer = await this.loadOwnedCsv(user, input.spacesKey);
    const head = await this.spaces.headObject(input.spacesKey);
    const parsed = await this.parser.parseUpload(buffer, this.env.csvMaxRows);
    const detected = this.parser.detectMapping(parsed.headers);
    const { mapping } = withoutRequestedCourier(
      resolveMapping(parsed.headers, detected.mapping, input.mappingOverride),
    );
    const missing = ORDER_CSV_STORE_REQUIRED_FIELDS.filter((f) => mapping[f] === undefined);
    if (missing.length > 0) {
      throw new BadRequestException({
        code: 'MISSING_REQUIRED_MAPPING',
        message: `Cannot process: unmapped required field(s): ${missing.join(', ')}`,
      });
    }
    if (parsed.rowCount > this.env.csvMaxRows) {
      throw new BadRequestException({
        code: 'TOO_MANY_ROWS',
        message: `CSV has ${parsed.rowCount} rows; the limit is ${this.env.csvMaxRows}`,
      });
    }
    const created = await this.prisma.client.bulkOrderUpload.create({
      data: {
        sellerId: user.sellerId,
        resellerStoreId: user.storeId,
        uploadedByStoreUserId: user.id,
        fileName: input.fileName,
        spacesKey: input.spacesKey,
        fileSizeBytes: head?.size ?? buffer.byteLength,
        rowCount: parsed.rowCount,
        status: BulkUploadStatus.PENDING,
      },
      select: UPLOAD_VIEW_SELECT,
    });
    const jobId = await this.queue.enqueueProcess({ uploadId: created.id, mapping });
    await this.prisma.client.bulkOrderUpload.update({
      where: { id: created.id },
      data: { jobId },
    });
    await this.audit.log({
      actorType: ActorType.STORE,
      actorId: user.id,
      sellerId: user.sellerId,
      action: 'order.csv_import.enqueued',
      entityType: 'bulk_order_upload',
      entityId: created.id,
      metadata: {
        fileName: input.fileName,
        rowCount: parsed.rowCount,
        jobId,
        resellerStoreId: user.storeId,
      },
    });
    return created;
  }

  async listUploads(
    storeId: string,
    page = 1,
    pageSize = 20,
    viewer?: StoreUploadViewer,
  ): Promise<{ items: BulkOrderUploadView[]; total: number; page: number; pageSize: number }> {
    const where: Prisma.BulkOrderUploadWhereInput = ownUploads(storeId, viewer);
    const [items, total] = await Promise.all([
      this.prisma.client.bulkOrderUpload.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: pageSize,
        skip: (page - 1) * pageSize,
        select: UPLOAD_VIEW_SELECT,
      }),
      this.prisma.client.bulkOrderUpload.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  async getUpload(
    storeId: string,
    id: string,
    viewer?: StoreUploadViewer,
  ): Promise<BulkOrderUploadView> {
    const row = await this.prisma.client.bulkOrderUpload.findFirst({
      where: { id, ...ownUploads(storeId, viewer) },
      select: UPLOAD_VIEW_SELECT,
    });
    if (row === null) {
      throw new NotFoundException({
        code: 'UPLOAD_NOT_FOUND',
        message: 'Order CSV import not found',
      });
    }
    return row;
  }

  async getErrorReport(
    storeId: string,
    id: string,
    viewer?: StoreUploadViewer,
    format: 'csv' | 'xlsx' = 'csv',
  ): Promise<{ buffer: Buffer; fileName: string; contentType: string }> {
    const upload = await this.prisma.client.bulkOrderUpload.findFirst({
      where: { id, ...ownUploads(storeId, viewer) },
      select: { fileName: true, errorReportKey: true },
    });
    if (upload === null) {
      throw new NotFoundException({
        code: 'UPLOAD_NOT_FOUND',
        message: 'Order CSV import not found',
      });
    }
    if (upload.errorReportKey === null) {
      throw new NotFoundException({
        code: 'NO_ERROR_REPORT',
        message: 'This import has no error report (no failed rows)',
      });
    }
    const base = upload.fileName.replace(/\.(csv|xlsx)$/i, '');
    if (format === 'xlsx') {
      const x = await this.spaces.getObject(xlsxReportKeyFor(upload.errorReportKey));
      if (x) return { buffer: x, fileName: `${base}-errors.xlsx`, contentType: XLSX_CONTENT_TYPE };
    }
    const buffer = await this.spaces.getObject(upload.errorReportKey);
    if (!buffer) {
      throw new NotFoundException({
        code: 'ERROR_REPORT_UNREADABLE',
        message: 'Error report could not be read from storage',
      });
    }
    return { buffer, fileName: `${base}-errors.csv`, contentType: 'text/csv; charset=utf-8' };
  }

  /** The key must be THIS store's (not merely this seller's) and the file must exist. */
  private async loadOwnedCsv(user: StoreUserRef, spacesKey: string): Promise<Buffer> {
    const parsed = parseStoreOrderCsvKey(spacesKey);
    if (parsed === null) {
      throw new BadRequestException({
        code: 'INVALID_CSV_KEY',
        message: 'spacesKey does not match the store order-imports layout',
      });
    }
    if (parsed.storeId !== user.storeId || parsed.sellerId !== user.sellerId) {
      throw new ForbiddenException({
        code: 'KEY_OWNERSHIP_MISMATCH',
        message: 'spacesKey does not belong to this store',
      });
    }
    const head = await this.spaces.headObject(spacesKey);
    /*
      Size before download — CSV_MAX_ROWS is judged after parsing, so
      without this the object is buffered and fully parsed before anything
      says it was too big, in the process that also serves HTTP and runs
      every BullMQ worker (SCALE-1). This helper is the choke point for the
      store's preview and process, so an oversized object never gets an
      upload row and the worker never meets one.
    */
    if (head !== null && head.size > this.env.csvMaxBytes) {
      throw new BadRequestException({
        code: 'CSV_TOO_LARGE',
        message: `Uploaded CSV is ${head.size} bytes; the limit is ${this.env.csvMaxBytes}`,
      });
    }
    const buffer = head === null ? null : await this.spaces.getObject(spacesKey);
    if (!buffer) {
      throw new BadRequestException({
        code: 'OBJECT_NOT_FOUND',
        message: 'No uploaded CSV found at spacesKey — upload before preview/process',
      });
    }
    return buffer;
  }
}

function resolveMapping(
  headers: string[],
  detected: Partial<Record<OrderCsvField, string>>,
  override: Record<string, string> | undefined,
): Partial<Record<OrderCsvField, string>> {
  const mapping = { ...detected };
  if (override) {
    for (const [field, header] of Object.entries(override)) {
      if (headers.includes(header)) mapping[field as OrderCsvField] = header;
    }
  }
  return mapping;
}

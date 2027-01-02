import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ActorType, BulkUploadStatus, SettingValueType, type Prisma } from '@skydrop/db';
import { SettingsResolverService } from '../../settings/services/settings-resolver.service';
import {
  EARLY_RESERVATION_KEY,
  EARLY_RESERVATION_LABEL,
  OrderCsvStockCheckService,
  type OrderCsvStockCheck,
} from './order-csv-stock-check.service';
import { EnvService } from '../../../config/env.service';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { SpacesService } from '../../../infrastructure/spaces/spaces.service';
import { AuditLogService } from '../../auth-common/services/audit-log.service';
import { OrderCsvParserService } from './order-csv-parser.service';
import {
  COURIER_CHOICE_OFF_REASON,
  ORDER_CSV_REQUIRED_FIELDS,
  withoutRequestedCourier,
  type OrderCsvField,
} from '../order-csv-fields';
import { RequestedCourierService } from '../../requested-courier/requested-courier.service';
import { buildOrderCsvKey, parseOrderCsvKey, xlsxReportKeyFor } from '../order-csv-key';
import { OrderCsvImportQueue } from '../queue/order-csv-import.queue';
import type {
  PresignOrderCsvDto,
  PreviewOrderCsvDto,
  ProcessOrderCsvDto,
} from '../dto/order-csv-import.dto';
import { buildTemplateXlsx, XLSX_CONTENT_TYPE } from '../order-xlsx';
import { CSV_TEMPLATE_PREFIX } from '../../../common/text/csv-separator-hint';

const CSV_PRESIGN_CONTENT_TYPE = 'text/csv';

/** The content type a presigned PUT is signed for: the file name decides, the bytes are re-checked on read. */
export function presignContentType(input: PresignOrderCsvDto): string {
  return /\.xlsx$/i.test(input.fileName) ? XLSX_CONTENT_TYPE : CSV_PRESIGN_CONTENT_TYPE;
}

/**
 * The order template, exactly as the owner supplied it (2026-10-27).
 *
 * The column names are THEIRS and are not to be tidied: `Customer Email(Optional)`
 * and `Advanced Amount(Optional)` keep their suffix, which the importer strips
 * on read (`normalizeHeader`). Several columns are ones we deliberately do not
 * use (`ORDER_CSV_IGNORED_HEADERS`); they stay so a seller sees the same sheet
 * their courier hands them.
 *
 * `SD-1003` carries two rows: one order, two lines (ORD-9). `SD-1002` is
 * Prepaid with an empty COD Amount; `SD-1003` states its COD on both rows.
 */
export const TEMPLATE_HEADERS: readonly string[] = [
  'Order ID',
  'Payment Mode',
  'Pickup Location',
  'Transport Mode',
  'Customer Name',
  'Customer Phone',
  'Customer Email(Optional)',
  'Address Line1',
  'Address Line2',
  'City',
  'State',
  'Pin Code',
  'Product SKU',
  'Quantity',
  'Unit Price',
  'Advanced Amount(Optional)',
  'COD Amount',
  'Packaging Type',
  'Length (cm)',
  'Breadth (cm)',
  'Height (cm)',
  'Volumetric Product Weight (gm)',
  'Billing Address same as Shipping Address',
  'Billing Address Line1',
  'Billing Address Line2',
  'Billing City',
  'Billing State',
  'Billing Pincode',
];

export const TEMPLATE_ROWS: ReadonlyArray<readonly string[]> = [
  [
    'SD-1001',
    'COD',
    'Skydrop',
    'Surface',
    'Asha Verma',
    '9876543210',
    'asha@example.com',
    '12 MG Road',
    'Near City Hospital',
    'Bengaluru',
    'Karnataka',
    '560001',
    'TSHIRT-001-RED-M',
    '1',
    '1500',
    '',
    '1500',
    'Flyer',
    '18',
    '13',
    '3',
    '170',
    'YES',
    '',
    '',
    '',
    '',
    '',
  ],
  [
    'SD-1002',
    'Prepaid',
    'Skydrop',
    'Surface',
    'Rahul Nair',
    '9812345678',
    'rahul@example.com',
    '44 Linking Road',
    'Opposite Bata Showroom',
    'Mumbai',
    'Maharashtra',
    '400050',
    'CAP-001-NAVY',
    '2',
    '850',
    '',
    '',
    'Flyer',
    '15',
    '10',
    '5',
    '110',
    'YES',
    '',
    '',
    '',
    '',
    '',
  ],
  [
    'SD-1003',
    'COD',
    'Skydrop',
    'Surface',
    'Priya Menon',
    '9700112233',
    'priya@example.com',
    '8 Residency Road',
    'Beside Jyothi Theatre',
    'Kochi',
    'Kerala',
    '682016',
    'TSHIRT-001-RED-M',
    '1',
    '1500',
    '',
    '2350',
    'Flyer',
    '18',
    '13',
    '3',
    '170',
    'YES',
    '',
    '',
    '',
    '',
    '',
  ],
  [
    'SD-1003',
    'COD',
    'Skydrop',
    'Surface',
    'Priya Menon',
    '9700112233',
    'priya@example.com',
    '8 Residency Road',
    'Beside Jyothi Theatre',
    'Kochi',
    'Kerala',
    '682016',
    'CAP-001-NAVY',
    '1',
    '850',
    '',
    '2350',
    'Flyer',
    '15',
    '10',
    '5',
    '110',
    'YES',
    '',
    '',
    '',
    '',
    '',
  ],
];

/**
 * The Courier column, for a client who may choose the courier. It sits
 * right after Payment Mode. One cell per template row; the two rows of
 * `SD-1003` agree, because they are one order.
 */
export const COURIER_TEMPLATE_HEADER = 'Courier(Optional)';
const COURIER_TEMPLATE_CELLS: readonly string[] = ['Delhivery', 'Shiprocket', 'Default', 'Default'];
const COURIER_COLUMN_AT = TEMPLATE_HEADERS.indexOf('Payment Mode') + 1;

export function orderTemplate(withCourier: boolean): {
  headers: readonly string[];
  rows: ReadonlyArray<readonly string[]>;
} {
  if (!withCourier) return { headers: TEMPLATE_HEADERS, rows: TEMPLATE_ROWS };
  const put = (cells: readonly string[], v: string): string[] => [
    ...cells.slice(0, COURIER_COLUMN_AT),
    v,
    ...cells.slice(COURIER_COLUMN_AT),
  ];
  return {
    headers: put(TEMPLATE_HEADERS, COURIER_TEMPLATE_HEADER),
    rows: TEMPLATE_ROWS.map((r, i) => put(r, COURIER_TEMPLATE_CELLS[i] ?? '')),
  };
}

/** `[header, sample row 1, sample row 2, …]` per column — derived, never restated. */
export function templateColumns(withCourier: boolean): Array<[string, ...string[]]> {
  const { headers, rows } = orderTemplate(withCourier);
  return headers.map((h, i) => [h, ...rows.map((r) => r[i] ?? '')]);
}

export const TEMPLATE_COLUMNS: Array<[string, ...string[]]> = templateColumns(false);

export interface CsvPresignResult {
  spacesKey: string;
  uploadUrl: string;
  expiresInSeconds: number;
}

export interface OrderCsvPreviewResult {
  rowCount: number;
  /**
   * How many ORDERS those rows make. Rows sharing a reference are lines
   * of one order (ORD-9), so "50 rows" and "43 orders" are both true and
   * only one of them is what gets placed.
   */
  orderCount: number;
  headers: string[];
  sampleRows: Array<Record<string, string>>;
  mapping: Partial<Record<OrderCsvField, string>>;
  missingRequired: OrderCsvField[];
  unmatchedHeaders: Array<{ header: string; suggestion: OrderCsvField | null }>;
  /** Columns we recognise and deliberately do not use, with the reason. */
  ignoredHeaders: Array<{ header: string; reason: string }>;
  /**
   * Rows this file would FAIL on, found by running the importer's own
   * grouping over the whole file rather than guessing from the headers.
   *
   * Column mapping was the only thing preview ever checked, and that is
   * not what a file from another system gets wrong: Delhivery's template
   * maps every required column and then leaves `Shipping Address Line2`
   * — our landmark, required — empty on most rows, so the upload
   * previewed perfectly and failed every row. A preview that cannot see
   * that is not honest about what pressing Import will do.
   */
  rowsWithProblems: number;
  problems: Array<{ rowNumber: number; field: string; reason: string }>;
  exceedsRowLimit: boolean;
  rowLimit: number;
  /**
   * Whether this file orders more units than the client holds, summed per
   * variant across the whole file — and whether that is a warning or a
   * refusal (see `OrderCsvStockCheckService`). `null` = nothing to say.
   *
   * The console surfaces these sentences VERBATIM and re-implements none
   * of the rule (FE-2): `blocksImport` is the server's own verdict, and
   * `/process` enforces it whatever the console does with it.
   */
  stockCheck: OrderCsvStockCheck | null;
}

/** At most this many problem rows come back — it is a warning, not the report. */
const PREVIEW_PROBLEM_LIMIT = 10;

export interface BulkOrderUploadView {
  id: string;
  fileName: string;
  status: BulkUploadStatus;
  rowCount: number;
  ordersCreated: number;
  rowsFailed: number;
  rowsSkipped: number;
  errorReportKey: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
}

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

/**
 * Order CSV import — presign / template / preview / enqueue / status /
 * error-report. Backed by `bulk_order_uploads`. Mirrors the Module-4
 * CsvImportService; no saved-mapping CRUD in Phase 1A (mappingOverride
 * only). The row processor + worker land in commits 19–20.
 */
@Injectable()
export class OrderCsvImportService {
  constructor(
    private readonly env: EnvService,
    private readonly prisma: PrismaService,
    private readonly spaces: SpacesService,
    private readonly parser: OrderCsvParserService,
    private readonly audit: AuditLogService,
    private readonly queue: OrderCsvImportQueue,
    private readonly stock: OrderCsvStockCheckService,
    private readonly settings: SettingsResolverService,
    private readonly requestedCouriers: RequestedCourierService,
  ) {}

  /** The same sheet as the CSV, as `.xlsx`, with the phone column formatted as Text. */
  buildTemplateXlsx(withCourier = false): Promise<Buffer> {
    const { headers, rows } = orderTemplate(withCourier);
    return buildTemplateXlsx(headers, rows);
  }

  /** May this client choose the courier, and so see the Courier column? */
  courierColumnFor(sellerId: string): Promise<boolean> {
    return this.requestedCouriers.isEnabled(sellerId);
  }

  buildTemplate(withCourier = false): string {
    const { headers, rows } = orderTemplate(withCourier);
    const cell = (v: string): string => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const line = (cells: readonly string[]): string => cells.map(cell).join(',');
    return `${CSV_TEMPLATE_PREFIX}${[headers, ...rows].map(line).join('\n')}\n`;
  }

  async presign(sellerId: string, input: PresignOrderCsvDto): Promise<CsvPresignResult> {
    const key = buildOrderCsvKey(sellerId);
    const ttl = this.env.csvPresignTtlSeconds;
    const uploadUrl = await this.spaces.presignPutUrl(key, presignContentType(input), ttl);
    return { spacesKey: key, uploadUrl, expiresInSeconds: ttl };
  }

  private resolveMapping(
    headers: string[],
    detected: Partial<Record<OrderCsvField, string>>,
    override: Record<string, string> | undefined,
  ): Partial<Record<OrderCsvField, string>> {
    const mapping = { ...detected };
    if (override) {
      for (const [field, header] of Object.entries(override)) {
        if (headers.includes(header)) {
          mapping[field as OrderCsvField] = header;
        }
      }
    }
    return mapping;
  }

  private forClient(
    mapping: Partial<Record<OrderCsvField, string>>,
    courierOn: boolean,
  ): { mapping: Partial<Record<OrderCsvField, string>>; dropped: string | null } {
    return courierOn ? { mapping, dropped: null } : withoutRequestedCourier(mapping);
  }

  async preview(sellerId: string, input: PreviewOrderCsvDto): Promise<OrderCsvPreviewResult> {
    const buffer = await this.loadOwnedCsv(sellerId, input.spacesKey);
    const parsed = await this.parser.parseUpload(buffer, this.env.csvMaxRows);
    const detected = this.parser.detectMapping(parsed.headers);
    const courierOn = await this.requestedCouriers.isEnabled(sellerId);
    const { mapping, dropped } = this.forClient(
      this.resolveMapping(parsed.headers, detected.mapping, input.mappingOverride),
      courierOn,
    );
    const missingRequired = ORDER_CSV_REQUIRED_FIELDS.filter((f) => mapping[f] === undefined);
    const dry = this.parser.groupRows(parsed.rows, mapping);
    const stockCheck = await this.stock.check(sellerId, dry.groups);
    return {
      rowCount: parsed.rowCount,
      orderCount: dry.groups.length,
      headers: parsed.headers,
      sampleRows: parsed.rows.slice(0, 5),
      mapping,
      missingRequired,
      // A client who cannot choose the courier is never offered the field.
      unmatchedHeaders: courierOn
        ? detected.unmatchedHeaders
        : detected.unmatchedHeaders.map((h) =>
            h.suggestion === 'requestedCourier' ? { ...h, suggestion: null } : h,
          ),
      ignoredHeaders:
        dropped === null
          ? detected.ignoredHeaders
          : [...detected.ignoredHeaders, { header: dropped, reason: COURIER_CHOICE_OFF_REASON }],
      rowsWithProblems: dry.rowErrors.length,
      problems: dry.rowErrors.slice(0, PREVIEW_PROBLEM_LIMIT).map((r) => ({
        rowNumber: r.rowNumber,
        field: r.errors[0]?.field ?? '',
        reason: r.errors[0]?.reason ?? 'This row could not be read',
      })),
      exceedsRowLimit: parsed.rowCount > this.env.csvMaxRows,
      rowLimit: this.env.csvMaxRows,
      stockCheck,
    };
  }

  /**
   * Create the BulkOrderUpload row and enqueue the process job. Rejects
   * up front if a required field is unmapped or the row count exceeds
   * the limit — no point queuing a doomed job.
   */
  async createAndEnqueue(
    sellerId: string,
    input: ProcessOrderCsvDto,
    actor: { type: ActorType; sellerId?: string; staffId?: string },
  ): Promise<BulkOrderUploadView> {
    const buffer = await this.loadOwnedCsv(sellerId, input.spacesKey);
    const head = await this.spaces.headObject(input.spacesKey);
    const parsed = await this.parser.parseUpload(buffer, this.env.csvMaxRows);
    const detected = this.parser.detectMapping(parsed.headers);
    const { mapping } = this.forClient(
      this.resolveMapping(parsed.headers, detected.mapping, input.mappingOverride),
      await this.requestedCouriers.isEnabled(sellerId),
    );

    const missingRequired = ORDER_CSV_REQUIRED_FIELDS.filter((f) => mapping[f] === undefined);
    if (missingRequired.length > 0) {
      throw new BadRequestException({
        code: 'MISSING_REQUIRED_MAPPING',
        message: `Cannot process: unmapped required field(s): ${missingRequired.join(', ')}`,
      });
    }
    if (parsed.rowCount > this.env.csvMaxRows) {
      throw new BadRequestException({
        code: 'TOO_MANY_ROWS',
        message: `CSV has ${parsed.rowCount} rows; the limit is ${this.env.csvMaxRows}`,
      });
    }

    /*
      ── AN OVERSELL IS A REFUSAL ONLY WHEN WE PROMISED TO HOLD ──────────
      Owner, 2026-11-09. `inventory.early_reservation_enabled` decides WHEN
      stock is claimed, and that decides what an overselling file MEANS.

      With it OFF (the default) stock is claimed at CONFIRMED (ORD-10), and
      placing orders ahead of stock is ordinary trade here — an Indian COD
      order is phoned before it is confirmed, so the file may legitimately
      run ahead of the warehouse. `stockCheck` carries the warning to the
      preview and the import runs.

      With it ON the client has asked us to hold stock the moment an order
      lands, and a file that oversells is asking for something we cannot
      do. So nothing is enqueued and nothing is staged — the refusal lands
      before the job exists.

      It is NOT a dead end: the client may take the second way forward
      from the import page (`switchToConfirmationHold`), which writes their
      own override of the setting to false and then imports. The switch is
      account-wide and lasting, which is why the refusal says so in its own
      sentence and why only a request that carries the acknowledgement
      performs it.
    */
    const stockCheck = await this.stock.check(
      sellerId,
      this.parser.groupRows(parsed.rows, mapping).groups,
    );
    if (stockCheck?.blocksImport === true) {
      if (input.switchToConfirmationHold !== true) {
        throw new ConflictException({
          code: 'IMPORT_OVERSELLS_HELD_STOCK',
          message: stockCheck.message,
        });
      }
      /*
        ORDER MATTERS, and this order is the safe one. The setting write
        commits FIRST, in its own transaction, so a failure between the two
        leaves the setting changed and the import not run — repeatable (the
        client presses the button again), and never the reverse, which
        would place orders we then could not hold stock for.

        SET-1: `SettingsResolverService` is the sole writer of
        `seller_setting_overrides`, it audits with the real actor
        (`sellerActor` ⇒ ActorType.SELLER + the audit row's own sellerId),
        and the SYSTEM-WIDE default row is untouched — this is one
        client's override, not a change to what we ship.
      */
      await this.settings.setOverride(
        sellerId,
        EARLY_RESERVATION_KEY,
        {
          valueType: SettingValueType.BOOLEAN,
          value: false,
          note: `Switched off by the client while importing "${input.fileName}": the file ordered more units than were available to hold at placement.`,
        },
        // The REAL actor: a staff member importing on a client's behalf is
        // recorded as themselves, never as the client and never as SYSTEM.
        actor.staffId === undefined ? { sellerActor: true } : { staffId: actor.staffId },
      );
      await this.audit.log({
        actorType: actor.type,
        sellerId,
        ...(actor.staffId === undefined ? {} : { staffUserId: actor.staffId }),
        action: 'order.csv_import.early_reservation_switched_off',
        entityType: 'seller_setting_override',
        entityId: sellerId,
        metadata: {
          key: EARLY_RESERVATION_KEY,
          setting: EARLY_RESERVATION_LABEL,
          fileName: input.fileName,
          oversold: stockCheck.oversold.map((s) => ({
            skuCode: s.skuCode,
            requested: s.requested,
            available: s.available,
          })),
        },
        severity: 'MEDIUM',
      });
    }

    const created = await this.prisma.client.bulkOrderUpload.create({
      data: {
        sellerId,
        fileName: input.fileName,
        spacesKey: input.spacesKey,
        fileSizeBytes: head?.size ?? buffer.byteLength,
        rowCount: parsed.rowCount,
        status: BulkUploadStatus.PENDING,
        uploadedBySellerId: actor.sellerId ?? null,
        uploadedByStaffId: actor.staffId ?? null,
      },
      select: UPLOAD_VIEW_SELECT,
    });

    const jobId = await this.queue.enqueueProcess({
      uploadId: created.id,
      mapping,
    });
    await this.prisma.client.bulkOrderUpload.update({
      where: { id: created.id },
      data: { jobId },
    });

    await this.audit.log({
      actorType: actor.type,
      sellerId,
      action: 'order.csv_import.enqueued',
      entityType: 'bulk_order_upload',
      entityId: created.id,
      metadata: { fileName: input.fileName, rowCount: parsed.rowCount, jobId },
    });

    return this.toView(created);
  }

  async listUploads(
    sellerId: string,
    page = 1,
    pageSize = 20,
  ): Promise<{ items: BulkOrderUploadView[]; total: number; page: number; pageSize: number }> {
    // RS-5: the seller's OWN uploads — never a reseller store's, whose rows
    // are the store's customers.
    const where: Prisma.BulkOrderUploadWhereInput = {
      sellerId,
      resellerStoreId: null,
      deletedAt: null,
    };
    const [rows, total] = await Promise.all([
      this.prisma.client.bulkOrderUpload.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: pageSize,
        skip: (page - 1) * pageSize,
        select: UPLOAD_VIEW_SELECT,
      }),
      this.prisma.client.bulkOrderUpload.count({ where }),
    ]);
    return { items: rows.map((r) => this.toView(r)), total, page, pageSize };
  }

  async getUpload(sellerId: string, id: string): Promise<BulkOrderUploadView> {
    const row = await this.prisma.client.bulkOrderUpload.findFirst({
      where: { id, sellerId, resellerStoreId: null, deletedAt: null },
      select: UPLOAD_VIEW_SELECT,
    });
    if (!row) {
      throw new NotFoundException({
        code: 'UPLOAD_NOT_FOUND',
        message: 'Order CSV import not found',
      });
    }
    return this.toView(row);
  }

  async getErrorReport(
    sellerId: string,
    id: string,
    format: 'csv' | 'xlsx' = 'csv',
  ): Promise<{ buffer: Buffer; fileName: string; contentType: string }> {
    const upload = await this.prisma.client.bulkOrderUpload.findFirst({
      where: { id, sellerId, resellerStoreId: null, deletedAt: null },
      select: { id: true, fileName: true, errorReportKey: true },
    });
    if (!upload) {
      throw new NotFoundException({
        code: 'UPLOAD_NOT_FOUND',
        message: 'Order CSV import not found',
      });
    }
    if (!upload.errorReportKey) {
      throw new NotFoundException({
        code: 'NO_ERROR_REPORT',
        message: 'This import has no error report (no failed rows)',
      });
    }
    const base = upload.fileName.replace(/\.(csv|xlsx)$/i, '');
    // The `.xlsx` report sits beside the CSV one; an import that predates it
    // simply has none, and the CSV is returned instead rather than a 404.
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

  async loadOwnedCsv(sellerId: string, spacesKey: string): Promise<Buffer> {
    const parsed = parseOrderCsvKey(spacesKey);
    if (!parsed) {
      throw new BadRequestException({
        code: 'INVALID_CSV_KEY',
        message: 'spacesKey does not match the expected order-imports layout',
      });
    }
    if (parsed.sellerId !== sellerId) {
      throw new ForbiddenException({
        code: 'KEY_OWNERSHIP_MISMATCH',
        message: 'spacesKey does not belong to the authenticated client',
      });
    }
    const head = await this.spaces.headObject(spacesKey);
    if (!head) {
      throw new BadRequestException({
        code: 'OBJECT_NOT_FOUND',
        message: 'No uploaded CSV found at spacesKey — upload before preview/process',
      });
    }
    /*
      Size before download — CSV_MAX_ROWS is judged after parsing, so
      without this the object is buffered and fully parsed before anything
      says it was too big, in the process that also serves HTTP and runs
      every BullMQ worker (SCALE-1). This helper is the choke point for
      preview and `createAndEnqueue`, so an oversized object never gets an
      upload row and the worker never meets one.
    */
    if (head.size > this.env.csvMaxBytes) {
      throw new BadRequestException({
        code: 'CSV_TOO_LARGE',
        message: `Uploaded CSV is ${head.size} bytes; the limit is ${this.env.csvMaxBytes}`,
      });
    }
    const buffer = await this.spaces.getObject(spacesKey);
    if (!buffer) {
      throw new BadRequestException({
        code: 'OBJECT_UNREADABLE',
        message: 'Uploaded CSV could not be read from storage',
      });
    }
    return buffer;
  }

  private toView(r: BulkOrderUploadView): BulkOrderUploadView {
    return {
      id: r.id,
      fileName: r.fileName,
      status: r.status,
      rowCount: r.rowCount,
      ordersCreated: r.ordersCreated,
      rowsFailed: r.rowsFailed,
      rowsSkipped: r.rowsSkipped,
      errorReportKey: r.errorReportKey,
      startedAt: r.startedAt,
      completedAt: r.completedAt,
      createdAt: r.createdAt,
    };
  }
}

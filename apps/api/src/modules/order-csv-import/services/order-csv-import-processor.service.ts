import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  ActorType,
  BulkUploadStatus,
  OrderSource,
  OrderStatus,
  PaymentMode,
  Prisma,
} from '@skydrop/db';
import Papa from 'papaparse';
import { buildErrorReportXlsx, XLSX_CONTENT_TYPE } from '../order-xlsx';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { SpacesService } from '../../../infrastructure/spaces/spaces.service';
import { EnvService } from '../../../config/env.service';
import { UatFieldsService } from '../../uat-settings/services/uat-fields.service';
import { AuditLogService } from '../../auth-common/services/audit-log.service';
import {
  CatalogReadService,
  suggestSkusSafe,
  withSkuHint,
} from '../../catalog-read/services/catalog-read.service';
import { OrderService, type BulkOrderPatchInput } from '../../order/services/order.service';
import { ResellerOrderService } from '../../order/services/reseller-order.service';
import { StagedOrderRowService } from './staged-order-row.service';
import type { CreateOrderDto } from '../../order/dto/create-order.dto';
import type { CreateStoreOrderDto } from '../../order/dto/create-store-order.dto';
import type { UpdateOrderDto } from '../../order/dto/update-order.dto';
import { OrderCsvParserService, type CoercedOrderGroup } from './order-csv-parser.service';
import type { OrderCsvField } from '../order-csv-fields';
import { orderErrorReportKeyFor, xlsxReportKeyFor } from '../order-csv-key';
import { expandGroups, knownSkus } from './sku-cell';
import { RequestedCourierService } from '../../requested-courier/requested-courier.service';
import { withoutRequestedCourier } from '../order-csv-fields';

interface ErrorRow {
  rowNumber: number;
  errorField: string;
  errorReason: string;
  original: Record<string, string>;
}

function csvSafe(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

/**
 * What the SELLER is told a row failed for.
 *
 * A row can fail for two completely different reasons and only one of
 * them is theirs. "No variant with SKU RSH-X" is a refusal our own API
 * made about their data, and repeating it verbatim is the whole value
 * of this screen. A Prisma transaction timeout, a lost connection or a
 * bug in us is not about their data at all, and it used to be written
 * into `staged_order_rows.problems[].reason` — and into the error-report
 * CSV they can download — exactly as it arrived.
 *
 * Two things were wrong with that, and it took filming B3 to see either
 * (2026-09-30). The message Prisma raises carries the ABSOLUTE PATH of
 * the file on our server, an excerpt of our source and the name of the
 * advisory lock it was inside, all of which was then shown to a seller
 * and stored in their downloadable report. And the row was presented as
 * "1 value to fix" with `field: ''`, so the page marked no field at all:
 * the seller was asked to correct something that no value they could
 * type would ever fix.
 *
 * An HttpException below 500 is a refusal we MEANT to make about their
 * row — Nest lifts the DTO's own `message` onto `err.message`, which is
 * the sentence the seller should read. Anything else is OURS: the row is
 * still staged (so nothing is lost, and "Import as order" re-runs it,
 * which is the right recovery for a timeout), the seller is told plainly
 * that it is not their data, and the real error goes to the log.
 */
export function rowFailureForSeller(err: unknown): { sellerSafe: boolean; reason: string } {
  if (err instanceof HttpException && err.getStatus() < 500) {
    return { sellerSafe: true, reason: err.message };
  }
  return {
    sellerSafe: false,
    reason:
      'Skydrop could not import this row. Nothing is wrong with what you sent — ' +
      'try importing it again, and tell us if it keeps failing.',
  };
}

/**
 * ORD-9 CSV row processor. Per-row, terminal-state idempotent, state
 * aware:
 *  - new externalRef ⇒ create the order in PENDING_CONFIRMATION (CSV is
 *    submission, not drafting). NO availability check (ORD-10 — Module 7
 *    catches shortfall at confirmation).
 *  - externalRef matches a DRAFT/PENDING_CONFIRMATION order ⇒ PATCH.
 *  - externalRef matches a CONFIRMED+ order ⇒ ERROR row (never a silent
 *    update).
 * Each row is its own unit; a failing row is written to the error
 * report and never half-writes (OrderService.create / applyBulkPatch
 * are individually tx-wrapped).
 */
/** The id of whatever a create call returned, or null when it did not say. */
function idOf(created: unknown): string | null {
  const id = (created as { id?: unknown } | null | undefined)?.id;
  return typeof id === 'string' ? id : null;
}

@Injectable()
export class OrderCsvImportProcessorService {
  private readonly logger = new Logger(OrderCsvImportProcessorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly spaces: SpacesService,
    private readonly env: EnvService,
    private readonly uat: UatFieldsService,
    private readonly audit: AuditLogService,
    private readonly parser: OrderCsvParserService,
    private readonly catalog: CatalogReadService,
    private readonly orders: OrderService,
    private readonly staged: StagedOrderRowService,
    // RS-5: a reseller store's upload places each row as THAT store's
    // order, through every refusal a portal order meets.
    private readonly resellerOrders: ResellerOrderService,
    private readonly requestedCouriers: RequestedCourierService,
  ) {}

  async process(
    uploadId: string,
    queuedMapping: Partial<Record<OrderCsvField, string>>,
  ): Promise<void> {
    const upload = await this.prisma.client.bulkOrderUpload.findUnique({
      where: { id: uploadId },
      select: {
        id: true,
        sellerId: true,
        spacesKey: true,
        status: true,
        resellerStoreId: true,
        uploadedByStoreUserId: true,
      },
    });
    if (!upload) {
      this.logger.warn({ uploadId }, 'Order CSV upload row not found; skipping');
      return;
    }
    if (
      upload.status === BulkUploadStatus.COMPLETED ||
      upload.status === BulkUploadStatus.COMPLETED_WITH_ERRORS
    ) {
      return; // terminal — idempotent against a re-delivered job
    }

    await this.prisma.client.bulkOrderUpload.update({
      where: { id: uploadId },
      data: { status: BulkUploadStatus.PROCESSING, startedAt: new Date() },
    });

    const sellerId = upload.sellerId;
    const buffer = await this.spaces.getObject(upload.spacesKey);
    if (!buffer) {
      await this.fail(uploadId, 'Uploaded CSV could not be read from storage');
      return;
    }
    const parsed = await this.parser.parseUpload(buffer, this.env.csvMaxRows);
    if (parsed.rowCount > this.env.csvMaxRows) {
      await this.fail(
        uploadId,
        `CSV has ${parsed.rowCount} rows; the limit is ${this.env.csvMaxRows}`,
      );
      return;
    }

    const actor = { type: ActorType.SELLER, id: sellerId };
    const ctx = { ipAddress: null, userAgent: null, requestId: `bulk:${uploadId}` };
    const counters = { ordersCreated: 0, rowsFailed: 0, rowsSkipped: 0 };
    const errorRows: ErrorRow[] = [];
    // RS-5 — a reseller store's upload. Its rows are that store's orders
    // and its customers' details; none is ever parked in the SELLER's
    // staged-row queue (the seller must not read them), so a failed row
    // lives in the error report only.
    const storeId = upload.resellerStoreId ?? null;
    const storeUserId = upload.uploadedByStoreUserId ?? null;
    // Asked again here, not trusted from the queue: the option may have been
    // turned off since. A member store never chooses the courier.
    const mapping =
      queuedMapping.requestedCourier !== undefined &&
      (storeId !== null || !(await this.requestedCouriers.isEnabled(sellerId)))
        ? withoutRequestedCourier(queuedMapping).mapping
        : queuedMapping;

    /*
      ORD-9, widened 2026-09-29: rows sharing a reference are LINES OF ONE
      ORDER, not several orders and not one order overwritten by the last
      row that mentioned it. Delhivery's bulk template expresses a
      two-item order by repeating `*Sale Order Number`, and that is the
      file sellers already have.
    */
    const grouped = this.parser.groupRows(parsed.rows, mapping);
    const rowErrors = grouped.rowErrors;
    // "Blue Tea, Coffee" in one SKU cell is two lines of one order
    // (owner, 2026-12-12; sku-cell.ts says exactly when).
    const groups = await expandGroups(grouped.groups, (skus) =>
      knownSkus(this.catalog, sellerId, skus),
    );
    // Orders this upload already created or patched. Several groups may
    // share a reference (owner 2026-11-19); one must never be matched to,
    // and so patch, an order a sibling group just placed.
    const handledIds: string[] = [];

    for (const bad of rowErrors) {
      for (const e of bad.errors) {
        errorRows.push({
          rowNumber: bad.rowNumber,
          errorField: e.field ?? '',
          errorReason: e.reason,
          original: bad.raw,
        });
      }
      // ...and park it somewhere the seller can actually fix it. The
      // error CSV stays for bulk triage; this is the queue.
      if (storeId === null) {
        await this.staged.stage({
          uploadId,
          sellerId,
          rowNumber: bad.rowNumber,
          data: this.mappedValues(bad.raw, mapping),
          problems: bad.errors.map((e) => ({ field: e.field ?? '', reason: e.reason })),
        });
      }
      counters.rowsFailed += 1;
    }

    for (const row of groups) {
      // Every row of the order points at the same failure, so the report
      // and the counters stay per ROW while the work is per ORDER.
      const rowNumber = row.rowNumbers[0] ?? 0;
      const raw = parsed.rows[rowNumber - 2] ?? {};
      const rowsInOrder = row.rowNumbers.length;

      if (storeId !== null) {
        /*
          ORD-9 for a STORE, in full since 2026-09-19 (owner): a new
          reference PLACES the order, a reference already placed and
          still editable is PATCHED, and anything past that is an error
          row. It used to stop at the second step — a repeat reference
          was always an error — because a patch re-snapshotted the line
          from the live catalogue with no reseller terms on it, which
          would have re-priced the store's deal. It now goes through the
          same `OrderService.edit` the store's own portal uses, so the
          line is re-termed under the order's OWN snapshot, the money is
          re-planned and the seller is told; see `patchStoreOrder`.
        */
        try {
          if (storeUserId === null) {
            throw new Error('This upload has no store user to place its orders as');
          }
          const existing = await this.orders.getBySellerOrderRef(
            sellerId,
            row.externalRef,
            storeId,
            this.matchOf(row, handledIds),
          );
          if (
            existing !== null &&
            (existing.status === OrderStatus.DRAFT ||
              existing.status === OrderStatus.PENDING_CONFIRMATION)
          ) {
            await this.patchStoreOrder(sellerId, storeId, storeUserId, existing.id, row, ctx);
            handledIds.push(existing.id);
            counters.rowsSkipped += rowsInOrder; // matched an existing order (patched/unchanged)
          } else {
            // No editable order carries this reference (none, or only
            // CONFIRMED-or-later ones): owner rule 2026-11-19 — place a NEW
            // order rather than an error row — unless it repeats a parcel
            // already made up (assertNotRepeatUpload).
            await this.assertNotRepeatUpload(sellerId, row, storeId);
            const madeId = await this.createStoreOrder(
              sellerId,
              storeId,
              storeUserId,
              uploadId,
              row,
              ctx,
            );
            if (madeId !== null) handledIds.push(madeId);
            counters.ordersCreated += 1;
          }
        } catch (err) {
          const failure = rowFailureForSeller(err);
          if (!failure.sellerSafe) this.logRowFailure(uploadId, rowNumber, err);
          errorRows.push({
            rowNumber,
            errorField: '',
            errorReason: failure.reason,
            original: raw,
          });
          counters.rowsFailed += rowsInOrder;
        }
        continue;
      }

      try {
        const existing = await this.orders.getBySellerOrderRef(
          sellerId,
          row.externalRef,
          undefined,
          this.matchOf(row, handledIds),
        );
        if (
          existing &&
          (existing.status === OrderStatus.DRAFT ||
            existing.status === OrderStatus.PENDING_CONFIRMATION)
        ) {
          await this.orders.applyBulkPatch(sellerId, existing.id, await this.toPatch(row), actor);
          handledIds.push(existing.id);
          counters.rowsSkipped += rowsInOrder; // matched an existing order (patched/unchanged)
        } else {
          // No editable order carries this reference: a NEW order, never
          // an error row (owner rule 2026-11-19, ORD-9 amended) — unless
          // it repeats a parcel already made up (assertNotRepeatUpload).
          await this.assertNotRepeatUpload(sellerId, row, null);
          const madeId = await this.createOrder(sellerId, uploadId, row, actor, ctx);
          if (madeId !== null) handledIds.push(madeId);
          counters.ordersCreated += 1;
        }
      } catch (err) {
        // A suspected duplicate is not a malformed row — it is a
        // question only the seller can answer, so it goes to the queue
        // carrying the orders it might duplicate rather than into an
        // error report that offers no way to answer it.
        const dup = this.asDuplicate(err);
        const failure = rowFailureForSeller(err);
        if (!dup && !failure.sellerSafe) this.logRowFailure(uploadId, rowNumber, err);
        errorRows.push({
          rowNumber,
          errorField: dup ? 'customerPhone' : '',
          errorReason: failure.reason,
          original: raw,
        });
        await this.staged.stage({
          uploadId,
          sellerId,
          rowNumber,
          data: this.mappedValues(raw, mapping),
          problems: dup ? [] : [{ field: '', reason: failure.reason }],
          ...(dup ? { duplicateOf: dup } : {}),
        });
        counters.rowsFailed += rowsInOrder;
      }
    }

    let errorReportKey: string | null = null;
    if (errorRows.length > 0) {
      errorReportKey = await this.writeErrorReport(
        upload.spacesKey,
        parsed.headers,
        errorRows,
        mapping,
      );
    }

    const status =
      counters.rowsFailed === 0
        ? BulkUploadStatus.COMPLETED
        : counters.rowsFailed === parsed.rowCount
          ? BulkUploadStatus.FAILED
          : BulkUploadStatus.COMPLETED_WITH_ERRORS;

    await this.prisma.client.bulkOrderUpload.update({
      where: { id: uploadId },
      data: {
        status,
        rowCount: parsed.rowCount,
        ...counters,
        errorReportKey,
        completedAt: new Date(),
      },
    });

    await this.audit.log({
      actorType: storeId === null ? ActorType.SELLER : ActorType.STORE,
      ...(storeId === null ? {} : { actorId: storeUserId }),
      sellerId,
      action: 'order.csv_import.processed',
      entityType: 'bulk_order_upload',
      entityId: uploadId,
      metadata: {
        status,
        ...counters,
        rowCount: parsed.rowCount,
        ...(storeId === null ? {} : { resellerStoreId: storeId }),
      },
    });
  }

  // ── internal ──────────────────────────────────────────────────────

  /** RS-5 — one CSV row as a reseller store's order (every portal refusal applies). */
  private async createStoreOrder(
    sellerId: string,
    storeId: string,
    storeUserId: string,
    uploadId: string,
    row: CoercedOrderGroup,
    ctx: { ipAddress: null; userAgent: null; requestId: string },
  ): Promise<string | null> {
    const items = await Promise.all(
      row.lines.map(async (l) => {
        const resolved = await this.catalog.getVariantBySku(sellerId, l.productSku);
        if (!resolved || resolved.sellerId !== sellerId) {
          // A 400 ABOUT THEIR ROW, not a bare Error: `rowFailureForSeller`
          // shows a 4xx of ours verbatim and hides everything else, and an
          // unrecognised SKU is the commonest thing a seller has to fix.
          throw new BadRequestException(
            withSkuHint(
              `Variant SKU "${l.productSku}" is not in this store's catalogue`,
              await suggestSkusSafe(this.catalog, sellerId, l.productSku),
            ),
          );
        }
        return {
          variantId: resolved.variantId,
          quantity: l.quantity,
          // A line with no selling price falls back to the seller's
          // SUGGESTED RETAIL for this store, inside `ResellerOrderService`
          // — the one place that decides it for every door (2026-09-19).
          // Passing 0 here would price the goods at nothing and pass
          // every range check that has no minimum.
          ...(l.retailUnitPrice === undefined ? {} : { retailUnitPriceInr: l.retailUnitPrice }),
        };
      }),
    );
    const dto: CreateStoreOrderDto = {
      sellerOrderRef: row.externalRef,
      recipientName: row.customerName,
      recipientPhoneE164: row.customerPhone,
      recipientAddressLine1: row.addressLine1,
      recipientAddressLine2: row.addressLine2,
      recipientPostalCode: row.pinCode,
      // A store order is cash on delivery (prepaid waits for the store
      // wallet, RS-5); with no COD Amount the row collects its retail total.
      // A stated `*Payment Mode` of Prepaid is therefore NOT honoured here
      // and the file's COD figure still applies — the refusal lives in
      // `ResellerOrderService`, not in a second copy of the rule here.
      paymentMode: PaymentMode.COD,
      items,
    } as CreateStoreOrderDto;
    // Delivery Notes — what the call centre reads out. The form has
    // always had this and the CSV never did (owner, 2026-10-26).
    if (row.notes !== undefined) dto.notes = row.notes;
    if (row.landmark !== undefined) dto.recipientLandmark = row.landmark;
    if (row.city !== undefined) dto.recipientCity = row.city;
    if (row.state !== undefined) dto.recipientStateProvince = row.state;
    if (row.codAmount !== undefined && row.codAmount > 0) dto.codAmountInr = row.codAmount;

    const created = await this.resellerOrders.create(
      { kind: 'STORE_USER', storeId, storeUserId },
      dto,
      ctx,
      {
        source: OrderSource.BULK_UPLOAD,
        bulkUploadId: uploadId,
        ...(row.csvExtras === undefined
          ? {}
          : { csvExtras: row.csvExtras as unknown as Prisma.InputJsonValue }),
      },
    );
    return idOf(created);
  }

  /**
   * ORD-9's PATCH half for a RESELLER STORE's re-upload (owner,
   * 2026-09-19).
   *
   * ── WHY IT GOES THROUGH `OrderService.edit` ──────────────────────────
   * `applyBulkPatch` — the seller's CSV patch — still refuses a reseller
   * order, and should: it re-snapshots the line from the LIVE catalogue
   * with no reseller terms, so the patched line would carry
   * `store_kind = RESELLER` with null term columns (which the table's own
   * CHECK refuses) and the money would have nothing to re-plan from.
   *
   * `edit` with a store scope is the SAME call the store's own portal
   * makes, so a CSV re-upload inherits every part of it rather than a
   * second implementation that would drift: the lifecycle-stage gate, the
   * address revalidation, `ResellerOrderRetermService` (a kept line keeps
   * its snapshotted transfer price and range — ORD-6; a line whose SKU
   * moved is priced from the store's catalogue and refused by name when
   * it has no price there), the money recalculated under the order's OWN
   * terms version through `ResellerOrderMoneyService`, and the notice to
   * the seller.
   *
   * ── WHAT THE SELLING-PRICE COLUMN MEANS HERE ────────────────────────
   * Exactly what it means at create: stated ⇒ used; absent ⇒ the line
   * keeps the retail it was PLACED at, or — only when the SKU moved and
   * there is nothing to keep — the seller's suggested retail for this
   * store; with neither, refused by name. That is the reterm service's
   * rule, not a second one written here.
   *
   * A row that changes nothing comes back as `NOTHING_TO_UPDATE`, which
   * is not an error on a re-upload: the same file uploaded twice is the
   * ordinary shape, and a counted failure there would make a clean import
   * read as a broken one.
   */
  private async patchStoreOrder(
    sellerId: string,
    storeId: string,
    storeUserId: string,
    orderId: string,
    row: CoercedOrderGroup,
    ctx: { ipAddress: null; userAgent: null; requestId: string },
  ): Promise<void> {
    const items = await Promise.all(
      row.lines.map(async (l) => {
        const resolved = await this.catalog.getVariantBySku(sellerId, l.productSku);
        if (!resolved || resolved.sellerId !== sellerId) {
          // A 400 ABOUT THEIR ROW, not a bare Error: `rowFailureForSeller`
          // shows a 4xx of ours verbatim and hides everything else, and an
          // unrecognised SKU is the commonest thing a seller has to fix.
          throw new BadRequestException(
            withSkuHint(
              `Variant SKU "${l.productSku}" is not in this store's catalogue`,
              await suggestSkusSafe(this.catalog, sellerId, l.productSku),
            ),
          );
        }
        return {
          variantId: resolved.variantId,
          quantity: l.quantity,
          // The RETAIL on a reseller order. Omitted, the reterm service
          // keeps what the line was placed at (or the catalogue's
          // suggestion for a line that is new to the order).
          ...(l.retailUnitPrice === undefined ? {} : { unitPriceInr: l.retailUnitPrice }),
        };
      }),
    );
    const dto: UpdateOrderDto = {
      recipientName: row.customerName,
      recipientPhoneE164: row.customerPhone,
      recipientAddressLine1: row.addressLine1,
      recipientAddressLine2: row.addressLine2,
      recipientPostalCode: row.pinCode,
      items,
    };
    // Delivery Notes — what the call centre reads out. The form has
    // always had this and the CSV never did (owner, 2026-10-26).
    if (row.notes !== undefined) dto.sellerNotes = row.notes;
    if (row.landmark !== undefined) dto.recipientLandmark = row.landmark;
    // A row that omits city/state leaves the stored value alone, exactly
    // as the seller's own CSV patch does — `?? null` would blank a
    // locality the first upload got right.
    if (row.city !== undefined) dto.recipientCity = row.city;
    if (row.state !== undefined) dto.recipientStateProvince = row.state;
    if (row.codAmount !== undefined) dto.codAmountInr = row.codAmount;

    try {
      await this.orders.edit(
        sellerId,
        orderId,
        dto,
        { type: ActorType.STORE, id: storeUserId },
        ctx,
        { storeId },
      );
    } catch (err) {
      if (this.isNothingToUpdate(err)) return;
      throw err;
    }
  }

  /** The 400 `edit` answers with when a row changes nothing. */
  private isNothingToUpdate(err: unknown): boolean {
    if (typeof err !== 'object' || err === null) return false;
    const res = (err as { response?: unknown }).response;
    if (typeof res !== 'object' || res === null) return false;
    return (res as { code?: unknown }).code === 'NOTHING_TO_UPDATE';
  }

  private async createOrder(
    sellerId: string,
    uploadId: string,
    row: CoercedOrderGroup,
    actor: { type: ActorType; id: string },
    ctx: { ipAddress: null; userAgent: null; requestId: string },
  ): Promise<string | null> {
    const items = await Promise.all(
      row.lines.map(async (l) => {
        const resolved = await this.catalog.getVariantBySku(sellerId, l.productSku);
        if (!resolved || resolved.sellerId !== sellerId) {
          // See above: the seller's own data, so the seller reads it.
          throw new BadRequestException(
            withSkuHint(
              `Variant SKU "${l.productSku}" not found for this client`,
              await suggestSkusSafe(this.catalog, sellerId, l.productSku),
            ),
          );
        }
        return {
          variantId: resolved.variantId,
          quantity: l.quantity,
          // Delhivery's `*Unit Item Price`. Recorded as-is on the line;
          // it feeds no money path, and dropping a figure the seller
          // stated was the worse of the two options.
          ...(l.retailUnitPrice === undefined ? {} : { unitPriceInr: l.retailUnitPrice }),
        };
      }),
    );
    /*
      A STATED `*Payment Mode` is authoritative; the old inference from
      the COD amount survives only as the fallback for a file with no
      such column (our own template had none). The inference is wrong in
      both directions on a file that states it — a row marked COD with an
      empty amount became a PREPAID order for a parcel the courier will
      still try to collect on. The two disagreeing is an error row, not a
      guess: `groupRows` refuses it by name before we get here.
    */
    const isCod =
      row.paymentMode !== undefined
        ? row.paymentMode === PaymentMode.COD
        : row.codAmount !== undefined && row.codAmount > 0;
    const dto: CreateOrderDto = {
      sellerOrderRef: row.externalRef,
      recipientName: row.customerName,
      recipientPhoneE164: row.customerPhone,
      recipientAddressLine1: row.addressLine1,
      recipientAddressLine2: row.addressLine2,
      recipientPostalCode: row.pinCode,
      paymentMode: isCod ? PaymentMode.COD : PaymentMode.PREPAID,
      items,
    } as CreateOrderDto;
    // Delivery Notes — what the call centre reads out. The form has
    // always had this and the CSV never did (owner, 2026-10-26).
    if (row.notes !== undefined) dto.sellerNotes = row.notes;
    // WHICH SHOPFRONT (owner, 2026-10-26). Omitted, the server falls
    // back to the seller's default store, which is what every bulk row
    // did before this column existed — so a file without it behaves
    // exactly as it always has.
    if (row.storeName !== undefined) {
      dto.storeId = await this.resolveStoreId(sellerId, row.storeName);
    }
    if (row.landmark !== undefined) dto.recipientLandmark = row.landmark;
    // Optional since the seller form stopped asking, but a CSV that DOES
    // carry them should still store them — and a supplied state is still
    // checked against ops.allowed_indian_states.
    if (row.city !== undefined) dto.recipientCity = row.city;
    if (row.state !== undefined) dto.recipientStateProvince = row.state;
    if (isCod && row.codAmount !== undefined) dto.codAmountInr = row.codAmount;
    // The figures the collectable was built from — `create` records them
    // whatever the payment mode and re-applies none of them.
    if (row.advanceAmount !== undefined) dto.advanceAmountInr = row.advanceAmount;
    /*
      The discount columns follow the FORM (owner, 2026-10-26): while the
      field is hidden for UAT, a file carrying `Discount Value` /
      `Discount Type` has them ignored rather than applied, so the bulk
      route cannot do what the form will not.

      Nothing about the money moves either way. `codAmount` is
      authoritative and already has any discount inside it; this figure
      is the readback of what the collectable was BUILT from, and
      `create` re-applies none of it. Hiding it costs the breakdown, not
      the total.
    */
    if (row.discountInr !== undefined && (await this.uat.isShown('orderDiscount'))) {
      dto.discountInr = row.discountInr;
    }
    // The other two UAT fields, same gate, same reason: a file must not
    // do what the form will not. Both are MAPPED whatever the switch
    // says — so turning the field on is one settings edit and not a
    // deploy — and applied only while it is on.
    if (row.deliveryFee !== undefined && (await this.uat.isShown('orderDeliveryFee'))) {
      dto.deliveryFeeInr = row.deliveryFee;
    }
    if (row.declaredValue !== undefined && (await this.uat.isShown('orderDeclaredValue'))) {
      dto.declaredValueInr = row.declaredValue;
    }
    // A stated PACKED weight beats our Σ(catalogue unit weight × qty)
    // default: it is the parcel that will actually be handed over.
    if (row.totalWeightGrams !== undefined) dto.totalWeightGrams = row.totalWeightGrams;
    if (row.requestedCourier !== undefined) dto.requestedCourier = row.requestedCourier;

    const created = await this.orders.create(sellerId, dto, actor, ctx, {
      source: OrderSource.BULK_UPLOAD,
      initialStatus: OrderStatus.PENDING_CONFIRMATION,
      bulkUploadId: uploadId,
      ...(row.csvExtras === undefined
        ? {}
        : { csvExtras: row.csvExtras as unknown as Prisma.InputJsonValue }),
    });
    return idOf(created);
  }

  /** What, besides the reference, a row must share with an existing order to PATCH it. */
  /**
   * A re-uploaded sheet must not make second parcels (owner, 2026-12-24).
   *
   * The order service's duplicate check only looks at UNPACKED orders, so
   * a file uploaded again after its parcels were packed went straight
   * through: every row a new order. A row repeating the reference, phone
   * and PIN of an order placed in the last 30 days that is already past
   * packing is refused with the same DUPLICATE_ORDER_SUSPECTED the order
   * service uses, so it lands in the waiting list where the client can
   * still place it on purpose ("Import anyway").
   */
  private async assertNotRepeatUpload(
    sellerId: string,
    row: CoercedOrderGroup,
    storeId: string | null,
  ): Promise<void> {
    const repeats = await this.orders.findPlacedRepeatsOfRef(
      sellerId,
      row.externalRef,
      { phoneE164: row.customerPhone, postalCode: row.pinCode },
      storeId,
    );
    if (repeats.length === 0) return;
    throw new ConflictException({
      code: 'DUPLICATE_ORDER_SUSPECTED',
      message:
        `Order "${row.externalRef}" for this customer was already placed and packed ` +
        `(${repeats.length} order${repeats.length === 1 ? '' : 's'}). ` +
        `This looks like the same sheet uploaded again.`,
      details: { existingOrders: repeats },
    });
  }

  private matchOf(
    row: CoercedOrderGroup,
    handledIds: readonly string[],
  ): { phoneE164: string; postalCode: string; excludeIds: readonly string[] } {
    return { phoneE164: row.customerPhone, postalCode: row.pinCode, excludeIds: handledIds };
  }

  private async toPatch(row: CoercedOrderGroup): Promise<BulkOrderPatchInput> {
    const patch: BulkOrderPatchInput = {
      lines: row.lines.map((l) => ({
        productSku: l.productSku,
        quantity: l.quantity,
        ...(l.retailUnitPrice === undefined ? {} : { unitPriceInr: l.retailUnitPrice }),
      })),
      customerName: row.customerName,
      customerPhone: row.customerPhone,
      addressLine1: row.addressLine1,
      addressLine2: row.addressLine2,
      pinCode: row.pinCode,
    };
    if (row.notes !== undefined) patch.notes = row.notes;
    if (row.landmark !== undefined) patch.landmark = row.landmark;
    if (row.city !== undefined) patch.city = row.city;
    if (row.state !== undefined) patch.state = row.state;
    if (row.codAmount !== undefined) patch.codAmount = row.codAmount;
    if (row.paymentMode !== undefined) patch.paymentMode = row.paymentMode;
    if (row.requestedCourier !== undefined) patch.requestedCourier = row.requestedCourier;
    if (row.advanceAmount !== undefined) patch.advanceAmount = row.advanceAmount;
    // Same gate on the staged-row path: a row that reaches an order
    // through the pending queue must not carry what the direct import
    // would have dropped.
    if (row.discountInr !== undefined && (await this.uat.isShown('orderDiscount'))) {
      patch.discountInr = row.discountInr;
    }
    if (row.totalWeightGrams !== undefined) patch.totalWeightGrams = row.totalWeightGrams;
    return patch;
  }

  /**
   * A shopfront named in a CSV, resolved to its id.
   *
   * BY NAME because a seller knows what their shop is called and not
   * its uuid, and a spreadsheet is written by a person. Matched
   * case-insensitively and trimmed, scoped to this seller's own stores
   * — a name is not unique across the estate and must never resolve to
   * somebody else's shopfront.
   *
   * An unknown name REFUSES THE ROW by name rather than falling back to
   * the default store. Quietly filing an order under the wrong brand is
   * the failure this column exists to prevent, and it would be
   * invisible until somebody noticed their orders in the wrong place.
   */
  private async resolveStoreId(sellerId: string, name: string): Promise<string> {
    const wanted = name.trim();
    const stores = await this.prisma.client.sellerStore.findMany({
      where: { sellerId, deletedAt: null },
      select: { id: true, name: true },
    });
    const hit = stores.find((s) => s.name.trim().toLowerCase() === wanted.toLowerCase());
    if (hit !== undefined) return hit.id;
    throw new BadRequestException({
      code: 'UNKNOWN_STORE_NAME',
      message:
        `No shopfront of yours is called "${wanted}". ` +
        `You have: ${stores.map((s) => s.name).join(', ') || 'none'}.`,
    });
  }

  private async writeErrorReport(
    sourceKey: string,
    headers: string[],
    errorRows: ErrorRow[],
    mapping: Partial<Record<string, string>>,
  ): Promise<string | null> {
    const key = orderErrorReportKeyFor(sourceKey);
    if (!key) return null;
    const outCols = ['row_number', 'error_field', 'error_reason', ...headers];
    const records = errorRows.map((er) => {
      const rec: Record<string, string> = {
        row_number: String(er.rowNumber),
        error_field: csvSafe(er.errorField),
        error_reason: csvSafe(er.errorReason),
      };
      for (const h of headers) rec[h] = csvSafe(er.original[h] ?? '');
      return rec;
    });
    const csv = Papa.unparse({ fields: outCols, data: records });
    await this.spaces.putObject(key, Buffer.from(csv, 'utf8'), 'text/csv');
    // The `.xlsx` twin: same rows, offending cells red, reason on the cell. A
    // failure to build it must never lose the CSV report that already exists.
    try {
      const xlsx = await buildErrorReportXlsx(
        headers,
        errorRows.map((er) => ({
          rowNumber: er.rowNumber,
          errorHeader: mapping[er.errorField] ?? null,
          reason: er.errorReason,
          original: er.original,
        })),
      );
      await this.spaces.putObject(xlsxReportKeyFor(key), xlsx, XLSX_CONTENT_TYPE);
    } catch (err) {
      this.logger.warn({ err: String(err) }, 'Order CSV import: .xlsx error report not written');
    }
    return key;
  }

  private async fail(uploadId: string, reason: string): Promise<void> {
    await this.prisma.client.bulkOrderUpload.update({
      where: { id: uploadId },
      data: { status: BulkUploadStatus.FAILED, completedAt: new Date() },
    });
    this.logger.warn({ uploadId, reason }, 'Order CSV import failed');
  }

  /**
   * The mapped cells, keyed by the field they map to.
   *
   * Deliberately the RAW values rather than the coerced ones: the row is
   * here because coercion failed, so what the seller needs to see and
   * edit is what their file actually said.
   */
  private mappedValues(
    raw: Record<string, string>,
    mapping: Partial<Record<string, string>>,
  ): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [field, header] of Object.entries(mapping)) {
      if (typeof header === 'string' && header.length > 0) {
        out[field] = raw[header] ?? '';
      }
    }
    return out;
  }

  /** The duplicate 409's payload, or null if this was some other error. */
  /**
   * OUR failure on one row, where somebody can find it.
   *
   * The seller is told plainly that it is not their data; this is the
   * other half of that, and without it the real cause would be lost
   * entirely — the row itself no longer carries it.
   */
  private logRowFailure(uploadId: string, rowNumber: number, err: unknown): void {
    this.logger.error(
      { uploadId, rowNumber, err: err instanceof Error ? err.stack : String(err) },
      `Order CSV import: row ${rowNumber} failed for a reason that is not the seller's`,
    );
  }

  private asDuplicate(err: unknown): unknown {
    if (typeof err !== 'object' || err === null) return null;
    const res = (err as { response?: unknown }).response;
    if (typeof res !== 'object' || res === null) return null;
    const body = res as { code?: unknown; details?: { existingOrders?: unknown } };
    if (body.code !== 'DUPLICATE_ORDER_SUSPECTED') return null;
    return body.details?.existingOrders ?? null;
  }
}

import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentStaff } from '../../../common/decorators/current-staff.decorator';
import {
  ClientInfo,
  type ClientInfoPayload,
} from '../../../common/decorators/client-info.decorator';
import { StaffJwtGuard } from '../../../common/guards/staff-jwt.guard';
import { RequirePermissions } from '../../../common/auth/require-permissions.decorator';
import { ThrottleKey } from '../../../common/throttler/throttle-key.decorator';
import type { AuthenticatedStaff } from '../../../common/types/request';
import {
  PrintQueueService,
  type PrintQueueRow,
  type WaitingForWaybill,
} from '../services/print-queue.service';
import {
  LabelGroupService,
  type LabelGroupList,
  type LabelGroupPrintResult,
} from '../services/label-group.service';
import { LabelPrintService, type LabelSheetResult } from '../services/label-print.service';
import {
  PickBatchService,
  type PickBatchView,
  type PickListResult,
} from '../services/pick-batch.service';
import {
  ProductLocationService,
  type ProductLocationRow,
} from '../services/product-location.service';
import {
  PickBatchQueryDto,
  PrintLabelGroupsDto,
  ProductLocationQueryDto,
  QueueQueryDto,
  RecordShortPickDto,
  ReleasePickBatchDto,
  ReprintLabelsDto,
  ShipmentSelectionDto,
  SkuLabelRequestDto,
} from '../dto/warehouse-printing.dto';
import {
  SkuLabelService,
  type SkuLabelPrint,
  type SkuLabelSheet,
} from '../services/sku-label.service';

/**
 * Print-first picking (2026-09-03).
 *
 * Two tabs, in the order the floor works:
 *
 *   1. LABELS — select parcels, print the sheet, confirm it came out.
 *      Only then can a parcel join a picking batch, because a picked
 *      parcel with no label sits on the bench with nothing saying where
 *      it goes.
 *   2. PICKING — select labelled parcels, print the consolidated list,
 *      confirm it came out. Confirming ALLOCATES the stock and sends the
 *      orders to be picked and packed.
 *
 * Building a sheet and confirming it was printed are deliberately
 * separate calls. A printer jams; a browser eats a download. Recording
 * "printed" because a PDF was generated moves parcels forward on the
 * strength of paper nobody held.
 */
@ApiTags('admin-warehouse-printing')
@ApiBearerAuth('staff-jwt')
@UseGuards(StaffJwtGuard)
@ThrottleKey('auth-user')
@RequirePermissions('warehouse.pick')
@Controller('admin/warehouse/printing')
export class WarehousePrintingController {
  constructor(
    private readonly queues: PrintQueueService,
    private readonly labels: LabelPrintService,
    private readonly batches: PickBatchService,
    private readonly locations: ProductLocationService,
    private readonly skuLabels: SkuLabelService,
    private readonly labelGroups: LabelGroupService,
  ) {}

  // ---------- tab 1: labels ----------

  @Get('label-queue')
  @ApiOperation({ summary: 'Parcels with a waybill whose label has not been printed' })
  labelQueue(@Query() q: QueueQueryDto): Promise<PrintQueueRow[]> {
    return this.queues.awaitingLabel(q.warehouseId);
  }

  @Get('waiting-for-waybill')
  @ApiOperation({
    summary:
      'Confirmed parcels whose courier has not given a waybill yet, so they are on no label or picking queue — shown before a sheet is printed',
  })
  waitingForWaybill(@Query() q: QueueQueryDto): Promise<WaitingForWaybill[]> {
    return this.queues.waitingForWaybill(q.warehouseId);
  }

  @Get('rebooked-label-queue')
  @ApiOperation({
    summary:
      'Rebooked parcels (a new waybill after the box was packed) waiting for their NEW label — print with labels/build, confirm with labels/confirm-printed, then re-label at the pack station',
  })
  rebookedLabelQueue(@Query() q: QueueQueryDto): Promise<PrintQueueRow[]> {
    return this.queues.awaitingRebookedLabel(q.warehouseId);
  }

  @Get('label-groups')
  @ApiOperation({
    summary:
      'The not-yet-printed parcels cut into automatic groups: by courier, then oldest order first, in groups of the warehouse.print_group_size setting. Computed live; the last group of a courier may be smaller',
  })
  labelGroupList(@Query() q: QueueQueryDto): Promise<LabelGroupList> {
    return this.labelGroups.list(q.warehouseId);
  }

  @Post('label-groups/print')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Print the chosen groups as ONE walk: one pick batch holding every parcel and one merged label PDF (group order, then oldest first), each label tagged "<batch> · i/total". Idempotent per click. The operator still confirms the labels with labels/confirm-printed',
  })
  printLabelGroups(
    @Body() body: PrintLabelGroupsDto,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<LabelGroupPrintResult> {
    return this.labelGroups.print(body, staff.id, ctx);
  }

  @Post('labels/build')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'One A4 PDF of every selected label — stored courier labels for integrated parcels, a generated universal label for manual ones. Does NOT mark anything printed',
  })
  buildLabels(
    @Body() body: ShipmentSelectionDto,
    @CurrentStaff() staff: AuthenticatedStaff,
  ): Promise<LabelSheetResult> {
    return this.labels.build(body.shipmentIds, staff.id);
  }

  @Get('label-reprint-queue')
  @ApiOperation({
    summary:
      'Parcels whose label IS printed but which are NOT yet packed — the reprint list. A packed parcel is deliberately absent: a second label on a sealed box is how two parcels come to carry one waybill',
  })
  labelReprintQueue(@Query() q: QueueQueryDto): Promise<PrintQueueRow[]> {
    return this.queues.reprintable(q.warehouseId);
  }

  @Post('labels/reprint')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('warehouse.labels.reprint')
  @ApiOperation({
    summary:
      'Rebuild the label sheet for up to 25 unpacked parcels, with a reason. Its own permission and its own HIGH audit action rather than a flag on the ordinary print, so "how often are we reprinting" is answerable by filtering. Refuses a packed parcel by name; does NOT re-stamp labelPrintedAt',
  })
  reprintLabels(
    @Body() body: ReprintLabelsDto,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<LabelSheetResult> {
    return this.labels.reprint(body.shipmentIds, staff.id, body.reason, ctx);
  }

  @Post('labels/confirm-printed')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'The operator confirms the labels are on paper; the parcels move to the picking tab',
  })
  confirmLabels(
    @Body() body: ShipmentSelectionDto,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<{ confirmed: number; alreadyPrinted: number }> {
    return this.labels.confirmPrinted(body.shipmentIds, staff.id, ctx);
  }

  // ---------- tab 2: picking ----------

  @Get('pick-queue')
  @ApiOperation({ summary: 'Labelled parcels not yet on a picking batch' })
  pickQueue(@Query() q: QueueQueryDto): Promise<PrintQueueRow[]> {
    return this.queues.awaitingPick(q.warehouseId);
  }

  @Post('pick-batches')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Claim the selected parcels for one walk' })
  createBatch(
    @Body() body: ShipmentSelectionDto,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<PickBatchView> {
    return this.batches.create(body.shipmentIds, staff.id, ctx);
  }

  @Post('pick-batches/:id/build-list')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'The picking sheet: one row per variant, ordered by shelf, with locations and (in NORMAL mode) barcodes. ALLOCATES the stock so the printed locations are real',
  })
  buildList(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @CurrentStaff() staff: AuthenticatedStaff,
  ): Promise<PickListResult> {
    return this.batches.buildList(id, staff.id);
  }

  @Post('pick-batches/:id/confirm-printed')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'The picker confirms the sheet is in hand; the orders go to be picked' })
  confirmList(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<{ batchNumber: string; alreadyPrinted: boolean; transitioned: number }> {
    return this.batches.confirmPrinted(id, staff.id, ctx);
  }

  @Post('pick-batches/:id/mark-picked')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'The picker is back with the trolley: every parcel on the batch goes PENDING_PICK → PICKED and reaches the packing bench. Serialised parcels are refused BY NAME — their units are scanned at the per-parcel station',
  })
  markPicked(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<{
    batchNumber: string;
    picked: number;
    skipped: ReadonlyArray<{ shipmentNumber: string; reason: string }>;
  }> {
    return this.batches.markPicked(id, staff.id, ctx);
  }

  @Post('pick-batches/:id/short-pick')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Record that the picker found fewer than the sheet asked for. A record only — it moves no stock and blocks nothing; it shows on the order page',
  })
  recordShortPick(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @Body() body: RecordShortPickDto,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<{ shipmentNumber: string; expected: number; found: number }> {
    return this.batches.recordShortPick(
      id,
      staff.id,
      { shipmentItemId: body.shipmentItemId, qtyFound: body.qtyFound },
      ctx,
    );
  }

  @Post('pick-batches/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Abandon a batch that was never printed; its parcels return to the queue',
  })
  cancelBatch(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<void> {
    return this.batches.cancel(id, staff.id, ctx);
  }

  /**
   * Release a printed batch nobody is going to walk (jammed printer,
   * sheet in the bin, picker gone home). Its own permission because it
   * un-claims parcels a picker may be holding paper for — the picker
   * must not be able to decide that about their own walk.
   */
  @Post('pick-batches/:id/release')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('warehouse.pick.supervise')
  @ApiOperation({
    summary:
      'Supervisor: release a PRINTED batch that will never be walked. Its parcels return to the picking queue (allocations are deliberately left alone); audited MEDIUM with the reason',
  })
  releaseBatch(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
    @Body() body: ReleasePickBatchDto,
  ): Promise<{ batchNumber: string; released: number }> {
    return this.batches.releasePrinted(id, staff.id, body.reason, ctx);
  }

  @Get('pick-batches')
  @ApiOperation({
    summary: 'Past batches, newest first; search by batch number, order number or AWB',
  })
  listBatches(@Query() q: PickBatchQueryDto): Promise<PickBatchView[]> {
    return this.batches.list({ search: q.search, status: q.status, limit: q.limit });
  }

  // ---------- product stickers (both inventory modes) ----------

  @Get('sku-labels/goods-receipt/:goodsReceiptId')
  @ApiOperation({
    summary:
      'Product stickers for everything counted in on a goods receipt — one per unit RECEIVED. Receiving is when the goods are in front of somebody and the counts are known',
  })
  skuLabelsForReceipt(
    @Param('goodsReceiptId', new ParseUUIDPipe({ version: '7' })) goodsReceiptId: string,
    @CurrentStaff() staff: AuthenticatedStaff,
  ): Promise<SkuLabelSheet> {
    return this.skuLabels.forGoodsReceipt(goodsReceiptId, staff.id);
  }

  @Post('sku-labels/variants')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Product stickers for chosen SKUs and quantities — the reprint for one that fell off',
  })
  skuLabelsForVariants(
    @Body() body: SkuLabelRequestDto,
    @CurrentStaff() staff: AuthenticatedStaff,
  ): Promise<SkuLabelSheet> {
    return this.skuLabels.forVariants(body.items, staff.id);
  }

  @Get('sku-labels/history')
  @ApiOperation({
    summary:
      'The most recent product-sticker sheets, newest first: who built each, when, from a goods receipt or Find a product, and every SKU with its quantity. Read from the warehouse.sku_labels.built audit rows',
  })
  skuLabelHistory(): Promise<SkuLabelPrint[]> {
    return this.skuLabels.history();
  }

  // ---------- the lookup a picker needs mid-walk ----------

  @Get('product-locations')
  @ApiOperation({
    summary:
      'Where a product is, by name, SKU or barcode. Non-pickable bins are included and marked — stock on the returns bench is still where it is',
  })
  productLocations(@Query() q: ProductLocationQueryDto): Promise<ProductLocationRow[]> {
    return this.locations.search(q.q, q.limit);
  }
}

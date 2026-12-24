import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Query,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentStaff } from '../../../common/decorators/current-staff.decorator';
import {
  ClientInfo,
  type ClientInfoPayload,
} from '../../../common/decorators/client-info.decorator';
import { StaffJwtGuard } from '../../../common/guards/staff-jwt.guard';
import { ThrottleKey } from '../../../common/throttler/throttle-key.decorator';
import type { AuthenticatedStaff } from '../../../common/types/request';
import { RtoReceiptService, type ReceiveRtoResult } from '../services/rto-receipt.service';
import {
  RtoInspectionService,
  type InspectRtoItemResult,
} from '../services/rto-inspection.service';
import { RtoDispositionService, type FinalizeRtoResult } from '../services/rto-disposition.service';
import { RtoReadService, type RtoShipmentDetail } from '../services/rto-read.service';
import {
  RtoPutawayService,
  type RtoPutawayPending,
  type RtoPutawayResult,
} from '../services/rto-putaway.service';
import {
  InspectRtoItemDto,
  ReceiveRtoDto,
  RtoBulkDto,
  RtoPutawayDto,
} from '../dto/warehouse-rto.dto';
import { RtoBulkService, type RtoBulkResult } from '../services/rto-bulk.service';
import { RequirePermissions } from '../../../common/auth/require-permissions.decorator';

/**
 * Warehouse RTO operator workflow (receive → inspect[…] → finalize).
 * Staff JWT only — RTO-operator role scoping is the deferred RBAC
 * concern (same Phase-1A posture as the picker/packer controllers).
 * The atomicity guards (gate 1: order-status short-circuit; gate 2:
 * existing-movements query, the two-gate Option A) are in the service.
 */
@ApiTags('warehouse-rto')
@ApiBearerAuth('staff-jwt')
@UseGuards(StaffJwtGuard)
@ThrottleKey('auth-user')
@RequirePermissions('warehouse.view')
@Controller('warehouse/rto')
export class WarehouseRtoController {
  constructor(
    private readonly receipt: RtoReceiptService,
    private readonly inspection: RtoInspectionService,
    private readonly disposition: RtoDispositionService,
    private readonly read: RtoReadService,
    private readonly putaway: RtoPutawayService,
    private readonly bulk: RtoBulkService,
  ) {}

  @Get('shipments')
  @ApiOperation({
    summary:
      'Returns waiting on a supervisor — received but not finalised, and anything still marked for later inspection.',
  })
  @ApiQuery({ name: 'warehouseId', required: false })
  list(@Query('warehouseId') warehouseId?: string): ReturnType<RtoReceiptService['listOpen']> {
    return this.receipt.listOpen(warehouseId);
  }

  @Get('awaiting-receipt')
  @ApiOperation({
    summary: 'Returns not yet received here — at the door, and still coming',
    description:
      'Each row carries a stage: RETURNED means the courier has handed it back and somebody must receive it (a return only becomes RTO_RECEIVED when a person confirms it at the bench — TRK-6 — so until then nothing else knows it exists); ON_THE_WAY means the courier still has it. Oldest first: nothing here escalates on its own.',
  })
  awaitingReceipt(): ReturnType<RtoReceiptService['listAwaitingReceipt']> {
    return this.receipt.listAwaitingReceipt();
  }

  @Get('shipments/:shipmentId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Load a shipment for RTO inspection — header (status, AWB, rtoReceivedAt) + per-line shipment_items with their current inspection (rtoCondition / rtoDisposition / notes)',
  })
  loadShipment(
    @Param('shipmentId', new ParseUUIDPipe({ version: '7' }))
    shipmentId: string,
  ): Promise<RtoShipmentDetail> {
    return this.read.loadShipment(shipmentId);
  }

  @Post('receive')
  @RequirePermissions('warehouse.rto.receive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Receive an inbound RTO parcel by AWB: stamps shipment.rtoReceivedAt + drives the order to RTO_RECEIVED (saga). Idempotent',
  })
  receive(
    @Body() body: ReceiveRtoDto,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<ReceiveRtoResult> {
    return this.receipt.receive(body.awbNumber, staff.id, ctx, body.warehouseId);
  }

  @Post('bulk')
  @RequirePermissions('warehouse.rto.bulk')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Super admin: receive up to 50 returns by AWB in one go; with `finish`, mark every undecided line Good — back to stock and finish each return. Each parcel goes through the same receive / inspect / finalize as the bench, one at a time; a refused parcel is reported and the rest carry on',
  })
  bulkReceive(
    @Body() body: RtoBulkDto,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<RtoBulkResult> {
    return this.bulk.run(body.awbNumbers, body.finish === true, staff.id, ctx);
  }

  @Post('items/:shipmentItemId/inspect')
  @RequirePermissions('warehouse.rto.inspect')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Per-line RTO inspection: one condition + disposition for the whole line, or `rows` splitting it by quantity (WMS-8d — rows must add up to the line quantity). Overwrites prior values (operator correction)',
  })
  inspect(
    @Param('shipmentItemId', new ParseUUIDPipe({ version: '7' }))
    shipmentItemId: string,
    @Body() body: InspectRtoItemDto,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<InspectRtoItemResult> {
    return this.inspection.inspect(
      shipmentItemId,
      {
        ...(body.condition !== undefined ? { condition: body.condition } : {}),
        ...(body.disposition !== undefined ? { disposition: body.disposition } : {}),
        notes: body.notes ?? null,
        ...(body.rows !== undefined
          ? {
              rows: body.rows.map((r) => ({
                quantity: r.quantity,
                condition: r.condition,
                disposition: r.disposition,
                notes: r.notes ?? null,
              })),
            }
          : {}),
      },
      staff.id,
      ctx,
    );
  }

  @Post('shipments/:shipmentId/finalize')
  @RequirePermissions('warehouse.rto.finalize')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'WMS-8 finalize: atomic RETURN_RESTOCK movements (RESTOCK lines) + RTO_RECEIVED→RTO_RESTOCKED (saga). Two-gate idempotency on retry (order-status + existing-movements)',
  })
  finalize(
    @Param('shipmentId', new ParseUUIDPipe({ version: '7' }))
    shipmentId: string,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<FinalizeRtoResult> {
    return this.disposition.finalize(shipmentId, staff.id, ctx);
  }

  @Get('shipments/:shipmentId/putaway')
  @ApiOperation({
    summary:
      'What is sitting in hold for this parcel, each with a suggested shelf (the bin it was picked from, else where this SKU currently lives here)',
  })
  listPutaway(
    @Param('shipmentId', new ParseUUIDPipe({ version: '7' }))
    shipmentId: string,
  ): Promise<RtoPutawayPending[]> {
    return this.putaway.listPending(shipmentId);
  }

  @Post('shipments/:shipmentId/putaway')
  @RequirePermissions('warehouse.rto.putaway')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Shelve returned goods: hold bin → a real bin, as a paired transfer. Only now do the units become sellable (INV-3 excludes hold bins)',
  })
  doPutaway(
    @Param('shipmentId', new ParseUUIDPipe({ version: '7' }))
    shipmentId: string,
    @Body() body: RtoPutawayDto,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<RtoPutawayResult> {
    return this.putaway.putaway(shipmentId, body.lines, staff.id, ctx);
  }
}

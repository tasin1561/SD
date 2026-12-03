import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentStaff } from '../../../common/decorators/current-staff.decorator';
import {
  ClientInfo,
  type ClientInfoPayload,
} from '../../../common/decorators/client-info.decorator';
import { StaffJwtGuard } from '../../../common/guards/staff-jwt.guard';
import { ThrottleKey } from '../../../common/throttler/throttle-key.decorator';
import type { AuthenticatedStaff } from '../../../common/types/request';
import { RequirePermissions } from '../../../common/auth/require-permissions.decorator';
import { WarehouseBulkHandoverDto, WarehouseBulkPackDto } from '../dto/warehouse-bulk-override.dto';
import {
  WarehouseBulkOverrideService,
  type WarehouseBulkResponse,
} from '../services/warehouse-bulk-override.service';

/**
 * Super-admin bulk pack / bulk handover (owner, 2026-12-03). The
 * permission keys are the ones the single-parcel versions already need;
 * the SUPER-ADMIN check on top is in the service, so it holds for any
 * caller.
 */
@ApiTags('admin-warehouse')
@ApiBearerAuth('staff-jwt')
@UseGuards(StaffJwtGuard)
@ThrottleKey('auth-user')
@Controller('admin/warehouse/bulk')
export class WarehouseBulkOverrideController {
  constructor(private readonly svc: WarehouseBulkOverrideService) {}

  @Get('access')
  @RequirePermissions('warehouse.pick.supervise')
  @ApiOperation({
    summary: 'Whether the caller may use bulk pack / bulk handover (super admin only)',
  })
  async access(@CurrentStaff() staff: AuthenticatedStaff): Promise<{ allowed: boolean }> {
    return { allowed: await this.svc.isSuperAdmin(staff.id) };
  }

  @Post('pack')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('warehouse.pick.supervise')
  @ApiOperation({
    summary:
      'SUPER ADMIN: pack the selected parcels WITHOUT the box scan (force-complete per parcel, with the reason). Held and serial parcels are skipped. Audited HIGH.',
  })
  pack(
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
    @Body() body: WarehouseBulkPackDto,
  ): Promise<WarehouseBulkResponse> {
    return this.svc.bulkPack({
      staffId: staff.id,
      shipmentIds: body.shipmentIds,
      reason: body.reason,
      idempotencyKey: body.idempotencyKey,
      ctx,
    });
  }

  @Post('handover')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('courier.dispatch.handoff')
  @ApiOperation({
    summary:
      "SUPER ADMIN: hand the selected packed parcels of ONE courier to that courier without scanning each label (the handover scan runs per parcel). Held, unpacked, already-handed and other couriers' parcels are skipped. Audited HIGH.",
  })
  handover(
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
    @Body() body: WarehouseBulkHandoverDto,
  ): Promise<WarehouseBulkResponse> {
    return this.svc.bulkHandover({
      staffId: staff.id,
      courierCode: body.courierCode,
      shipmentIds: body.shipmentIds,
      idempotencyKey: body.idempotencyKey,
      ctx,
    });
  }
}

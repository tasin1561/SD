import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';
import { CurrentStaff } from '../../../common/decorators/current-staff.decorator';
import {
  ClientInfo,
  type ClientInfoPayload,
} from '../../../common/decorators/client-info.decorator';
import { StaffJwtGuard } from '../../../common/guards/staff-jwt.guard';
import { ThrottleKey } from '../../../common/throttler/throttle-key.decorator';
import type { AuthenticatedStaff } from '../../../common/types/request';
import { RequirePermissions } from '../../../common/auth/require-permissions.decorator';
import {
  ParcelRebookService,
  type RebookPreview,
  type RebookResult,
} from '../services/parcel-rebook.service';

export class RebookParcelDto {
  @ApiProperty({
    required: false,
    description:
      'The aggregator’s id for the carrier to book with, from the preview’s options. Left out, the courier policy decides.',
    example: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  courierCompanyId?: number;
}

/**
 * Rebook a stuck parcel in one tap (owner, 2026-12-05): cancel at the
 * courier, book again, book the pickup. `courier.ops.write`, the same
 * permission as a courier cancel, because the first step IS one.
 */
@ApiTags('admin-parcel-rebook')
@ApiBearerAuth('staff-jwt')
@UseGuards(StaffJwtGuard)
@ThrottleKey('auth-user')
@RequirePermissions('courier.ops.write')
@Controller('admin/courier-ops/parcels')
export class AdminParcelRebookController {
  constructor(private readonly rebooks: ParcelRebookService) {}

  @Get(':shipmentId/rebook')
  @ApiOperation({
    summary: 'Can this parcel be rebooked, and with which carriers?',
    description:
      'Reads the parcel’s live status at the courier and quotes the lane. Changes nothing.',
  })
  preview(@Param('shipmentId', ParseUUIDPipe) shipmentId: string): Promise<RebookPreview> {
    return this.rebooks.preview(shipmentId);
  }

  @Post(':shipmentId/rebook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel at the courier, book again, book the pickup',
    description:
      'Refused when the courier already has the parcel or its status cannot be read. Resumable: asking again finishes a rebook that stopped half way.',
  })
  rebook(
    @CurrentStaff() staff: AuthenticatedStaff,
    @Param('shipmentId', ParseUUIDPipe) shipmentId: string,
    @Body() dto: RebookParcelDto,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<RebookResult> {
    return this.rebooks.rebook({
      shipmentId,
      courierCompanyId: dto.courierCompanyId ?? null,
      staffId: staff.id,
      ctx,
    });
  }
}

import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentStaff } from '../../../common/decorators/current-staff.decorator';
import { StaffJwtGuard } from '../../../common/guards/staff-jwt.guard';
import { ThrottleKey } from '../../../common/throttler/throttle-key.decorator';
import type { AuthenticatedStaff } from '../../../common/types/request';
import { RequirePermissions } from '../../../common/auth/require-permissions.decorator';
import { CourierCatchUpRunDto } from '../dto/courier-catch-up.dto';
import {
  CourierCatchUpBackfillService,
  RUN_CHUNK_MAX,
  type CatchUpPreview,
  type CatchUpRunResult,
} from '../services/courier-catch-up-backfill.service';

@ApiTags('courier-catch-up')
@ApiBearerAuth('staff-jwt')
@UseGuards(StaffJwtGuard)
@ThrottleKey('auth-user')
@RequirePermissions('orders.courier_catch_up')
@Controller('admin/courier-catch-up')
export class CourierCatchUpController {
  constructor(private readonly backfill: CourierCatchUpBackfillService) {}

  @Get('preview')
  @ApiOperation({
    summary:
      'Super admin: orders behind their courier (collected before handover, or a road scan missed) — what catching them up would do to stock and billing. Reads only',
  })
  preview(): Promise<CatchUpPreview> {
    return this.backfill.preview();
  }

  @Post('run')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Super admin: catch up the next orders (oldest scan first, up to 25 a call) and turn the live catch-up on. Every step is a normal order transition; call again until remaining is 0',
  })
  run(
    @Body() body: CourierCatchUpRunDto,
    @CurrentStaff() staff: AuthenticatedStaff,
  ): Promise<CatchUpRunResult> {
    return this.backfill.run(staff.id, body.limit ?? RUN_CHUNK_MAX);
  }
}

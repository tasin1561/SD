import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { RequirePermissions } from '../../../common/auth/require-permissions.decorator';
import { StaffJwtGuard } from '../../../common/guards/staff-jwt.guard';
import { ThrottleKey } from '../../../common/throttler/throttle-key.decorator';
import {
  AdminOrderUploadService,
  type AdminOrderUploadPage,
  type AdminUploadFile,
} from '../services/admin-order-upload.service';

export class ListAdminOrderUploadsQueryDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID('7')
  sellerId?: string;

  @ApiProperty({ required: false, default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiProperty({ required: false, default: 25, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

/** Every client's order CSV uploads, with the original file (read-only). */
@ApiTags('admin-order-uploads')
@ApiBearerAuth('staff-jwt')
@UseGuards(StaffJwtGuard)
@ThrottleKey('auth-user')
@RequirePermissions('orders.view')
@Controller('admin/order-uploads')
export class AdminOrderUploadController {
  constructor(private readonly svc: AdminOrderUploadService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Order CSV uploads across every client, newest first' })
  list(@Query() q: ListAdminOrderUploadsQueryDto): Promise<AdminOrderUploadPage> {
    return this.svc.list(q);
  }

  @Get(':id/file')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'The uploaded file exactly as uploaded (base64)' })
  file(@Param('id', new ParseUUIDPipe({ version: '7' })) id: string): Promise<AdminUploadFile> {
    return this.svc.originalFile(id);
  }

  @Get(':id/error-report')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'The failed-rows report the client was given (base64)' })
  errorReport(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
  ): Promise<AdminUploadFile> {
    return this.svc.errorReport(id);
  }
}

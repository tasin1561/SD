import { Controller, Get, HttpCode, HttpStatus, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequireSellerPermissions } from '../../../common/auth/require-seller-permissions.decorator';
import { CurrentSeller } from '../../../common/decorators/current-seller.decorator';
import { SellerAuthAllowSuspended } from '../../../common/decorators/seller-auth-allow-suspended.decorator';
import { SellerJwtGuard } from '../../../common/guards/seller-jwt.guard';
import { ThrottleKey } from '../../../common/throttler/throttle-key.decorator';
import type { AuthenticatedSeller } from '../../../common/types/request';
import { SalesBySkuQueryDto } from '../dto/sales-by-sku.dto';
import {
  SellerSalesReportService,
  type SalesBySkuResult,
} from '../services/seller-sales-report.service';

/** The client's own sales, line by line with SKU, for GST (read-only). */
@ApiTags('seller-reports')
@ApiBearerAuth('seller-jwt')
@UseGuards(SellerJwtGuard)
@ThrottleKey('auth-user')
@RequireSellerPermissions('orders.view')
@Controller('seller/reports')
export class SellerSalesReportController {
  constructor(private readonly svc: SellerSalesReportService) {}

  @Get('sales-by-sku')
  @SellerAuthAllowSuspended()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Every booked parcel line in a date range, with the client SKU' })
  salesBySku(
    @CurrentSeller() seller: AuthenticatedSeller,
    @Query() q: SalesBySkuQueryDto,
  ): Promise<SalesBySkuResult> {
    return this.svc.salesBySku(seller.id, q.from, q.to);
  }
}

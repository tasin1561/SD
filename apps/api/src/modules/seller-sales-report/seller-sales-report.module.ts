import { Module } from '@nestjs/common';
import { AuthCommonModule } from '../auth-common/auth-common.module';
import { SellerSalesReportController } from './controllers/seller-sales-report.controller';
import { SellerSalesReportService } from './services/seller-sales-report.service';

/** A LEAF: the client's Sales by SKU report. Reads only; exports nothing. */
@Module({
  imports: [AuthCommonModule],
  controllers: [SellerSalesReportController],
  providers: [SellerSalesReportService],
})
export class SellerSalesReportModule {}

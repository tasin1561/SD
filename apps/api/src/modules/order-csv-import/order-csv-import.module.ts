import { Module } from '@nestjs/common';
import { SellerJwtGuard } from '../../common/guards/seller-jwt.guard';
import { StoreJwtGuard } from '../../common/guards/store-jwt.guard';
import { AuthCommonModule } from '../auth-common/auth-common.module';
import { BulkModule } from '../../common/bulk/bulk.module';
import { CatalogReadModule } from '../catalog-read/catalog-read.module';
import { InventorySharedModule } from '../inventory-shared/inventory-shared.module';
import { OrderCoreModule } from '../order/order-core.module';
import { SettingsModule } from '../settings/settings.module';
import { RequestedCourierModule } from '../requested-courier/requested-courier.module';
import { StoreOrderCsvImportController } from './controllers/store-order-csv-import.controller';
import { AdminOrderUploadController } from './controllers/admin-order-upload.controller';
import { AdminOrderUploadService } from './services/admin-order-upload.service';
import { StaffJwtGuard } from '../../common/guards/staff-jwt.guard';
import { StoreOrderCsvImportService } from './services/store-order-csv-import.service';
import { SellerOrderCsvImportController } from './seller-order-csv-import.controller';
import { OrderCsvParserService } from './services/order-csv-parser.service';
import { OrderCsvImportService } from './services/order-csv-import.service';
import { StagedOrderBulkFixService } from './services/staged-order-bulk-fix.service';
import { StagedOrderRowService } from './services/staged-order-row.service';
import { SellerStagedOrderController } from './controllers/seller-staged-order.controller';
import { OrderCsvImportProcessorService } from './services/order-csv-import-processor.service';
import { OrderCsvStockCheckService } from './services/order-csv-stock-check.service';
import { OrderCsvImportQueue } from './queue/order-csv-import.queue';
import { OrderCsvImportWorker } from './queue/order-csv-import.worker';

/**
 * Order CSV bulk import. Mirrors the Module-4 catalog importer. As an
 * INTRA-Module-6 submodule it imports OrderCoreModule (NOT the public
 * OrderModule) to consume OrderService (create / ORD-9 patch);
 * CatalogReadService (SKU→variant) comes from CatalogReadModule. Other
 * domains never get OrderService — they see only the OrderModule facade.
 */
@Module({
  // RS-5: a reseller store's CSV runs on this same machinery
  // (StoreOrderCsvImportController / Service); AuthCommonModule gives the
  // store guard its JWT verifier.
  // InventorySharedModule + SettingsModule: the pre-import stock check
  // (`OrderCsvStockCheckService`) reads the INV-3 availability scalar and
  // the client's `inventory.early_reservation_enabled`. Both are
  // dependency-free primitives by design, so neither adds a cycle — the
  // same shape warehouse-pack and courier-dispatch use for the first.
  imports: [
    AuthCommonModule,
    BulkModule,
    CatalogReadModule,
    InventorySharedModule,
    OrderCoreModule,
    SettingsModule,
    RequestedCourierModule,
  ],
  controllers: [
    SellerOrderCsvImportController,
    SellerStagedOrderController,
    StoreOrderCsvImportController,
    // Staff: every client's uploads with the original file (2026-12-23).
    AdminOrderUploadController,
  ],
  providers: [
    OrderCsvParserService,
    OrderCsvImportService,
    AdminOrderUploadService,
    StoreOrderCsvImportService,
    OrderCsvImportProcessorService,
    OrderCsvStockCheckService,
    StagedOrderRowService,
    StagedOrderBulkFixService,
    OrderCsvImportQueue,
    OrderCsvImportWorker,
    SellerJwtGuard,
    StoreJwtGuard,
    StaffJwtGuard,
  ],
  exports: [OrderCsvImportService],
})
export class OrderCsvImportModule {}

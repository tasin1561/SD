import { Module } from '@nestjs/common';
import { BulkModule } from '../../common/bulk/bulk.module';
import { StaffJwtGuard } from '../../common/guards/staff-jwt.guard';
import { WarehousePackModule } from '../warehouse-pack/warehouse-pack.module';
import { CourierDispatchModule } from '../courier-dispatch/courier-dispatch.module';
import { WarehouseBulkOverrideController } from './controllers/warehouse-bulk-override.controller';
import { WarehouseBulkOverrideService } from './services/warehouse-bulk-override.service';

/** Super-admin bulk pack + bulk handover (owner, 2026-12-03). Leaf: nothing imports it. */
@Module({
  imports: [BulkModule, WarehousePackModule, CourierDispatchModule],
  controllers: [WarehouseBulkOverrideController],
  providers: [WarehouseBulkOverrideService, StaffJwtGuard],
})
export class WarehouseBulkOverrideModule {}

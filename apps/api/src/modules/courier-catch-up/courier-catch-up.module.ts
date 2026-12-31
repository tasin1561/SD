import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { OrderModule } from '../order/order.module';
import { CourierOpsModule } from '../courier-ops/courier-ops.module';
import { SystemIssuesModule } from '../system-issues/system-issues.module';
import { TrackingEventsModule } from '../tracking-events/tracking-events.module';
import { CourierCatchUpController } from './controllers/courier-catch-up.controller';
import { CourierCatchUpBackfillService } from './services/courier-catch-up-backfill.service';
import { CourierCatchUpService } from './services/courier-catch-up.service';
import { CourierCancelledWaybillService } from './services/courier-cancelled-waybill.service';

/**
 * Orders the courier is ahead of (owner, 2026-12-27). Its own module, so
 * the webhook processor and the poller can both use the catch-up without
 * either depending on the other (R3).
 */
@Module({
  imports: [PrismaModule, OrderModule, SystemIssuesModule, TrackingEventsModule, CourierOpsModule],
  controllers: [CourierCatchUpController],
  providers: [CourierCatchUpService, CourierCatchUpBackfillService, CourierCancelledWaybillService],
  exports: [CourierCatchUpService, CourierCatchUpBackfillService, CourierCancelledWaybillService],
})
export class CourierCatchUpModule {}

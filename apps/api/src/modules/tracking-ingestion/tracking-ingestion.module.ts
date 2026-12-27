import { Module } from '@nestjs/common';
import { CourierShiprocketModule } from '../courier-shiprocket/courier-shiprocket.module';
import { DelhiveryTrackingSourceService } from '../courier-delhivery/services/delhivery-tracking-source.service';
import { ShiprocketTrackingSourceService } from '../courier-shiprocket/services/shiprocket-tracking-source.service';
import { COURIER_TRACKING_SOURCES } from '../courier-shared/services/courier-tracking-source';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { ConfigModule } from '../../config/config.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { CourierDelhiveryModule } from '../courier-delhivery/courier-delhivery.module';
import { CourierSharedModule } from '../courier-shared/courier-shared.module';
import { OrderModule } from '../order/order.module';
import { CourierCatchUpModule } from '../courier-catch-up/courier-catch-up.module';
import { TrackingEventsModule } from '../tracking-events/tracking-events.module';
import { WebhookAuthService } from './services/webhook-auth.service';
import { WebhookIngestService } from './services/webhook-ingest.service';
import { WebhookProcessorService } from './services/webhook-processor.service';
import { WebhookPayloadRetentionService } from './services/webhook-payload-retention.service';
import { WebhookRetentionQueue } from './queue/webhook-retention.queue';
import { WebhookRetentionWorker } from './queue/webhook-retention.worker';
import { TrackingWebhookQueue } from './queue/tracking-webhook.queue';
import { TrackingWebhookWorker } from './queue/tracking-webhook.worker';
import { PublicDocumentWebhookController } from './controllers/public-document-webhook.controller';
import { PublicWebhookController } from './controllers/public-webhook.controller';
import { CourierDocumentIngestService } from './services/courier-document-ingest.service';
import { AdminTrackingWebhookController } from './controllers/admin-tracking-webhook.controller';
import { WebhookReplayService } from './services/webhook-replay.service';

/**
 * Module 10 — tracking-ingestion. M10 commit 4 added the auth skeleton;
 * commit 5 added the ingest service + public controller + BullMQ queue;
 * commit 8 (this commit) adds the processor + the in-process worker.
 *
 * Cross-module surface: NONE. Leaf consumer module (mirrors the
 * warehouse-* modules + courier-awb/dispatch). The PUBLIC controller it
 * owns is its only external surface — TRK-1's HMAC check IS the auth
 * boundary.
 *
 * Module imports
 *   - TrackingEventsModule — for TrackingStatusMappingService (commit 6)
 *     and TrackingEventAppendService (commit 7).
 *   - CourierDelhiveryModule / CourierShiprocketModule — so each
 *     courier's tracking source can be put into `COURIER_TRACKING_SOURCES`
 *     below. The PROCESSOR no longer injects Delhivery's adapter
 *     directly: it picks the source whose `courierCode` matches the
 *     webhook's, and refuses a courier with no source rather than
 *     normalising it against Delhivery's table (CUR-12).
 *   - OrderModule — for OrderWriteService.transitionStatus (ORD-3 sole
 *     cross-module order WRITE boundary).
 *   - CourierSharedModule — AuditLogService is @Global, but this also
 *     keeps the dependency direction explicit (we audit REJECT scans).
 */
@Module({
  imports: [
    CourierShiprocketModule,
    PrismaModule,
    ConfigModule,
    RedisModule,
    TrackingEventsModule,
    CourierDelhiveryModule,
    CourierSharedModule,
    OrderModule,
    CourierCatchUpModule,
  ],
  controllers: [
    PublicWebhookController,
    PublicDocumentWebhookController,
    AdminTrackingWebhookController,
  ],
  providers: [
    {
      // Same list the poller sweeps. A webhook is normalised by the
      // adapter of the courier that sent it, which the per-courier
      // endpoint already names.
      provide: COURIER_TRACKING_SOURCES,
      inject: [DelhiveryTrackingSourceService, ShiprocketTrackingSourceService],
      useFactory: (
        delhivery: DelhiveryTrackingSourceService,
        shiprocket: ShiprocketTrackingSourceService,
      ) => [delhivery, shiprocket],
    },
    WebhookAuthService,
    CourierDocumentIngestService,
    WebhookIngestService,
    WebhookProcessorService,
    TrackingWebhookQueue,
    TrackingWebhookWorker,
    // TRK-11's other half: the hand-operated replay the watchdog's
    // alert has always implied and never had.
    WebhookReplayService,
    // Bounds the size of courier_webhooks, the largest table per order.
    WebhookPayloadRetentionService,
    WebhookRetentionQueue,
    WebhookRetentionWorker,
  ],
  // The capacity monitor reports how much payload is still retained.
  exports: [WebhookPayloadRetentionService],
})
export class TrackingIngestionModule {}

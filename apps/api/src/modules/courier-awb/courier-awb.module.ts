import { Module } from '@nestjs/common';
import { ShipmentProvisionModule } from '../shipment-provision/shipment-provision.module';
import { CourierDelhiveryModule } from '../courier-delhivery/courier-delhivery.module';
import { CourierOpsModule } from '../courier-ops/courier-ops.module';
import { CourierSharedModule } from '../courier-shared/courier-shared.module';
import { CourierShiprocketModule } from '../courier-shiprocket/courier-shiprocket.module';
import { LifecycleEventsModule } from '../lifecycle-events/lifecycle-events.module';
import { OrderModule } from '../order/order.module';
import { SettingsModule } from '../settings/settings.module';
import { SellerWalletAccrualModule } from '../seller-wallet-accrual/seller-wallet-accrual.module';
import { AwbSupersedeService } from './services/awb-supersede.service';
import { AwbGenerationService } from './services/awb-generation.service';
import { CourierAwbDispatchService } from './services/courier-awb-dispatch.service';
import { CourierChoiceService } from './services/courier-choice.service';
import { AwbGenerationJobService } from './services/awb-generation-job.service';
import { AwbGenerationQueue } from './queue/awb-generation.queue';
import { AwbGenerationWorker } from './queue/awb-generation.worker';
import { CourierDecisionSweepWorker } from './queue/courier-decision-sweep.worker';
import { AwbWalletRedriveWorker } from './queue/awb-wallet-redrive.worker';
import { AwbWalletRedriveService } from './services/awb-wallet-redrive.service';
import { OrderConfirmedAwbListener } from './services/order-confirmed-awb-listener.service';
import { CourierDecisionService } from './services/courier-decision.service';
import { AdminCourierDecisionController } from './controllers/admin-courier-decision.controller';
import { AdminAwbLabelController } from './controllers/admin-awb-label.controller';
import { AwbLabelRecoveryService } from './services/awb-label-recovery.service';
import { SystemIssuesModule } from '../system-issues/system-issues.module';
import { ParcelRebookService } from './services/parcel-rebook.service';
import { AdminParcelRebookController } from './controllers/admin-parcel-rebook.controller';

/**
 * Module 9 — courier-awb: the AWB generation saga (CP2).
 *   - AwbSupersedeService — auto-supersede chain (CUR-7)
 *   - AwbGenerationService — per-shipment generate + label→Spaces (CUR-6/9)
 *   - AwbGenerationJobService — per-manifest orchestration, per-shipment
 *     failure isolation (CUR-2); public — also the manual ops trigger
 *   - AwbGenerationQueue / AwbGenerationWorker — the per-manifest BullMQ
 *     job (data-driven retry from courier.awb_job_retry_*)
 *
 * Imports ShipmentProvisionModule (ShipmentNumberingService for the
 * supersede replacement), CourierDelhiveryModule (the mockable adapter),
 * OrderModule (OrderWriteService — route a failed shipment's order to
 * PENDING_MANUAL_PLACEMENT). RedisService is global.
 *
 * Exports AwbGenerationJobService + AwbGenerationQueue for commit 10
 * (manifest CLOSED → enqueue).
 */
@Module({
  imports: [
    ShipmentProvisionModule,
    CourierDelhiveryModule,
    // Both adapters, because the dispatcher below is the one place that
    // knows which of them a given parcel goes to.
    CourierShiprocketModule,
    CourierSharedModule,
    OrderModule,
    // SET-1 — the per-seller courier-selection policy (CUR-17).
    SettingsModule,
    // CUR-17 — the TTL sweep says out loud that it chose for somebody.
    SystemIssuesModule,
    SellerWalletAccrualModule,
    // CUR-10 #4 — a booked AWB asks for today's van (CourierPickupService).
    CourierOpsModule,
    // The R3 dep-free bus. The order module publishes to it; this
    // module subscribes, which is what lets the AWB be generated at
    // confirmation without closing an order ↔ courier-awb cycle.
    LifecycleEventsModule,
  ],
  controllers: [
    AdminCourierDecisionController,
    AdminAwbLabelController,
    AdminParcelRebookController,
  ],
  providers: [
    // CUR-6 — a waybill with no stored label, found and fixed.
    AwbLabelRecoveryService,
    // One-tap rebook of a stuck per-parcel courier parcel (2026-12-05).
    ParcelRebookService,
    CourierAwbDispatchService,
    CourierDecisionService,
    CourierChoiceService,
    AwbSupersedeService,
    AwbGenerationService,
    AwbGenerationJobService,
    AwbGenerationQueue,
    AwbGenerationWorker,
    CourierDecisionSweepWorker,
    // A top-up books the parcels that waited on the wallet (2026-12-17).
    AwbWalletRedriveService,
    AwbWalletRedriveWorker,
    OrderConfirmedAwbListener,
  ],
  exports: [
    // The one place a courier is reached for a booking (CUR-12).
    // `customer-return` books the reverse leg through it rather than
    // reaching for Delhivery directly.
    CourierAwbDispatchService,
    CourierChoiceService,
    CourierDecisionService,
    AwbSupersedeService,
    AwbGenerationService,
    AwbGenerationJobService,
    AwbGenerationQueue,
    // The hourly order-attention sweep retries and raises missing labels.
    AwbLabelRecoveryService,
    // Exported for the e2e harness's between-test drain only.
    OrderConfirmedAwbListener,
  ],
})
export class CourierAwbModule {}

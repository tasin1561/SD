import { Module } from '@nestjs/common';
import { SellerRestrictionModule } from '../seller-restriction/seller-restriction.module';
import { SellerJwtGuard } from '../../common/guards/seller-jwt.guard';
import { StaffJwtGuard } from '../../common/guards/staff-jwt.guard';
import { InventoryStockModule } from '../inventory-stock/inventory-stock.module';
import { InventorySharedModule } from '../inventory-shared/inventory-shared.module';
import { OrderCoreModule } from './order-core.module';
import { SellerOrderController } from './controllers/seller-order.controller';
import { SellerCustomerController } from './controllers/seller-customer.controller';
import { SellerRecipientAddressController } from './controllers/seller-recipient-address.controller';
import { AdminOrderController } from './controllers/admin-order.controller';
import { UatSettingsModule } from '../uat-settings/uat-settings.module';
import { SettingsModule } from '../settings/settings.module';
import { RequestedCourierModule } from '../requested-courier/requested-courier.module';
import { ResellerOrderGateModule } from '../reseller-order-gate/reseller-order-gate.module';
import { SellerOrderDefaultsController } from './controllers/seller-order-defaults.controller';
import { OrderReadService } from './services/order-read.service';
import { OrderWriteService } from './services/order-write.service';
import { OrderRecipientCorrectionService } from './services/order-recipient-correction.service';
import { OrderAssistantReadService } from './services/order-assistant-read.service';
import { AwaitingConfirmationService } from './services/awaiting-confirmation.service';
import { BulkOrderConfirmationService } from './services/bulk-order-confirmation.service';
import { BulkOrderActionsModule } from '../bulk-order-actions/bulk-order-actions.module';
import { SellerOrderBulkController } from './controllers/seller-order-bulk.controller';
import { AdminOrderBulkController } from './controllers/admin-order-bulk.controller';
import { CallQueueModule } from '../call-queue/call-queue.module';
import { CancelRequestModule } from '../cancel-request/cancel-request.module';
import { ConfirmationPolicyModule } from '../confirmation-policy/confirmation-policy.module';
import { SellerBulkOrderCancelController } from './controllers/seller-bulk-order-cancel.controller';
import { AdminBulkOrderCancelController } from './controllers/admin-bulk-order-cancel.controller';
import { BulkModule } from '../../common/bulk/bulk.module';

/**
 * Module 6 — Order Management (PUBLIC facade).
 *
 * ── SANCTIONED CROSS-MODULE SURFACE ────────────────────────────────────
 * This module exports EXACTLY TWO services — the only order-domain
 * entry points other domains (Module 7 call centre, Module 8 warehouse
 * ops, future pricing/shipments) may import:
 *
 *   • OrderReadService   — the sole cross-module READ boundary. Point /
 *     batch order reads returning deep-frozen ResolvedOrder snapshots.
 *     Consumers MUST NOT re-resolve line data from the live catalog
 *     (ORD-6); the order's own snapshot is authoritative.
 *   • OrderWriteService  — the sole cross-module WRITE boundary. Every
 *     post-DRAFT status change goes through transitionStatus() (ORD-1/
 *     ORD-3); state-machine-guarded, with the documented stock SAGA.
 *
 * Everything else (OrderService, CustomerService, OrderNumberingService,
 * OrderEventWriterService, OrderStateMachineService,
 * RecipientAddressCacheService, AddressValidationService,
 * OrderAdminOverrideService) is INTERNAL Module-6 implementation, held
 * in OrderCoreModule and consumed only by this module's controllers and
 * the order-csv-import submodule. This mirrors Module 5, where
 * inventory-stock exports exactly three services and the rest live in
 * inventory-shared. Convention + module boundary (not lint-enforced) —
 * see phase-1a-debt.
 *
 * OrderReadService / OrderWriteService are provided HERE (not in
 * OrderCoreModule) because NestJS cannot re-export an imported module's
 * provider; their internal deps (OrderStateMachineService /
 * OrderEventWriterService) resolve from the imported OrderCoreModule and
 * StockReservationService from InventoryStockModule (CLAUDE MUST #15).
 * AuditLogService is global (AuthCommonModule @Global).
 */
@Module({
  imports: [
    BulkModule,
    OrderCoreModule,
    InventoryStockModule,
    // Module 9: OrderWriteService's DISPATCH_STOCK handler issues
    // PACK_CONFIRM StockMovements (Model C, 2026-09-03 — moved off the
    // DISPATCHED edge and onto PICKED → PACKED) plus the UNPACK_STOCK
    // give-back's PACK_REVERSED movements, both via StockMutationService
    // — the only sanctioned stock writer (INV-1), from inventory-shared.
    InventorySharedModule,
    // The seller's own default for the delivery-fee field (SET-1).
    SettingsModule,
    // May this client choose the courier? (GET seller/order-defaults/courier-choice)
    RequestedCourierModule,
    // uat.recipient_name_prefix (cached reader, global in the app).
    UatSettingsModule,
    // RS-5: the reseller set-aside guard every confirmation reserves
    // through. A dependency-free R3 primitive (it imports neither order
    // nor reseller-catalogue), so no cycle.
    ResellerOrderGateModule,
    // CallQueue / ShipmentProvision / LifecycleEvents / SellerWalletAccrual
    // are no longer imported here: OrderWriteService reaches all four only
    // through OrderPostCommitHooksService, provided by OrderCoreModule and
    // shared with god mode (2026-09-12).
    SellerRestrictionModule,
    // AwaitingConfirmationService (the worklist, "send for a call" and
    // "confirm now, no call") lives here rather than in OrderCoreModule
    // because confirming writes through OrderWriteService, provided above.
    // Both primitives are dependency-free R3 modules (CC-1), so no cycle.
    CallQueueModule,
    ConfirmationPolicyModule,
    // The client's cancel button past the packing window (2026-11-15): read-only R3 primitive.
    CancelRequestModule,
    // The order CSV for the bulk export routes (Phase A).
    BulkOrderActionsModule,
  ],
  controllers: [
    SellerBulkOrderCancelController,
    AdminBulkOrderCancelController,
    SellerOrderController,
    SellerCustomerController,
    SellerRecipientAddressController,
    AdminOrderController,
    SellerOrderDefaultsController,
    // Bulk order actions, Phase A (2026-11-19).
    SellerOrderBulkController,
    AdminOrderBulkController,
  ],
  providers: [
    OrderReadService,
    OrderWriteService,
    OrderRecipientCorrectionService,
    // The in-app assistant's narrow, scope-as-argument order read.
    OrderAssistantReadService,
    AwaitingConfirmationService,
    BulkOrderConfirmationService,
    SellerJwtGuard,
    StaffJwtGuard,
  ],
  // OrderRecipientCorrectionService (2026-11-09): the call bench's one door to
  // correct a customer's details mid-call; it delegates to OrderService.
  exports: [
    OrderReadService,
    OrderWriteService,
    OrderRecipientCorrectionService,
    OrderAssistantReadService,
  ],
})
export class OrderModule {}

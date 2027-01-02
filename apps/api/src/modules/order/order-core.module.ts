import { Module } from '@nestjs/common';
import { SellerRestrictionModule } from '../seller-restriction/seller-restriction.module';
import { CatalogReadModule } from '../catalog-read/catalog-read.module';
import { InventoryStockModule } from '../inventory-stock/inventory-stock.module';
import { CallQueueModule } from '../call-queue/call-queue.module';
import { OrderChargesModule } from '../order-charges/order-charges.module';
import { EarlyReservationModule } from '../early-reservation/early-reservation.module';
import { OrderNumberingService } from './services/order-numbering.service';
import { OrderStateMachineService } from './services/order-state-machine.service';
import { OrderEventWriterService } from './services/order-event-writer.service';
import { CustomerReputationService } from './services/customer-reputation.service';
import { CustomerService } from './services/customer.service';
import { RecipientAddressCacheService } from './services/recipient-address-cache.service';
import { AddressValidationService } from './services/address-validation.service';
import { SellerCreditModule } from '../seller-credit/seller-credit.module';
import { OrderService } from './services/order.service';
import { OrderAdminOverrideService } from './services/order-admin-override.service';
import { SellerStoreModule } from '../seller-store/seller-store.module';
import { SellerWalletAccrualModule } from '../seller-wallet-accrual/seller-wallet-accrual.module';
import { LifecycleEventsModule } from '../lifecycle-events/lifecycle-events.module';
import { ShipmentProvisionModule } from '../shipment-provision/shipment-provision.module';
import { SettingsModule } from '../settings/settings.module';
import { RequestedCourierModule } from '../requested-courier/requested-courier.module';
import { ResellerAssociatesModule } from '../reseller-associates/reseller-associates.module';
import { ResellerOrderGateModule } from '../reseller-order-gate/reseller-order-gate.module';
import { ResellerStoreTermsModule } from '../reseller-store-terms/reseller-store-terms.module';
import { ResellerOrderMoneyModule } from '../reseller-order-money/reseller-order-money.module';
import { StoreOrderRequestModule } from '../store-order-request/store-order-request.module';
import { OrderPostCommitHooksService } from './services/order-post-commit-hooks.service';
import { ResellerOrderService } from './services/reseller-order.service';
import { ResellerOrderRetermService } from './services/reseller-order-reterm.service';
import { ConfirmationPolicyModule } from '../confirmation-policy/confirmation-policy.module';
// AwaitingConfirmationService moved to OrderModule (2026-11-09): its
// "confirm now, no call" action writes through OrderWriteService, which is
// provided one level up, and NestJS cannot resolve that downwards without a
// cycle. Both of its consumers are OrderModule controllers.

/**
 * Module 6 — INTERNAL core (the Module-5 `inventory-shared` analogue).
 *
 * Holds the order-domain INTERNAL providers and exports them for
 * INTRA-Module-6 consumption only: the public `OrderModule` (controllers
 * + the Read/Write facade) and the `order-csv-import` submodule import
 * this. It is NOT imported by other domains. The narrow cross-module
 * facade (OrderReadService + OrderWriteService) is provided by
 * `OrderModule` itself — NestJS forbids re-exporting an imported
 * module's providers, so the two public services live in OrderModule and
 * draw their internal deps (state machine, event writer) from here.
 *
 * AuditLogService is global (AuthCommonModule @Global). CatalogReadModule
 * is the sanctioned cross-module variant boundary (CLAUDE MUST #13);
 * InventoryStockModule supplies the three sanctioned stock services
 * (CLAUDE MUST #15) consumed by OrderWriteService / god mode.
 * CallQueueModule is the shared R3 primitive (depends on neither side)
 * so OrderService can enqueue a freshly-PENDING_CONFIRMATION order for
 * call confirmation (CC-6) without a circular module dependency.
 */
@Module({
  imports: [
    // Whether a PENDING_CONFIRMATION order is phoned or waits on the no-call TTL.
    ConfirmationPolicyModule,
    // Which shopfront a sale is filed under (R3 primitive — it
    // imports neither order nor auth, so wiring it into both closes
    // no cycle).
    SellerStoreModule,
    CatalogReadModule,
    InventoryStockModule,
    CallQueueModule,
    // M15→M6 auto-compute on order create. OrderService injects
    // OrderChargesService and fires a post-commit
    // persistForOrderSystem() — best-effort, never rolls back.
    OrderChargesModule,
    EarlyReservationModule,
    SellerRestrictionModule,
    // A wallet too deep in the red stops new orders, checked beside the
    // restriction so the CSV path is covered by the same line.
    SellerCreditModule,
    // OrderPostCommitHooksService — the non-stock post-commit
    // consequences BOTH writers of orders.status run (transitionStatus
    // and god mode, 2026-09-12) — reaches these four. None imports
    // either order module, so no cycle:
    //  - SellerWalletAccrualModule: the cancel-time delivery-fee refund.
    //  - LifecycleEventsModule: the R3 bus (NOTIF-5).
    //  - ShipmentProvisionModule: provision on CONFIRMED / void on cancel
    //    (R3 primitive, imports nothing).
    //  - CallQueueModule (above): CC-6 enqueue / dequeue.
    SellerWalletAccrualModule,
    LifecycleEventsModule,
    ShipmentProvisionModule,
    //  - ResellerOrderMoneyModule: a prepaid store order's balance check at
    //    create (RS-6 phase 3c). It imports nothing order-shaped.
    ResellerOrderMoneyModule,
    //  - SettingsModule: the per-seller default courier resolved for the
    //    provision (SET-1). Dependency-free R3 primitive.
    SettingsModule,
    // Which courier a client may ask for. R3 primitive, imports settings only.
    RequestedCourierModule,
    // RS-5 — a reseller store's order. ResellerOrderService reads the
    // store's terms (ResellerStoreTermsModule imports nothing
    // order-shaped, by design) and its offers (the dependency-free R3
    // gate). Neither imports this module back, so no cycle.
    ResellerStoreTermsModule,
    ResellerOrderGateModule,
    // ASSOC-1 — `AssociatePriceService.pricesFor`: what ONE of a store's
    // people sells a product at, which `ResellerOrderService` reads
    // before it prices a line. That module imports the order-gate
    // primitive and the catalogue read, never the order module, so this
    // is one-way.
    ResellerAssociatesModule,
    // 2026-09-17 — seller staff correcting a reseller store's recipient
    // close the store's waiting correction and email the store. An R3
    // primitive that imports nothing order-shaped, so no cycle.
    StoreOrderRequestModule,
  ],
  providers: [
    OrderNumberingService,
    OrderStateMachineService,
    OrderEventWriterService,
    CustomerService,
    CustomerReputationService,
    RecipientAddressCacheService,
    AddressValidationService,
    OrderService,
    OrderAdminOverrideService,
    OrderPostCommitHooksService,
    ResellerOrderService,
    // 2026-09-18 — a changed reseller order keeps its own terms.
    ResellerOrderRetermService,
  ],
  exports: [
    // Intra-Module-6 only (the store-order and CSV submodules place a
    // reseller store's order through it).
    ResellerOrderService,
    // Intra-Module-6 only: OrderModule's OrderWriteService draws it from
    // here (NestJS forbids re-exporting an imported provider).
    OrderPostCommitHooksService,
    CustomerReputationService,
    OrderNumberingService,
    OrderStateMachineService,
    OrderEventWriterService,
    CustomerService,
    RecipientAddressCacheService,
    AddressValidationService,
    OrderService,
    OrderAdminOverrideService,
  ],
})
export class OrderCoreModule {}

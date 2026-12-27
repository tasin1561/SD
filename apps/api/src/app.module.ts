import { MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { ConfigModule } from './config/config.module';
import { EnvService } from './config/env.service';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { RedisModule } from './infrastructure/redis/redis.module';
import { SpacesModule } from './infrastructure/spaces/spaces.module';
import { HealthModule } from './modules/health/health.module';
import { AuthCommonModule } from './modules/auth-common/auth-common.module';
import { EmailModule } from './modules/email/email.module';
import { StaffAuthModule } from './modules/staff-auth/staff-auth.module';
import { SellerAuthModule } from './modules/seller-auth/seller-auth.module';
import { SellerInvitationModule } from './modules/seller-invitation/seller-invitation.module';
import { SellerApiKeyModule } from './modules/seller-api-key/seller-api-key.module';
import { SellerManagementModule } from './modules/seller-management/seller-management.module';
import { SellerOnboardingModule } from './modules/seller-onboarding/seller-onboarding.module';
import { SellerProfileModule } from './modules/seller-profile/seller-profile.module';
import { SellerAddressModule } from './modules/seller-address/seller-address.module';
import { SellerNotificationPreferenceModule } from './modules/seller-notification-preference/seller-notification-preference.module';
import { AdminSellerModule } from './modules/admin-seller/admin-seller.module';
import { SellerBankChangeModule } from './modules/seller-bank-change/seller-bank-change.module';
import { CatalogProductModule } from './modules/catalog-product/catalog-product.module';
import { CatalogVariantModule } from './modules/catalog-variant/catalog-variant.module';
import { CatalogImageModule } from './modules/catalog-image/catalog-image.module';
import { CatalogCsvImportModule } from './modules/catalog-csv-import/catalog-csv-import.module';
import { CatalogReadModule } from './modules/catalog-read/catalog-read.module';
import { InventorySharedModule } from './modules/inventory-shared/inventory-shared.module';
import { InventoryWarehouseModule } from './modules/inventory-warehouse/inventory-warehouse.module';
import { InventoryStockModule } from './modules/inventory-stock/inventory-stock.module';
import { InventoryMovementModule } from './modules/inventory-movement/inventory-movement.module';
import { InventoryReceiptModule } from './modules/inventory-receipt/inventory-receipt.module';
import { ConsignmentCoreModule } from './modules/consignment-core/consignment-core.module';
import { ConsignmentModule } from './modules/consignment/consignment.module';
import { InventoryAdjustmentModule } from './modules/inventory-adjustment/inventory-adjustment.module';
import { InventoryCycleCountModule } from './modules/inventory-cycle-count/inventory-cycle-count.module';
import { InventoryTransferModule } from './modules/inventory-transfer/inventory-transfer.module';
import { InventoryUnitModule } from './modules/inventory-unit/inventory-unit.module';
import { OrderModule } from './modules/order/order.module';
import { OrderJourneyModule } from './modules/order-journey/order-journey.module';
import { CourierWhatsappModule } from './modules/courier-whatsapp/courier-whatsapp.module';
import { WarehouseActivityModule } from './modules/warehouse-activity/warehouse-activity.module';
import { CustomerReturnModule } from './modules/customer-return/customer-return.module';
import { OrderReattemptModule } from './modules/order-reattempt/order-reattempt.module';
import { OrderCsvImportModule } from './modules/order-csv-import/order-csv-import.module';
import { CallCenterModule } from './modules/call-center/call-center.module';
import { ShipmentProvisionModule } from './modules/shipment-provision/shipment-provision.module';
import { WarehousePickModule } from './modules/warehouse-pick/warehouse-pick.module';
import { WarehouseManifestModule } from './modules/warehouse-manifest/warehouse-manifest.module';
import { WarehousePackModule } from './modules/warehouse-pack/warehouse-pack.module';
import { WarehouseRtoModule } from './modules/warehouse-rto/warehouse-rto.module';
import { WarehouseBinOpsModule } from './modules/warehouse-bin-ops/warehouse-bin-ops.module';
import { WalletTopupModule } from './modules/wallet-topup/wallet-topup.module';
import { CourierSharedModule } from './modules/courier-shared/courier-shared.module';
import { CourierDelhiveryModule } from './modules/courier-delhivery/courier-delhivery.module';
import { CourierAwbModule } from './modules/courier-awb/courier-awb.module';
import { CourierDispatchModule } from './modules/courier-dispatch/courier-dispatch.module';
import { WarehouseBulkOverrideModule } from './modules/warehouse-bulk-override/warehouse-bulk-override.module';
import { CourierManualPlacementModule } from './modules/courier-manual-placement/courier-manual-placement.module';
import { CourierEscalationModule } from './modules/courier-escalation/courier-escalation.module';
import { CourierNdrRunnerModule } from './modules/courier-ndr-runner/courier-ndr-runner.module';
import { CourierOpsModule } from './modules/courier-ops/courier-ops.module';
import { CourierCostSyncModule } from './modules/courier-cost-sync/courier-cost-sync.module';
import { ImpersonationModule } from './modules/impersonation/impersonation.module';
import { ShiprocketCostSyncModule } from './modules/shiprocket-cost-sync/shiprocket-cost-sync.module';
import { CourierAccountAdminModule } from './modules/courier-account-admin/courier-account-admin.module';
import { CourierSettlementModule } from './modules/courier-settlement/courier-settlement.module';
import { TrackingIngestionModule } from './modules/tracking-ingestion/tracking-ingestion.module';
import { TrackingEventsModule } from './modules/tracking-events/tracking-events.module';
import { TrackingPublicModule } from './modules/tracking-public/tracking-public.module';
import { TrackingManualModule } from './modules/tracking-manual/tracking-manual.module';
import { TrackingPollModule } from './modules/tracking-poll/tracking-poll.module';
import { CourierCatchUpModule } from './modules/courier-catch-up/courier-catch-up.module';
import { LifecycleEventsModule } from './modules/lifecycle-events/lifecycle-events.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { DailyDigestModule } from './modules/daily-digest/daily-digest.module';
import { NotificationAudienceModule } from './modules/notification-audience/notification-audience.module';
import { SystemSettingsModule } from './modules/system-settings/system-settings.module';
import { SellerRbacModule } from './modules/seller-rbac/seller-rbac.module';
import { StaffRbacModule } from './modules/staff-rbac/staff-rbac.module';
import { SystemCapacityModule } from './modules/system-capacity/system-capacity.module';
import { InviteLeadModule } from './modules/invite-lead/invite-lead.module';
import { SettingsModule } from './modules/settings/settings.module';
import { PricingModule } from './modules/pricing/pricing.module';
import { FxModule } from './modules/fx/fx.module';
import { OrderChargesModule } from './modules/order-charges/order-charges.module';
import { ChatModule } from './modules/chat/chat.module';
import { TicketModule } from './modules/ticket/ticket.module';
import { EarlyReservationModule } from './modules/early-reservation/early-reservation.module';
import { EarlyReservationDecisionModule } from './modules/early-reservation-decision/early-reservation-decision.module';
import { SellerWebhookModule } from './modules/seller-webhook/seller-webhook.module';
import { SellerWebhookDeliveryModule } from './modules/seller-webhook-delivery/seller-webhook-delivery.module';
import { AddressCheckModule } from './modules/address-check/address-check.module';
import { UatSettingsModule } from './modules/uat-settings/uat-settings.module';
import { SellerWalletModule } from './modules/seller-wallet/seller-wallet.module';
import { InboundFreightModule } from './modules/inbound-freight/inbound-freight.module';
import { SellerWalletAccrualModule } from './modules/seller-wallet-accrual/seller-wallet-accrual.module';
import { SellerWalletReadModule } from './modules/seller-wallet-read/seller-wallet-read.module';
import { CourierWalletImportModule } from './modules/courier-wallet-import/courier-wallet-import.module';
import { SystemIssuesModule } from './modules/system-issues/system-issues.module';
import { OrderAttentionModule } from './modules/order-attention/order-attention.module';
import { SellerWalletWithdrawalModule } from './modules/seller-wallet-withdrawal/seller-wallet-withdrawal.module';
import { AdminSellerWalletModule } from './modules/admin-seller-wallet/admin-seller-wallet.module';
import { AdminWalletTransferModule } from './modules/admin-wallet-transfer/admin-wallet-transfer.module';
import { SellerTrackingModule } from './modules/seller-tracking/seller-tracking.module';
import { SellerSalesReportModule } from './modules/seller-sales-report/seller-sales-report.module';
import { AssistantModule } from './modules/assistant/assistant.module';
import { TreasuryModule } from './modules/treasury/treasury.module';
import { PnlCarryForwardModule } from './modules/pnl-carry-forward/pnl-carry-forward.module';
import { BackupWatchModule } from './modules/backup-watch/backup-watch.module';
import { SellerStoreModule } from './modules/seller-store/seller-store.module';
import { StoreAuthModule } from './modules/store-auth/store-auth.module';
import { ResellerStoreModule } from './modules/reseller-store/reseller-store.module';
import { ResellerAssociatesModule } from './modules/reseller-associates/reseller-associates.module';
import { ResellerCatalogueModule } from './modules/reseller-catalogue/reseller-catalogue.module';
import { ResellerStoreTermsModule } from './modules/reseller-store-terms/reseller-store-terms.module';
import { ResellerStoreWalletModule } from './modules/reseller-store-wallet/reseller-store-wallet.module';
import { ResellerOrderModule } from './modules/reseller-order/reseller-order.module';
import { ResellerReportsModule } from './modules/reseller-reports/reseller-reports.module';
import { ResellerOrderMoneyViewModule } from './modules/reseller-order-money-view/reseller-order-money-view.module';
import { CourierWalletModule } from './modules/courier-wallet/courier-wallet.module';
import { AdminRemittanceModule } from './modules/admin-remittance/admin-remittance.module';
import { AdminReportsModule } from './modules/admin-reports/admin-reports.module';
import { AdminWebhookDeliveriesModule } from './modules/admin-webhook-deliveries/admin-webhook-deliveries.module';
import { InvoiceModule } from './modules/invoice/invoice.module';
import { StaffInvitationModule } from './modules/staff-invitation/staff-invitation.module';
import { SellerTeamModule } from './modules/seller-team/seller-team.module';
import { ThrottlerModule } from './common/throttler/throttler.module';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { ImpersonationRuntimeModule } from './common/impersonation/impersonation-runtime.module';
import { ImpersonationAlsMiddleware } from './common/impersonation/impersonation-als.middleware';
import { ImpersonationExchangeModule } from './modules/impersonation-exchange/impersonation-exchange.module';
import { pinoConfig } from './common/pino/logger-config';
import { envSchema } from './config/env.schema';
import { DeliveryActionModule } from './modules/delivery-action/delivery-action.module';
import { StoreOrderRequestModule } from './modules/store-order-request/store-order-request.module';
import { StoreOrderRequestDecisionModule } from './modules/store-order-request-decision/store-order-request-decision.module';
import { CourierServiceabilityModule } from './modules/courier-serviceability/courier-serviceability.module';
import { CourierShiprocketModule } from './modules/courier-shiprocket/courier-shiprocket.module';
import { ShipmentAddressModule } from './modules/shipment-address/shipment-address.module';
import { WarehousePrintingModule } from './modules/warehouse-printing/warehouse-printing.module';

@Module({
  imports: [
    ShipmentAddressModule,
    CourierShiprocketModule,
    CourierServiceabilityModule,
    DeliveryActionModule,
    StoreOrderRequestModule,
    StoreOrderRequestDecisionModule,
    ConfigModule,
    LoggerModule.forRootAsync({
      inject: [EnvService],
      useFactory: (env: EnvService) =>
        pinoConfig(
          envSchema.parse({
            NODE_ENV: env.nodeEnv,
            PORT: env.port,
            LOG_LEVEL: env.logLevel,
            DATABASE_URL: env.databaseUrl,
            REDIS_URL: env.redisUrl,
            JWT_SIGNING_KEY: env.jwtSigningKey,
            RESEND_API_KEY: env.resendApiKey,
            SELLER_APP_URL: env.sellerAppUrl,
            ADMIN_APP_URL: env.adminAppUrl,
            SUPPORT_EMAIL: env.supportEmail,
            COOKIE_DOMAIN: env.cookieDomain,
          }),
        ),
    }),
    PrismaModule,
    RedisModule,
    SpacesModule,
    ThrottlerModule,
    AuthCommonModule,
    EmailModule,
    StaffAuthModule,
    SellerAuthModule,
    SellerInvitationModule,
    SellerApiKeyModule,
    SellerManagementModule,
    SellerOnboardingModule,
    SellerProfileModule,
    SellerAddressModule,
    SellerNotificationPreferenceModule,
    AdminSellerModule,
    SellerBankChangeModule,
    CatalogProductModule,
    CatalogVariantModule,
    CatalogImageModule,
    CatalogCsvImportModule,
    CatalogReadModule,
    InventorySharedModule,
    InventoryWarehouseModule,
    InventoryStockModule,
    InventoryMovementModule,
    InventoryReceiptModule,
    ConsignmentCoreModule,
    ConsignmentModule,
    InventoryAdjustmentModule,
    InventoryCycleCountModule,
    InventoryTransferModule,
    InventoryUnitModule,
    OrderModule,
    OrderJourneyModule,
    CourierWhatsappModule,
    WarehouseActivityModule,
    CustomerReturnModule,
    OrderReattemptModule,
    OrderCsvImportModule,
    CallCenterModule,
    ShipmentProvisionModule,
    WarehousePickModule,
    WarehouseManifestModule,
    WarehousePrintingModule,
    WarehousePackModule,
    WarehouseRtoModule,
    WarehouseBinOpsModule,
    WalletTopupModule,
    CourierSharedModule,
    CourierDelhiveryModule,
    CourierAwbModule,
    CourierDispatchModule,
    WarehouseBulkOverrideModule,
    CourierManualPlacementModule,
    CourierOpsModule,
    CourierCostSyncModule,
    ShiprocketCostSyncModule,
    CourierNdrRunnerModule,
    CourierEscalationModule,
    CourierAccountAdminModule,
    CourierSettlementModule,
    TrackingIngestionModule,
    TrackingEventsModule,
    TrackingPublicModule,
    TrackingManualModule,
    TrackingPollModule,
    CourierCatchUpModule,
    LifecycleEventsModule,
    NotificationsModule,
    NotificationAudienceModule,
    DailyDigestModule,
    SystemSettingsModule,
    SellerRbacModule,
    StaffRbacModule,
    SystemCapacityModule,
    InviteLeadModule,
    SettingsModule,
    PricingModule,
    FxModule,
    OrderChargesModule,
    ChatModule,
    TicketModule,
    EarlyReservationModule,
    EarlyReservationDecisionModule,
    SellerWebhookModule,
    SellerWebhookDeliveryModule,
    // Order page v2 — ships inert: the two flags that gate it default
    // to OFF/SHADOW.
    AddressCheckModule,
    // UAT Settings — @Global, because the CSV importer asks the same
    // question the order forms do.
    UatSettingsModule,
    SellerWalletModule,
    InboundFreightModule,
    SellerWalletAccrualModule,
    SellerWalletReadModule,
    SellerWalletWithdrawalModule,
    SystemIssuesModule,
    OrderAttentionModule,
    CourierWalletImportModule,
    AdminRemittanceModule,
    TreasuryModule,
    SellerStoreModule,
    // RS-1 / RS-2 — reseller stores (docs/reseller-stores.md), phase 1.
    StoreAuthModule,
    ResellerStoreModule,
    // RS-3 — reseller catalogue, prices and stock (phase 2).
    ResellerCatalogueModule,
    ResellerAssociatesModule,
    ResellerStoreTermsModule,
    ResellerStoreWalletModule,
    // RS-5 — reseller store orders (portal, API key, webhooks).
    ResellerOrderModule,
    // RS-8 / RS-9 — reseller reports and analysis (leaf).
    ResellerReportsModule,
    // RS-6 phase 3c — a reseller order's money, read by store / seller / staff.
    ResellerOrderMoneyViewModule,
    CourierWalletModule,
    AdminSellerWalletModule,
    AdminWalletTransferModule,
    PnlCarryForwardModule,
    BackupWatchModule,
    SellerTrackingModule,
    // The client's Sales by SKU report (2026-12-23).
    SellerSalesReportModule,
    AssistantModule,
    AdminReportsModule,
    AdminWebhookDeliveriesModule,
    InvoiceModule,
    StaffInvitationModule,
    SellerTeamModule,
    ImpersonationModule,
    // Support impersonation, the per-request half: the ambient context and
    // the deny list (runtime), and the two endpoints a session ARRIVES at
    // once the admin side has opened it (exchange).
    ImpersonationRuntimeModule,
    ImpersonationExchangeModule,
    HealthModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
    /*
      ── WHY THE IMPERSONATION CONTEXT IS OPENED IN MIDDLEWARE ─────────

      `runImpersonated()` is `AsyncLocalStorage.run`, so the context
      exists only for the duration of the function it is given. Middleware
      is the only hook whose call to `next()` has the REST of the request
      inside it — the guards, the pipes, the handler, the exception filter
      — which is what makes one scope cover everything that might write an
      audit row. A guard or an interceptor would have returned before the
      handler ran, and the rows would have said the seller acted alone,
      into an append-only table.

      EVERY route, deliberately: the ambient context has to be open
      wherever `AuditLogService.log` might be reached, and that is
      everywhere. A request with no impersonation cookie costs one
      `req.cookies` lookup here and is otherwise untouched.
    */
    consumer.apply(ImpersonationAlsMiddleware).forRoutes('*');
  }
}

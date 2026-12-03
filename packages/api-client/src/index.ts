/**
 * @skydrop/api-client — typed same-origin fetch client with
 * single-flight refresh-on-401. Identity-parameterized (staff +
 * seller share the mechanics).
 */
export { ApiClient, ApiError } from './client';
export type { ApiClientOptions, ApiRequestInit, IdentityKind } from './client';
export { AccessTokenStore } from './auth/token-store';
export type { AccessTokenSnapshot, AccessTokenListener } from './auth/token-store';
export { SingleFlightRefresh } from './refresh/single-flight';
export type { RefreshFn, RefreshOutcome } from './refresh/single-flight';

export type {
  AccessTokenResponse,
  LoginRequest,
  StaffMe,
  SellerMe,
  StoreMe,
  ResellerStoreStatusValue,
} from './endpoints/auth';
export type {
  ListSellersQuery,
  SellerListItem,
  SellerListResponse,
  SellerStatusValue,
  UpdateSellerStatusRequest,
  UpdateSellerStatusResponse,
  SellerInvitationIssued,
  SellerInvitationListItem,
} from './endpoints/admin-sellers';
export type {
  ListOrdersQuery,
  OrderListItem,
  OrderListShipment,
  OrderListResponse,
  OrderItemView,
  OrderView,
  OrderCsvExtras,
  AdminCancelOrderRequest,
  TransitionStatusResult,
  ForceMutationFields,
  ForceMutationRequest,
  ForceMutationResult,
  ReserveAttemptOutcome,
  ReleaseReservationsRequest,
  ReleaseReservationsResult,
  RestoreReservationsRequest,
  RestoreReservationsResult,
  StoreKindValue,
  CancelRequestView,
  CancelRequestResult,
} from './endpoints/admin-orders';
export type {
  CustomerDeliveryFeeView,
  ListSellerOrdersQuery,
  SellerOrderEventView,
  SellerFailedAttemptView,
} from './endpoints/seller-orders';
export type {
  BulkFixField,
  BulkFixKind,
  BulkFixSuggestion,
  BulkFixGroup,
  BulkFixSummary,
  BulkFixApplyRequest,
  BulkFixRowResult,
  BulkFixApplyResult,
  PendingSetField,
  PendingCompactRow,
  PendingBulkRowResult,
  PendingBulkResponse,
  PendingBulkSetFieldRequest,
  PendingBulkIdsRequest,
} from './endpoints/seller-staged-bulk-fix';
export type {
  SystemSettingView,
  SystemSettingFull,
  SystemSettingsCategoryGroup,
  UpdateSystemSettingRequest,
} from './endpoints/admin-system-settings';
export type {
  ListSellerProductsQuery,
  CreateSellerProductRequest,
  CreateSellerVariantRequest,
  SellerProductView,
  SellerProductListResponse,
  UpdateSellerProductRequest,
  SellerVariantView,
  UpdateSellerVariantRequest,
  PresignVariantImageRequest,
  PresignVariantImageResponse,
  RegisterVariantImageRequest,
  SellerVariantImageView,
  SellerVariantSearchHit,
} from './endpoints/seller-catalog';
export type {
  PreviewPricingRequest,
  PricingPreviewResponse,
  PricingChargeLine,
  PricingUnresolvedReason,
  PricingUnresolvedFallback,
} from './endpoints/admin-pricing';
export type { FxRateView, SetFxRateRequest } from './endpoints/admin-fx';
export type { FxRateHistoryRow } from './endpoints/admin-fx-history';
export type { OrderChargeView, ComputeOrderChargesResponse } from './endpoints/order-charges';
export type {
  ResellerFeeSplitView,
  ResellerMoneyLineView,
  ResellerOrderMoneyView,
  ResellerPartyCreditView,
} from './endpoints/reseller-order-money';
export type {
  SellerStockRow,
  SellerStockListResponse,
  SellerStockSummary,
  ListSellerStockQuery,
} from './endpoints/seller-stock';
export type {
  GoodsReceiptView,
  GoodsReceiptLineView,
  AdminGoodsReceiptListResponse,
  ListAdminGoodsReceiptsQuery,
  RecordReceiptLineInput,
} from './endpoints/admin-goods-receipts';
export type {
  CancelConsignmentResult,
  ConsignmentEventView,
  ConsignmentLegLineView,
  ConsignmentLegView,
  ConsignmentListResult,
  ConsignmentView,
  DeclareConsignmentBody,
  DispatchResult,
  DispatchToIndiaBody,
  LabelPreview,
  LabelReprintRequestView,
  LabelReprintState,
  LabelSheet,
} from './endpoints/consignments';
export type {
  WebhookEndpointView,
  WebhookEndpointWithSecret,
  CreateWebhookEndpointRequest,
  UpdateWebhookEndpointRequest,
} from './endpoints/seller-webhooks';
export type {
  OnboardingProgressView,
  SellerProfileView,
  UpdateSellerProfileRequest,
  UpdateSellerBankDetailsRequest,
  PresignLogoRequest,
  PresignLogoResponse,
  RegisterLogoRequest,
  LogoView,
} from './endpoints/seller-profile';
export type { SellerInvoiceView, GenerateInvoiceResponse } from './endpoints/seller-invoice';
export type {
  NotificationPreferenceView,
  UpdateNotificationPreferenceRequest,
} from './endpoints/seller-notification-preferences';
export type {
  SellerApiKeyView,
  CreatedSellerApiKey,
  CreateSellerApiKeyRequest,
  SellerApiKeyScope,
} from './endpoints/seller-api-keys';
// A VALUE, not a type: the scope picker draws a box per entry. The
// SERVER still decides what each one covers and refuses one it does not
// know — this is labels only.
export { SELLER_API_KEY_SCOPES } from './endpoints/seller-api-keys';
export type {
  WalletBalanceView,
  WalletEntryView,
  WalletBalancesResponse,
  WalletEntriesPage,
} from './endpoints/seller-wallet';
export type {
  RemittanceListItem,
  RemittanceListResponse,
  CreateRemittanceRequest,
} from './endpoints/admin-remittances';
export type { ReportSummary } from './endpoints/admin-reports';
export type {
  EndImpersonationRequest,
  ImpersonationBannerContext,
  ImpersonationExchangeRequest,
  ImpersonationHandoff,
  ImpersonationSessionSummary,
  ImpersonationSessionView,
  ImpersonationSessionsQuery,
  ImpersonationSubjectKind,
  StartImpersonationRequest,
  StartImpersonationResult,
  VerifyImpersonationRequest,
  VerifyImpersonationResult,
} from './endpoints/admin-impersonation';
// VALUES, not types: the reason field counts characters against the
// floor and the code field draws one box per digit. Both numbers are
// the server's, restated once so the two cannot drift.
export {
  IMPERSONATION_OTP_LENGTH,
  MIN_IMPERSONATION_REASON,
} from './endpoints/admin-impersonation';
export type {
  StaffInvitationListItem,
  CreatedStaffInvitation,
  CreateStaffInvitationRequest,
  StaffUserRow,
  SetStaffRolesResult,
  AcceptStaffInvitationRequest,
} from './endpoints/admin-staff';
export type {
  TeamInvitationListItem,
  CreatedTeamInvitation,
  CreateTeamInvitationRequest,
  TeamMemberRow,
  SetTeamMemberRolesRequest,
  SetTeamMemberRolesResult,
  AcceptTeamInvitationRequest,
} from './endpoints/seller-team';
export type {
  WebhookDeliveryView,
  WebhookDeliveryListResponse,
  RetryWebhookDeliveryResponse,
} from './endpoints/admin-webhook-deliveries';
export type {
  RevealBankAccountRequest,
  RevealBankAccountResponse,
} from './endpoints/admin-bank-reveal';
export type {
  CallOrderSnapshot,
  PulledAssignment,
  RecordAttemptRequest,
  RecordAttemptResult,
  CallQueueStats,
} from './endpoints/admin-call-center';
export type {
  PulledPick,
  PulledPickItem,
  PickAllocationSummary,
  StartPickResult,
  RecordPickItemRequest,
  RecordPickItemResult,
  CompletePickResult,
  PulledPack,
  PulledPackItem,
  CompletePackResult,
  ManifestListRow,
  ManifestDetail,
  ListManifestsQuery,
  ListManifestsResponse,
  CloseManifestResult,
  MoveShipmentRequest,
  MoveShipmentResult,
  ConfirmHandoffResult,
  PlaceManualAwbRequest,
  PlaceManualAwbResult,
  CancelManualPlacementRequest,
  RtoShipmentItem,
  RtoInspectionRow,
  RtoShipmentDetail,
  ReceiveRtoRequest,
  ReceiveRtoResult,
  InspectRtoItemRequest,
  InspectRtoItemResult,
  FinalizeRtoResult,
} from './endpoints/admin-warehouse';
export type {
  AwaitingConfirmationQuery,
  AwaitingConfirmationRow,
  AwaitingConfirmationResponse,
  SendConfirmationCallsRequest,
  SendConfirmationCallOutcome,
  SendConfirmationCallResult,
  SendConfirmationCallsResponse,
  ConfirmWithoutCallRequest,
  ConfirmWithoutCallOutcome,
  ConfirmWithoutCallResult,
  ConfirmWithoutCallResponse,
  ConfirmationCallsSetting,
  SetConfirmationCallsRequest,
} from './endpoints/awaiting-confirmation';

// Bulk order actions, Phase A (additive).
export { BULK_MAX_ORDERS, BULK_MAX_EXPORT } from './endpoints/bulk-orders';
export type {
  BulkOutcome,
  BulkOrderResult,
  BulkOrderResponse,
  BulkOrderIdsBody,
  BulkExportBody,
} from './endpoints/bulk-orders';
export type {
  LabelGroup,
  LabelGroupList,
  PrintLabelGroupsRequest,
  PrintLabelGroupsResult,
} from './endpoints/warehouse-label-groups';
export type {
  WarehouseBulkAccess,
  WarehouseBulkPackRequest,
  WarehouseBulkHandoverRequest,
  WarehouseBulkItem,
  WarehouseBulkResult,
} from './endpoints/warehouse-bulk-override';

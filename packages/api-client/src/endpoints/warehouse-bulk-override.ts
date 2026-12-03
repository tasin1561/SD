/**
 * Super-admin bulk pack + bulk handover (owner, 2026-12-03).
 *
 * GET  /admin/warehouse/bulk/access    → may the caller see the buttons?
 * POST /admin/warehouse/bulk/pack      → pack the ticked parcels without the box scan
 * POST /admin/warehouse/bulk/handover  → hand one courier's ticked parcels to that courier
 *
 * Mirrors apps/api `warehouse-bulk-override.service.ts`. The server refuses
 * anyone who is not a super admin with `SUPER_ADMIN_ONLY`; show the button
 * only when `access.allowed` is true.
 */
export interface WarehouseBulkAccess {
  allowed: boolean;
}

export interface WarehouseBulkPackRequest {
  /** Shipment ids from the pack queue (1-200). */
  shipmentIds: string[];
  /** Why they go out unscanned, 20-500 chars. Stored on every parcel's audit row. */
  reason: string;
  /** A fresh random value per click (8-100 chars). */
  idempotencyKey: string;
}

export interface WarehouseBulkHandoverRequest {
  /** The courier whose van took them: `delhivery`, `shiprocket`, `manual`, … */
  courierCode: string;
  /** Shipment ids from the handover queue for that courier (1-200). */
  shipmentIds: string[];
  idempotencyKey: string;
}

export interface WarehouseBulkItem {
  shipmentId: string;
  outcome: 'DONE' | 'SKIPPED' | 'FAILED';
  /** e.g. PARCEL_ON_HOLD, UNIT_SCAN_REQUIRED, ALREADY_PACKED, COURIER_MISMATCH, NOT_PACKED, ALREADY_HANDED_OVER. */
  code?: string;
  /** The server's own words; show verbatim. */
  message?: string;
}

export interface WarehouseBulkResult {
  action: 'pack' | 'handover';
  results: WarehouseBulkItem[];
  done: number;
  skipped: number;
  failed: number;
  /** True when this is the stored answer to an earlier identical click. */
  replayed: boolean;
}

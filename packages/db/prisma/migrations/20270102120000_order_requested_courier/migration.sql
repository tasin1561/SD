-- orders.requested_courier (owner, 2027-01-02): the courier the CLIENT asked
-- for on this order. NULL = Default (Skydrop chooses), which is what every
-- order placed before today meant, so nothing is backfilled.
ALTER TABLE "orders" ADD COLUMN "requested_courier" VARCHAR(20);
ALTER TABLE "orders" ADD CONSTRAINT "orders_requested_courier_ck"
  CHECK ("requested_courier" IS NULL
         OR "requested_courier" IN ('DELHIVERY', 'SHIPROCKET', 'OTHER'));

-- CreateData: the per-client switch. OFF for everybody until an admin turns
-- it on for a client (seller_setting_overrides, SET-1).
INSERT INTO "system_settings"
  ("key", "category", "value_type", "value_boolean", "value_int", "value_decimal", "display_name", "description", "seller_overridable", "is_editable_by_admin", "updated_at")
VALUES
  ('orders.client_courier_choice_enabled', 'orders', 'boolean', false, NULL, NULL,
   'Client may choose the courier',
   'Whether a client may choose the courier for an order: Delhivery, Shiprocket, Other (placed by hand) or Default (Skydrop chooses). Turn it on per client from the client''s page. ON — the choice appears on the order form, the edit form, the bulk upload template and the pending rows page. OFF — none of these show it, and a Courier column in a file is not used. If the chosen courier refuses the parcel, it goes to manual placement; no other courier is tried.',
   true, true, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

-- courier.shiprocket_use_own_label_pdf (owner, 2026-12-06): "in Shiprocket,
-- instead of using our own custom labels, use their own labels — like
-- before".
--
-- A per-courier override of courier.use_own_label_pdf, read by
-- AwbGenerationService.ownLabelBytes. OFF: Shiprocket parcels print
-- Shiprocket's own sheet whatever the global switch says; Delhivery keeps
-- following the global switch. seedSystemSettings() is create-only and
-- deploy runs migrations, not the seed, so the row is inserted here.
-- Data only: no schema change.
INSERT INTO "system_settings" (
  "id", "key", "category", "value_type", "value_boolean",
  "display_name", "description",
  "is_editable_by_admin", "is_sensitive", "seller_overridable",
  "created_at", "updated_at"
)
VALUES (
  uuidv7(),
  'courier.shiprocket_use_own_label_pdf',
  'courier',
  'boolean',
  false,
  'Shiprocket — print our own shipping label',
  'Overrides "Print our own shipping label" for Shiprocket parcels only. OFF (owner, 2026-12-06) = Shiprocket parcels print Shiprocket''s own label, as before, whatever the global switch says; Delhivery keeps following the global switch. ON = Shiprocket parcels get our own label too. Takes effect on the next booking.',
  true,
  false,
  false,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("key") DO NOTHING;

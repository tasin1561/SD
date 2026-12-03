-- The issue board is split by who acts (2026-12-03): "Needs a person"
-- (operations and money) and "System issues" (code and configuration),
-- each with its own pair of keys:
--   issues.operations.view / issues.operations.resolve
--   issues.system.view     / issues.system.resolve
--
-- Until now the one board sat behind system.settings.view (see, and mark
-- as being looked at) and system.settings.manage (close). Nobody may lose
-- a page they had, so this migration does two things and changes no
-- existing row.
--
-- 1. The access tiers, as literal rows. `staff-role-presets.spec.ts`
--    reads the tier rows from every migration and compares them with the
--    derived presets in both directions: Admin derives every key that is
--    not withheld, Read-only every `.view` key, and Support was given the
--    two view keys beside system.settings.view in the constant.
--
-- 2. Every OTHER role, custom ones included: whoever held
--    system.settings.view now also holds both view keys, and whoever held
--    system.settings.manage both resolve keys — exactly the board they had.
--    From here the two lists can be granted separately in the roles page.
--
-- Super admin needs nothing: `is_super_admin` expands to every key.
-- NOT EXISTS rather than ON CONFLICT: `scope` is NULL and the unique
-- index treats NULLs as distinct (see 20261005000100).

INSERT INTO "staff_role_permissions" ("role_id", "permission")
SELECT r."id", v.permission
FROM "staff_roles" r
JOIN (VALUES
  ('admin', 'issues.operations.view'),
  ('admin', 'issues.operations.resolve'),
  ('admin', 'issues.system.view'),
  ('admin', 'issues.system.resolve'),
  ('support', 'issues.operations.view'),
  ('support', 'issues.system.view'),
  ('readonly', 'issues.operations.view'),
  ('readonly', 'issues.system.view')
) AS v(role_key, permission) ON v.role_key = r."key"
WHERE NOT EXISTS (
  SELECT 1 FROM "staff_role_permissions" x
  WHERE x."role_id" = r."id"
    AND x."permission" = v.permission
    AND x."scope" IS NULL
);

INSERT INTO "staff_role_permissions" ("role_id", "permission")
SELECT DISTINCT p."role_id", g.granted
FROM "staff_role_permissions" p
JOIN (VALUES
  ('system.settings.view', 'issues.operations.view'),
  ('system.settings.view', 'issues.system.view'),
  ('system.settings.manage', 'issues.operations.resolve'),
  ('system.settings.manage', 'issues.system.resolve')
) AS g(held, granted) ON g.held = p."permission"
WHERE p."scope" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "staff_role_permissions" x
    WHERE x."role_id" = p."role_id"
      AND x."permission" = g.granted
      AND x."scope" IS NULL
  );

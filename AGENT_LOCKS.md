# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/api/src/modules/courier-awb/services/awb-generation.service.ts` (courier description only), `apps/api/src/modules/seller-sales-report/**` (NEW), `apps/api/src/app.module.ts` (one import), `apps/api/test/unit/{courier-item-description,seller-sales-report}.spec.ts` (NEW), `apps/seller/src/app/(authed)/orders/sales-by-sku/**` (NEW), `apps/seller/src/app/(authed)/_components/authed-shell.tsx` (one nav item), `apps/seller/src/lib/{page-access.ts,api-hooks.ts}` (additions), `apps/seller/src/i18n/{catalog.ts,messages/salesBySku.ts}` (1 NEW), `docs/invariants/couriers.md`, `apps/api/src/modules/assistant/knowledge/generated/**` — 2026-12-23 — courier description = client SKU(qty); Sales by SKU report with courier filter.

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

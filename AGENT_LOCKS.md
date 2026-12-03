# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/api/src/modules/courier-portal/pages/delhivery-billing.page.ts`, `…/services/delhivery-invoice-check.service.ts`, `…/services/delhivery-invoice-rows.ts`, `apps/api/test/unit/delhivery-billing-probe-page.spec.ts`, `apps/api/test/unit/delhivery-invoice-rows.spec.ts`, `docs/invariants/courier-costs.md` — 2026-12-03 — Delhivery invoice check: greyed "Transaction list" + row Download retry.
- `apps/admin/src/app/(authed)/warehouse/pack/_components/pack-queue-list.tsx`, `apps/admin/src/app/(authed)/warehouse/handover/_components/handover-queue.tsx`, `apps/admin/src/app/(authed)/warehouse/_components/bulk-override.tsx` (NEW), `apps/admin/src/i18n/messages/wh.ts` (additive keys) — 2026-12-03 — super-admin bulk Pack / Handover buttons (server in #79).

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/api/src/modules/courier-portal/{pages/delhivery-billing.page.ts,pages/wallet-date-range.ts,services/portal-read-only-guard.ts,services/delhivery-invoice-rows.ts}`, `apps/api/src/modules/courier-cost-sync/services/wallet-sync-history.service.ts`, `apps/admin/src/app/(authed)/cost-sync/**`, `apps/admin/src/lib/ops-hooks.ts` (WalletSyncRunAccount only), `apps/admin/src/i18n/messages/rest.ts` (costSync keys only), their specs — 2026-12-03 — Delhivery /v2 Finances pages: 90-day wallet export, invoice list, skipped-night label

## Claimed by Claude Code

_None. Every earlier claim was for work now merged to `main` (released 2026-12-01, AGENT_TASKS task 1)._

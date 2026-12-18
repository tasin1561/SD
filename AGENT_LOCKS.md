# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/api/src/modules/courier-wallet/**`, `apps/api/test/unit/courier-wallet-live.spec.ts` (NEW), `apps/admin/src/app/(authed)/courier-wallet/**`, `apps/admin/src/lib/ops-hooks.ts` (useCourierWalletAccounts + its view type only), `apps/admin/src/i18n/messages/money.ts`, `docs/invariants/courier-costs.md`, `apps/api/src/modules/assistant/knowledge/generated/**` — 2026-12-18 — courier wallet balances read every 20 minutes where the courier has an API.

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/seller/src/app/(authed)/team/_components/**`, `apps/seller/src/app/(authed)/inventory/_components/inventory-view.tsx`, `apps/seller/src/i18n/messages/inventory.ts`, `apps/seller/src/lib/api-hooks.ts` (useStockList only), `packages/api-client/src/endpoints/seller-stock.ts`, `apps/api/src/modules/inventory-stock/{dto/list-seller-stock.dto.ts,services/seller-stock.service.ts}`, `apps/api/test/unit/seller-stock-search.spec.ts` (NEW), `packages/ui/src/app/date-range/**` (shared: keep the panel on screen) — 2026-12-10 — client team role picker room, Inventory search, date picker overflow.

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

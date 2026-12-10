# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/seller/src/lib/local-time.ts` (NEW), `apps/seller/src/app/(authed)/orders/_components/{orders-index.tsx,orders-list-parts.tsx,csv-import-panel.tsx,import-page.css}`, `apps/seller/src/app/(authed)/orders/import/_components/order-import-detail.tsx`, `apps/seller/src/app/(authed)/products/_components/products-index.tsx`, `apps/seller/src/app/(authed)/orders/pending/_components/**`, `apps/seller/src/i18n/messages/orderPending.ts`, `apps/api/src/modules/order-csv-import/services/staged-order-bulk-fix.service.ts`, `packages/api-client/src/endpoints/seller-staged-bulk-fix.ts` — 2026-12-10 — client times in local time, upload time on waiting rows, stock-warning layout.

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

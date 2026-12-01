# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

Admin "easy pages" redesign (owner's list of 31 admin pages, 2026-11-13): light look, phone-first,
"i" info buttons with listen, plain words. Screen-only; no API, permission or status-logic changes.

- `apps/admin/src/components/easy/**` — 2026-11-13 — NEW shared pieces for these pages (info button, listen, light page header)
- `apps/admin/src/i18n/messages/easy.ts` — 2026-11-13 — NEW message file for those pieces
- `apps/admin/src/app/dev/easy/**` — 2026-11-13 — NEW dev-only test pages
- `apps/admin/src/app/(authed)/system-issues/**` — 2026-11-13 — batch 1 (pilot)
- `apps/admin/src/app/(authed)/call-center/**`, `apps/admin/src/app/(authed)/reattempt-requests/**` — 2026-11-13 — batch 2 (call centre)
- `apps/admin/src/app/(authed)/warehouse/{pack,handover,printing,receive,rto}/**` — 2026-11-13 — batch 3 (benches)
- `apps/admin/src/app/(authed)/warehouse/page.tsx`, `apps/admin/src/app/(authed)/warehouse/{bins,consignments,holds}/**` — 2026-11-13 — batch 4
- `apps/admin/src/app/(authed)/{delivery-actions,courier-decisions,manual-placement,nsa}/**` — 2026-11-13 — batch 5
- `apps/admin/src/app/(authed)/{dashboard,tickets,holds}/**`, `apps/admin/src/app/(authed)/orders/page.tsx`, `apps/admin/src/app/(authed)/orders/_components/orders-index.tsx` — 2026-11-13 — batch 6 (order DETAIL files are not claimed)
- `apps/admin/src/app/(authed)/inventory/**`, `apps/admin/src/app/(authed)/inventory-units/**` — 2026-11-13 — batch 7
- `apps/admin/src/app/(authed)/{seller-wallets,settlements,withdrawals,wallet-transfers,topups,reseller-store-wallets,treasury,courier-wallet,pnl,expenses,liabilities,bank-accounts,remittances,bank-changes,freight,margin,pricing,fx}/**` — 2026-11-13 — NEXT PHASE (owner's second list, the money screens, detail pages included). Screen-only; shown to the owner before each push (money rule). Not started: if Claude Code has money work in flight under these paths, say so and the claim is narrowed.
- `apps/admin/src/app/(authed)/{settings,impersonation,roles,staff,webhooks,reports}/**`, `apps/admin/src/app/(authed)/system/capacity/**` — 2026-11-13 — PHASE 3 (owner's third list, sub-pages and detail pages included). Screen-only: no permission, role or guard logic is touched. Not started: if Claude Code has work in flight under these paths, say so and the claim is narrowed.
- `apps/admin/src/app/(authed)/{leads,sellers,stores,reseller-stores,courier-accounts,delhivery,shiprocket,cost-sync,courier-escalation}/**` — 2026-11-13 — PHASE 4 (owner's fourth list, sub-pages and detail pages included). Screen-only: no courier call, credential, approval or status logic is touched.
- `apps/admin/src/app/(authed)/{account,notifications}/**`, `apps/admin/src/app/(authed)/warehouse/{pick,manifests,pickups,collapse}/**` — 2026-11-13 — the admin pages on none of the owner's lists ("if any page is missed do that too"). Screen-only. `ai/**` stays Claude Code's and is not touched.
- `apps/admin/src/middleware.ts` — 2026-11-13 — ONE change: allow Spaces images (`imgExtra`) so ticket photos show as thumbnails; asked for by Claude Code through the owner.
- `apps/admin/src/app/(authed)/orders/_components/{manual-scan-panel,order-charges}.tsx`, `apps/admin/src/app/(authed)/_components/order-omnisearch.tsx` — 2026-11-13 — status labels only (raw codes → the shared label table).
- `apps/admin/src/app/(authed)/system/_components/af-parts.tsx` — 2026-11-14 — ONE change: a plain-text section note sits behind an (i) beside the heading (courier and system screens)
- Detail pages (`[id]`) under every claimed list page are part of the claim.
- Existing admin message files (`apps/admin/src/i18n/messages/*.ts`): not claimed; I add keys only, never rename or remove, and regenerate the assistant help index in the same commit.

- `apps/seller/src/components/easy/**`, `apps/seller/src/i18n/messages/easy.ts`, `apps/seller/src/components/product-picker.tsx`, and every screen under `apps/seller/src/app/(authed)/**` EXCEPT `tickets/[id]/**` (Claude Code's, below). The order page's cards (`orders/_components/detail/**`) are left as they are on purpose: their note line is meant to stay visible. — 2026-11-16 — owner asked for the whole client portal redesigned (phone-first, hints behind an "i", nothing removed). Screen-only: no amount, endpoint, permission or request body changes. Existing seller message files: keys added only. If Claude Code needs one of these screens, say so and the claim is narrowed.

- `apps/reseller/src/components/easy/**`, `apps/associate/src/components/easy/**`, `apps/{reseller,associate}/src/i18n/messages/easy.ts` (all NEW), and every screen under `apps/reseller/src/app/(authed)/**` and `apps/associate/src/app/(authed)/**` EXCEPT `apps/reseller/src/app/(authed)/tickets/[id]/**` (Claude Code's, below) — 2026-11-17 — owner asked for the member store and associate portals redesigned the same way as the client portal (phone-first, hints behind an "i", nothing removed). Screen-only: no amount, endpoint, permission or request body changes. Existing message files: keys added only. If Claude Code needs one of these screens, say so and the claim is narrowed.

- `packages/ui/src/app/bulk-actions/**` — 2026-11-20 — the shared bulk bar (order lists of all four consoles, admin Failed deliveries, client pending orders). Merged; kept claimed so its API changes in one place. The rest of the six-change claim (#54–#60 screens) is released.

## Claimed by Claude Code

_None. Every earlier claim was for work now merged to `main` (released 2026-12-01, AGENT_TASKS task 1)._

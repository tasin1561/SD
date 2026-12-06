# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/api/src/modules/courier-awb/services/awb-generation.service.ts`, `packages/db/prisma/seed.ts`, `packages/db/prisma/migrations/20261206120000_shiprocket_courier_label` (NEW), `apps/admin/src/lib/system-setting-guide.ts`, `apps/api/test/unit/own-label-per-courier.spec.ts` (NEW), `docs/invariants/labels-scanning.md`, `apps/admin/src/app/(authed)/warehouse/page.tsx`, `apps/api/src/modules/courier-ops/services/courier-pickup.service.ts`, `apps/admin/src/i18n/messages/wh.ts`, `apps/admin/src/app/(authed)/staff/_components/invite-staff-modal.tsx`, `apps/admin/src/app/(authed)/staff/_components/staff-roles-dialog.tsx`, `apps/admin/src/app/(authed)/staff/_components/staff-dialogs.css` (NEW) — 2026-12-06 — Shiprocket parcels print Shiprocket's own label again (per-courier switch over courier.use_own_label_pdf).

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

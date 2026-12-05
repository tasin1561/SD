# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/api/src/modules/courier-shiprocket/services/shiprocket-client.service.ts`, `apps/api/src/modules/courier-ops/services/courier-ops-dispatch.service.ts`, `apps/api/src/modules/courier-ops/services/courier-pickup.service.ts`, `apps/api/src/modules/courier-ops/controllers/admin-pickup.controller.ts`, `apps/api/src/modules/courier-awb/services/parcel-rebook.service.ts` (NEW), `apps/api/src/modules/courier-awb/controllers/admin-parcel-rebook.controller.ts` (NEW), `apps/api/src/modules/courier-awb/courier-awb.module.ts`, `apps/api/src/modules/courier-awb/services/awb-generation.service.ts`, `apps/api/src/modules/courier-awb/services/courier-awb-dispatch.service.ts`, `apps/api/src/modules/courier-awb/services/courier-choice.service.ts`, `apps/api/test/unit/parcel-rebook.service.spec.ts` (NEW), `apps/api/test/unit/courier-pickup-parcel-check.spec.ts`, `apps/api/test/unit/shiprocket-wallet-guard.spec.ts` (NEW), `apps/admin/src/app/(authed)/warehouse/pickups/**`, `apps/admin/src/lib/ops-hooks.ts` (new exports only), `apps/admin/src/i18n/messages/wh.ts`, `apps/admin/src/tests/courier-parcels.test.tsx` (NEW), `apps/api/src/modules/courier-ops/courier-ops.module.ts`, `apps/api/src/modules/courier-ops/queue/**`, `docs/invariants/couriers.md` — 2026-12-05 — Shiprocket parcels table + one-tap Rebook on /warehouse/pickups; Shiprocket wallet alert and empty-wallet bookings retried, not failed over.

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

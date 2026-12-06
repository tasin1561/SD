# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/api/src/modules/courier-awb/services/parcel-rebook.service.ts`, `apps/api/src/modules/warehouse-printing/services/print-queue.service.ts`, `apps/api/src/modules/warehouse-printing/controllers/warehouse-printing.controller.ts`, `apps/api/src/modules/warehouse-pack/services/relabel.service.ts`, `apps/api/src/modules/warehouse-pack/controllers/packer.controller.ts`, `apps/api/src/modules/warehouse-pack/warehouse-pack.module.ts`, `apps/api/src/modules/courier-dispatch/services/dispatch-handoff.service.ts`, `apps/api/test/unit/rebooked-parcel-redo.spec.ts`, `apps/api/test/unit/parcel-rebook.service.spec.ts`, `apps/admin/src/app/(authed)/warehouse/printing/_components/relabel-print.tsx`, `apps/admin/src/app/(authed)/warehouse/printing/_components/printing-station.tsx`, `apps/admin/src/app/(authed)/warehouse/pack/_components/relabel-panel.tsx`, `apps/admin/src/app/(authed)/warehouse/pack/_components/pack-station.tsx`, `apps/admin/src/app/(authed)/warehouse/pickups/_components/courier-parcels.tsx`, `apps/admin/src/lib/ops-hooks.ts`, `apps/admin/src/i18n/messages/wh.ts`, `docs/invariants/warehouse.md`, `docs/invariants/couriers.md` — 2026-12-06 — rebooked parcels go back through Printing → Pack (re-label) → Handover. New files: relabel.service.ts, rebooked-parcel-redo.spec.ts, relabel-print.tsx, relabel-panel.tsx.

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

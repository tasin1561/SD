# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/api/src/modules/courier-ops/services/courier-pickup.service.ts`, `apps/api/src/modules/courier-ops/services/courier-ops-dispatch.service.ts`, `apps/api/src/modules/courier-shiprocket/services/shiprocket-client.service.ts`, `apps/api/src/modules/courier-shiprocket/services/shiprocket-pickup-status.ts` (NEW), `apps/api/test/unit/shiprocket-pickup-status.spec.ts` (NEW), `apps/api/src/modules/courier-ops/courier-ops.module.ts`, `apps/api/src/modules/courier-ops/queue/**` (NEW), `apps/api/test/unit/courier-pickup-parcel-check.spec.ts` (NEW), `apps/api/test/unit/courier-ops-dispatch.service.spec.ts`, `apps/api/test/unit/courier-pickup-auto.spec.ts`, `docs/invariants/couriers.md` — 2026-12-05 — Shiprocket pickups: read each parcel's status first, skip ones already booked, name the ones to rebook. COD/pickup claim released (5660a598, acdbde52 merged).

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

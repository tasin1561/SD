# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/api/src/modules/courier-awb/services/courier-awb-dispatch.service.ts`, `apps/api/src/modules/courier-awb/services/shiprocket-order-money.ts` (NEW), `apps/api/src/modules/courier-ops/services/courier-pickup.service.ts`, `apps/api/test/unit/shiprocket-order-money.spec.ts` (NEW), `apps/api/test/unit/courier-pickup-auto.spec.ts`, `docs/invariants/couriers.md` — 2026-12-05 — Shiprocket: COD amount sent as the order total; a pickup booked for EVERY parcel. Pack-count claim released (763c3a92 merged).

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

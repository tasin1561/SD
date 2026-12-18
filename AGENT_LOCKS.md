# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/api/src/modules/courier-shiprocket/services/{shiprocket-client.service.ts,shiprocket-pickup-status.ts}`, `apps/api/test/unit/{shiprocket-client.service.spec.ts,shiprocket-pickup-status.spec.ts}`, `docs/invariants/couriers.md`, `apps/api/src/modules/assistant/knowledge/generated/**` — 2026-12-18 — a waiting Shiprocket parcel's status is read from their tracking answer when the details code is unknown (no more "Status unreadable" re-asks). Address fit merged (0ec25b0b).
- `apps/api/src/modules/courier-manual-placement/services/manual-placement-queue.service.ts`, `apps/api/test/unit/manual-placement-queue.service.spec.ts`, `apps/admin/src/app/(authed)/manual-placement/_components/manual-placement-index.tsx`, `apps/admin/src/i18n/messages/rest.ts` (one new key) — 2026-12-18 — a parcel sent to manual placement by hand shows why (order event) instead of "Reason not recorded".

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

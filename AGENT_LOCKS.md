# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/api/src/modules/courier-ops/{courier-ops.module.ts,services/voided-waybill-cancel.service.ts,queue/voided-waybill-cancel.worker.ts}` (2 NEW), `apps/api/test/unit/voided-waybill-cancel.spec.ts` (NEW), `apps/api/src/modules/order-attention/services/order-attention.service.ts` (issue wording only), `docs/invariants/couriers.md`, `apps/api/src/modules/assistant/knowledge/generated/**` — 2026-12-18 — a cancelled order's waybill is cancelled with the courier automatically (owner).

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

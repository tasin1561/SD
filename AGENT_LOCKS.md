# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/api/src/modules/order-csv-import/services/staged-order-row.service.ts`, `apps/api/src/modules/order-csv-import/services/staged-order-bulk-fix.service.ts`, `apps/api/test/unit/staged-row-phone-normalise.spec.ts` (NEW), `apps/api/test/unit/staged-order-bulk-fix.spec.ts`, `docs/invariants/orders.md` — 2026-12-10 — a 10-digit Indian phone typed into a waiting CSV row is accepted as +91.

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

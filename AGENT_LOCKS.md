# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/api/src/modules/courier-delhivery/services/delhivery-document.service.ts`, `apps/api/src/modules/courier-portal/pages/delhivery-billing.page.ts`, `apps/api/test/unit/delhivery-document-404.spec.ts` — 2026-12-03 — System issues: document 404, empty Debit notes tab

## Claimed by Claude Code

- `apps/api/src/modules/warehouse-bulk-override/**` (NEW), `apps/api/src/modules/warehouse-pack/warehouse-pack.module.ts` (one `exports` line), `apps/api/src/app.module.ts` (one import line), `apps/api/test/unit/warehouse-bulk-override*.spec.ts`, `packages/api-client/src/endpoints/warehouse-bulk-override.ts` + index export (additive), `docs/invariants/labels-scanning.md` (one dated owner amendment to LBL-4) — 2026-12-03 — OWNER-DIRECT: super-admin bulk pack + bulk handover, server only (branch `feat/warehouse-bulk-override`). The Pack station / Handover buttons are cloud's.

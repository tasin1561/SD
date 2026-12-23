# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/api/src/modules/order-csv-import/{order-csv-import.module.ts,controllers/admin-order-upload.controller.ts,services/admin-order-upload.service.ts}` (2 NEW), `apps/api/test/unit/admin-order-upload.spec.ts` (NEW), `apps/admin/src/app/(authed)/orders/csv-uploads/**` (NEW), `apps/admin/src/lib/order-upload-hooks.ts` (NEW), `apps/admin/src/i18n/messages/orderUploads.ts` (NEW) + its catalogue line, admin nav (one item), `apps/api/src/modules/assistant/knowledge/generated/**` — 2026-12-23 — admin Order uploads page: every client's CSV uploads with the original file.

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

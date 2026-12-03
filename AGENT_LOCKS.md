# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/api/src/modules/system-issues/**`, `apps/api/src/common/auth/{permissions,staff-role-presets}.ts`, `packages/db/prisma/migrations/20261203120000_issue_board_permissions/`, `apps/api/src/modules/courier-portal/{pages/delhivery-billing.page.ts,services/ledger-findings.ts}`, `apps/admin/src/app/(authed)/{system-issues,needs-a-person}/**`, `apps/admin/src/lib/{ops-hooks,page-access}.ts` (issue hooks / two rows only), `apps/admin/src/app/(authed)/_components/authed-shell.tsx` (two nav rows), their specs — 2026-12-03 — issue board split (Needs a person / System issues) with own permissions + three Delhivery leftovers

## Claimed by Claude Code

_None. Every earlier claim was for work now merged to `main` (released 2026-12-01, AGENT_TASKS task 1)._

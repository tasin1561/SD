# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/api/src/modules/courier-awb/services/courier-decision.service.ts` (listWaiting: one extra read field), `apps/admin/src/app/(authed)/courier-decisions/_components/courier-decision-index.tsx`, `apps/admin/src/lib/api-hooks.ts` (WaitingCourierChoice: one field), `apps/admin/src/i18n/messages/cour.ts` (additive keys) — 2026-12-05 — Courier decisions: show the customer's name and the client's order ref.

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

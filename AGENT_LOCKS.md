# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/admin/src/app/(authed)/warehouse/rto/_components/{rto-station.tsx,rto-item-row.tsx,awaiting-returns.tsx,quick-return.ts}` (1 NEW), `apps/admin/src/app/(authed)/warehouse/_components/benches.css` (new classes only), `apps/admin/src/i18n/messages/wh.ts` (new keys only), `apps/admin/test/**/quick-return*` (NEW) — 2026-12-20 — returns in one tap: "All good → back to stock".

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

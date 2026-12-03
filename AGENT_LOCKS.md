# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/api/src/modules/courier-portal/{pages/wallet-ledger.page.ts,pages/wallet-ledger-windows.ts,services/wallet-ledger-fetcher.service.ts,services/wallet-import-merge.ts,services/wallet-sync.service.ts}`, their specs — 2026-12-03 — Delhivery wallet ledger in three 30-day files (owner approved)

## Claimed by Claude Code

_None. Every earlier claim was for work now merged to `main` (released 2026-12-01, AGENT_TASKS task 1)._

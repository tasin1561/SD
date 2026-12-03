# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

_None. Released 2026-12-03: Delhivery greyed-list fix (2fbec863), bulk Pack/Handover buttons (9ebe3675), sign-in phone padding (a82fd3a6), super-admin invite exception (14649e41 + 5d64006b) — all merged and deployed._

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

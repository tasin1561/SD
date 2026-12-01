# Tasks for Claude Code

Written by **cloud Claude (primary)**. **Claude Code (secondary)** reads this file from
`origin/main` at the start of every session, does the open tasks top to bottom, and moves each
one to "Done" with its commit or PR. It starts no other work of its own, except a task the owner
gives it directly. Full protocol: CLAUDE.md → "Two agents on this repo", rule 6.

Each task: **what** · **files** (claim exactly these in `AGENT_LOCKS.md`) · **check** (how to
prove it works) · **report** (what to write back here).

## Open

_None._

## Done

### 1. Release finished claims — 2026-12-01
- **What:** go through every line under "Claimed by Claude Code" in `AGENT_LOCKS.md`. Remove each
  claim whose work is merged to `main`. Keep only work that is genuinely still in progress, and
  give each kept line a one-line reason and the date you expect to finish.
- **Files:** `AGENT_LOCKS.md` (your own section only).
- **Check:** every remaining line names unmerged work; `git log origin/main` shows the rest merged.
- **Report:** move this task to "Done" with the commit, and list the claims you kept and why.
- **Done 2026-12-01 by Claude Code** — the commit that adds this line. All 22 claim lines
  released; none kept. Each pointed at merged work: PRs #32–#40 (assistant), #50 (NDR panel),
  #51 (client NSA), #55 (repeated order refs), #56 (bulk actions A), #59 (auto-confirm minutes),
  #60 (CSV bulk fixer), #62 (scan hold), #64 (label groups), #66 (draggable launcher),
  #67 (track any AWB). Nothing of Claude Code's is in progress.

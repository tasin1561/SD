# Agent locks

Two agents push to `main`: **cloud Claude** (primary) and **Claude Code** (local, secondary). Before every edit and
after every `git pull`, read this file from `origin/main`. Never create, edit, move or delete
anything under a path the OTHER agent has claimed. Claim your own paths here, in a small commit
pushed to `main`, before starting new work; remove the claim when that work is merged.
Full protocol: CLAUDE.md → "Two agents on this repo". Work cloud Claude hands to Claude Code
is listed in `AGENT_TASKS.md`.

One line per claim: `path or glob — date — what for`.

## Claimed by cloud Claude

- `apps/admin/src/app/(authed)/warehouse/pack/_components/pack-queue-list.tsx`, `apps/admin/src/app/(authed)/warehouse/handover/_components/handover-queue.tsx`, `apps/admin/src/app/(authed)/warehouse/_components/bulk-override.tsx` (NEW), `apps/admin/src/i18n/messages/wh.ts` (additive keys) — 2026-12-03 — super-admin bulk Pack / Handover buttons (server in #79). Also `.../warehouse/_components/bulk-override.css` (NEW), `apps/admin/src/tests/warehouse-bulk-override.test.tsx` (NEW), `packages/ui/src/app/sign-in/sign-in.css` (one phone padding rule).
- `apps/api/src/common/impersonation/forbidden-while-impersonating.ts`, `apps/api/src/common/impersonation/impersonation.guard.ts`, `apps/api/src/modules/impersonation/services/impersonation.service.ts`, `apps/api/test/unit/forbidden-while-impersonating.spec.ts`, `apps/api/test/unit/impersonation-guard-super-admin.spec.ts` (NEW), `docs/invariants/auth.md` — 2026-12-03 — owner: a super admin's write session may invite team members (IMP-4 amendment).

## Claimed by Claude Code

_None. Super-admin bulk pack/handover merged as #79 (70becb02); claim released 2026-12-03._

/**
 * How long an OPEN sign-in challenge keeps the nightly portal jobs away.
 *
 * ── WHY A CHALLENGE NO LONGER HOLDS FOR EVER (2026-12-03) ────────────
 * The wallet sync and the invoice check used to skip for as long as a
 * challenge issue was open, and the only thing that closed one was a
 * person resolving it by hand. On 28 October 2026 Delhivery asked once;
 * nobody closed the row, and both jobs stood still for five weeks while
 * the WhatsApp/NDR reader — which never looked at the row — signed in
 * through the very same session every day without being asked anything.
 * Five weeks of costs and invoices went unread over a question that had
 * stopped being asked within a day.
 *
 * So the hold now matches the pause `PortalSessionService` sets when it
 * meets a challenge: 24 hours from the LAST time it was seen. After that
 * the job tries ONCE, on its normal nightly schedule — one sign-in a
 * night is what a person does, not the retry loop the session service
 * warns about. If the challenge is still there, the session freezes
 * again and `lastSeenAt` moves, which holds the next night off; if it is
 * gone, the job's own success closes the row.
 */
export const CHALLENGE_HOLD_MS = 24 * 3_600_000;

/** True while a challenge last seen at `lastSeenAt` still holds the jobs off. */
export function challengeStillHolds(lastSeenAt: Date, now: Date = new Date()): boolean {
  return now.getTime() - lastSeenAt.getTime() < CHALLENGE_HOLD_MS;
}

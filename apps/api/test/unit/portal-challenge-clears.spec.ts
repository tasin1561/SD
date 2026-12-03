import { PortalSessionService } from '../../src/modules/courier-portal/services/portal-session.service';
import {
  CHALLENGE_HOLD_MS,
  challengeStillHolds,
} from '../../src/modules/courier-portal/services/challenge-hold';

/**
 * A sign-in challenge stops being a reason to wait once it stops being
 * asked.
 *
 * ── THE FIVE WEEKS THIS PINS ─────────────────────────────────────────
 * On 28 October 2026 Delhivery asked once. `portal:challenge` was raised
 * and nothing but a person could close it, and the wallet sync and the
 * invoice check skip while it is open — so they skipped every night into
 * December, while the WhatsApp/NDR reader signed in through the same
 * session daily without being asked anything. Two halves fix it:
 *
 *   1. a sign-in that lands on the portal with nothing being asked
 *      closes the row (`clearAnsweredChallenge`, here), and
 *   2. the nightly jobs hold off for 24 hours from the last sighting,
 *      not for ever (`challengeStillHolds`, here and in their own specs).
 *
 * The flow around `page()` is not driven — see
 * portal-login-already-signed-in.spec.ts for why that fake is a losing
 * game. The method that decides is what is named and tested.
 */
function make(resolveThrows = false) {
  const resolveByKey = jest.fn(async (_key: string, _note: string) => {
    if (resolveThrows) throw new Error('db down');
    return 1;
  });
  const svc = new PortalSessionService(
    {} as never, // prisma
    {} as never, // credentials
    {} as never, // settings
    {} as never, // email
    {} as never, // audit
    { resolveByKey } as never, // issues
  );
  const clear = (): Promise<void> =>
    (svc as unknown as { clearAnsweredChallenge(): Promise<void> }).clearAnsweredChallenge();
  return { clear, resolveByKey };
}

describe('a good sign-in closes the challenge row', () => {
  it('resolves portal:challenge, saying why', async () => {
    const { clear, resolveByKey } = make();
    await clear();
    expect(resolveByKey).toHaveBeenCalledWith(
      'portal:challenge',
      expect.stringMatching(/signed in/i),
    );
  });

  it('once per process — every page() would otherwise be a write', async () => {
    const { clear, resolveByKey } = make();
    await clear();
    await clear();
    expect(resolveByKey).toHaveBeenCalledTimes(1);
  });

  it('a failure to close it never costs the caller its page', async () => {
    const { clear, resolveByKey } = make(true);
    await expect(clear()).resolves.toBeUndefined();
    // …and the next page tries again, since nothing was closed.
    await clear();
    expect(resolveByKey).toHaveBeenCalledTimes(2);
  });
});

describe('the hold on the nightly jobs', () => {
  const now = new Date('2026-12-03T00:00:00Z');

  it('holds for the 24 hours the session pauses for', () => {
    expect(challengeStillHolds(new Date(now.getTime() - 60_000), now)).toBe(true);
    expect(challengeStillHolds(new Date(now.getTime() - CHALLENGE_HOLD_MS + 1), now)).toBe(true);
  });

  it('and no longer — the 28 October row stops holding the next night', () => {
    expect(challengeStillHolds(new Date(now.getTime() - CHALLENGE_HOLD_MS), now)).toBe(false);
    expect(challengeStillHolds(new Date('2026-10-28T21:00:00Z'), now)).toBe(false);
  });
});

import {
  PortalLoginRejectedError,
  portalLoginSavedAt,
  saysSignInLocked,
  signInHolds,
} from '../../src/modules/courier-portal/services/portal-login-state';
import { PortalSessionService } from '../../src/modules/courier-portal/services/portal-session.service';

const at = (h: number): Date => new Date(Date.UTC(2027, 0, 1, h));

describe('the portal login state', () => {
  it('reads Delhivery’s lock page, and not its ordinary login page', () => {
    expect(
      saysSignInLocked("It looks like you've entered an incorrect password 5 times for x."),
    ).toBe(true);
    expect(saysSignInLocked('Log in to your account Email Continue')).toBe(false);
  });

  it('holds for a day, but never past a login saved since', () => {
    expect(signInHolds(at(2), null, at(14))).toBe(true);
    expect(signInHolds(at(2), at(1), at(14))).toBe(true);
    expect(signInHolds(at(2), at(13), at(14))).toBe(false);
    expect(signInHolds(at(2), null, new Date(at(2).getTime() + 24 * 3_600_000))).toBe(false);
  });

  it('dates the login by the newest save that touched a portal field', async () => {
    const prisma = {
      client: {
        courierAccount: { findFirst: async () => ({ credentialId: 'c1' }) },
        auditLog: {
          findMany: async () => [
            { createdAt: at(9), metadata: { added: [], replaced: ['apiToken'] } },
            { createdAt: at(5), metadata: { added: [], replaced: ['portalCompany'] } },
          ],
        },
      },
    };
    expect(await portalLoginSavedAt(prisma as never, 'a1')).toEqual(at(5));
  });
});

describe('a refused sign-in is not sent again', () => {
  function make(opts: { refusedAt?: Date; loginThrows?: Error }) {
    const raise = jest.fn(async (_i: Record<string, unknown>) => ({}));
    const resolveByKey = jest.fn(async () => 1);
    const svc = new PortalSessionService(
      {
        client: {
          systemIssue: {
            findFirst: async () =>
              opts.refusedAt === undefined ? null : { lastSeenAt: opts.refusedAt },
          },
        },
      } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { raise, resolveByKey } as never,
    );
    const inner = svc as unknown as {
      login: jest.Mock;
      loginUnlessRefused(p: unknown, id: string, savedAt: Date | null): Promise<void>;
    };
    inner.login = jest.fn(async () => {
      if (opts.loginThrows !== undefined) throw opts.loginThrows;
    });
    const page = { close: jest.fn(async () => undefined) };
    return {
      run: (savedAt: Date | null) => inner.loginUnlessRefused(page, 'a1', savedAt),
      login: inner.login,
      raise,
      resolveByKey,
    };
  }

  it('does not touch the login page while the same login stands refused', async () => {
    const s = make({ refusedAt: new Date() });
    await expect(s.run(null)).rejects.toBeInstanceOf(PortalLoginRejectedError);
    expect(s.login).not.toHaveBeenCalled();
    // Re-raising would move lastSeenAt and the hold would never end.
    expect(s.raise).not.toHaveBeenCalled();
  });

  it('tries at once when a new login was saved, and closes the row', async () => {
    const s = make({ refusedAt: new Date(Date.now() - 60_000) });
    await s.run(new Date());
    expect(s.login).toHaveBeenCalledTimes(1);
    expect(s.resolveByKey).toHaveBeenCalledWith('portal:login-rejected:a1', expect.any(String));
  });

  it('puts a refusal on the board once, naming the fix', async () => {
    const s = make({ loginThrows: new PortalLoginRejectedError('LOCKED') });
    await expect(s.run(null)).rejects.toThrow(/locked/i);
    expect(s.raise).toHaveBeenCalledTimes(1);
    expect(String(s.raise.mock.calls[0]?.[0]['detail'])).toMatch(/Portal login/);
  });
});

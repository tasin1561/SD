import type { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { challengeStillHolds } from './challenge-hold';

/** The issue a refused Delhivery sign-in raises, one per account. */
export const loginRejectedKeyFor = (courierAccountId: string | null): string =>
  `portal:login-rejected:${courierAccountId ?? 'default'}`;

/**
 * Delhivery refused the saved email and password, or has locked the
 * sign-in after too many wrong ones.
 *
 * NOT a challenge. On 1 January 2027 the owner changed the password at
 * Delhivery; every job that shares this sign-in went on sending the old
 * one until the account locked, and the board said "prove it is human"
 * because our own message happened to contain the word "challenge".
 */
export class PortalLoginRejectedError extends Error {
  constructor(public readonly reason: 'WRONG_PASSWORD' | 'LOCKED' | 'WAITING') {
    super(
      (reason === 'LOCKED'
        ? 'Delhivery has locked this sign-in after too many wrong passwords.'
        : reason === 'WAITING'
          ? 'Delhivery refused the saved sign-in earlier, so it was not tried again.'
          : 'Delhivery did not accept the saved email and password.') +
        ' Save the right email, password and company on Courier accounts, under Portal login.',
    );
    this.name = 'PortalLoginRejectedError';
  }
}

/** Delhivery's own lock page, by what it says. */
export function saysSignInLocked(pageText: string): boolean {
  return /incorrect\s+password\s+\d+\s+times/i.test(pageText);
}

/**
 * When somebody last saved a portal login for this account, or null.
 *
 * Read from the AUDIT TRAIL, not `courier_credentials.updated_at`: every
 * decrypt stamps `last_used_at`, which moves `updated_at` with it, so that
 * column says when WE last read the login rather than when it changed.
 */
export async function portalLoginSavedAt(
  prisma: PrismaService,
  courierAccountId: string | null,
): Promise<Date | null> {
  const account = await prisma.client.courierAccount.findFirst({
    where:
      courierAccountId === null
        ? { courier: { code: 'delhivery' }, isDefault: true, isActive: true, deletedAt: null }
        : { id: courierAccountId },
    select: { credentialId: true },
  });
  if (account === null || account.credentialId === null) return null;
  const saves = await prisma.client.auditLog.findMany({
    where: {
      action: 'courier.credential.fields_merged',
      entityType: 'courier_credential',
      entityId: account.credentialId,
    },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true, metadata: true },
  });
  // A merge that only touched the API token is not a new portal login.
  const save = saves.find((s) => {
    const m = s.metadata as { added?: unknown; replaced?: unknown } | null;
    return [m?.added, m?.replaced].some(
      (names) => Array.isArray(names) && names.some((n) => String(n).startsWith('portal')),
    );
  });
  return save?.createdAt ?? null;
}

/**
 * Does an open sign-in problem still keep the portal jobs away? For 24
 * hours from its last sighting, but never past a login saved SINCE: the
 * question was about the old one.
 */
export function signInHolds(lastSeenAt: Date, loginSavedAt: Date | null, now: Date): boolean {
  if (loginSavedAt !== null && loginSavedAt > lastSeenAt) return false;
  return challengeStillHolds(lastSeenAt, now);
}

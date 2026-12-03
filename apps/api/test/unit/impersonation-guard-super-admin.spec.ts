import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { ImpersonationGuard } from '../../src/common/impersonation/impersonation.guard';
import {
  runImpersonated,
  type ImpersonationContext,
} from '../../src/common/impersonation/impersonation-context';
import type { AuditLogService } from '../../src/modules/auth-common/services/audit-log.service';
import type { ImpersonationService } from '../../src/modules/impersonation/services/impersonation.service';

/**
 * The one owner exception (2026-12-03): inside a support session, a team
 * invitation is allowed only when the session can write AND the staff
 * member behind it is a super admin NOW. Everything else the deny list
 * refuses stays refused, for everybody, and the exception leaves its own
 * HIGH audit row.
 */

const SESSION = (mayWrite: boolean): ImpersonationContext =>
  ({
    sessionId: 'sess-1',
    staffUserId: 'staff-1',
    subject: { kind: 'SELLER', id: 'seller-1' },
    mayWrite,
  }) as ImpersonationContext;

function build(superAdmin: boolean) {
  const audit = { log: jest.fn().mockResolvedValue(undefined) };
  const sessions = {
    noteRequest: jest.fn().mockResolvedValue(undefined),
    staffIsSuperAdmin: jest.fn().mockResolvedValue(superAdmin),
  };
  const reflector = { getAllAndOverride: () => undefined };
  const guard = new ImpersonationGuard(
    reflector as unknown as Reflector,
    audit as unknown as AuditLogService,
    sessions as unknown as ImpersonationService,
  );
  const call = (mayWrite: boolean, method: string, path: string) => {
    const req = { method, path, ip: '127.0.0.1', header: () => undefined };
    const ctx = {
      switchToHttp: () => ({ getRequest: () => req }),
      getHandler: () => undefined,
      getClass: () => undefined,
    } as unknown as ExecutionContext;
    return runImpersonated(SESSION(mayWrite), () => guard.canActivate(ctx));
  };
  return { call, audit, sessions };
}

const actions = (audit: { log: jest.Mock }): string[] =>
  audit.log.mock.calls.map((c) => (c[0] as { action: string }).action);

describe('super admin team-invitation exception', () => {
  it('a super admin’s write session may send an invitation, and it is audited HIGH', async () => {
    const { call, audit } = build(true);
    await expect(call(true, 'POST', '/seller/team/invitations')).resolves.toBe(true);
    expect(actions(audit)).toEqual(['impersonation.super_admin_exception']);
    expect(audit.log.mock.calls[0]?.[0]).toMatchObject({ severity: 'HIGH' });
  });

  it('anybody else is refused exactly as before', async () => {
    const { call, audit } = build(false);
    await expect(call(true, 'POST', '/seller/team/invitations')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(actions(audit)).toEqual(['impersonation.request_refused']);
  });

  it('a READ-ONLY session stays read-only, even a super admin’s — the role is not even asked', async () => {
    const { call, sessions } = build(true);
    await expect(call(false, 'POST', '/seller/team/invitations')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(sessions.staffIsSuperAdmin).not.toHaveBeenCalled();
  });

  it('a super admin still cannot change roles or reach any other denied route', async () => {
    const { call, sessions } = build(true);
    for (const [m, p] of [
      ['PATCH', '/seller/team/members/m1/roles'],
      ['DELETE', '/seller/team/members/m1'],
      ['POST', '/seller/api-keys'],
      ['PATCH', '/seller/profile/bank-details'],
    ] as const) {
      await expect(call(true, m, p)).rejects.toBeInstanceOf(ForbiddenException);
    }
    expect(sessions.staffIsSuperAdmin).not.toHaveBeenCalled();
  });

  it('an allowed request is counted as a write', async () => {
    const { call, sessions } = build(true);
    await call(true, 'POST', '/store/team/invitations/inv-1/revoke');
    expect(sessions.noteRequest).toHaveBeenCalledWith('sess-1', true);
  });
});

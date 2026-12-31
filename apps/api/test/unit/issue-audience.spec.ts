import { SystemIssueKind } from '@skydrop/db';
import { ForbiddenException } from '@nestjs/common';
import { issueAudience } from '../../src/modules/system-issues/services/issue-audience';
import { AdminSystemIssueController } from '../../src/modules/system-issues/controllers/admin-system-issue.controller';
import { ALL_PERMISSION_KEYS } from '../../src/common/auth/permissions';

/**
 * The board split by who acts (owner, 2026-12-03): "Needs a person"
 * (operations, money included) and "System issues" (code and
 * configuration), each behind its own keys.
 */
describe('issueAudience — which list an issue is on', () => {
  it.each([
    // What the board held when it was split: 54 of these.
    [SystemIssueKind.INTEGRATION, 'OrderAttentionService', 'rto-unreceived:x', 'OPERATIONS'],
    // Money is operations — the owner's call.
    [SystemIssueKind.MONEY, 'CourierWalletReconcileService', 'k', 'OPERATIONS'],
    [SystemIssueKind.MONEY, 'DelhiveryInvoiceCheckService', 'k', 'OPERATIONS'],
    [SystemIssueKind.WAREHOUSE_SCAN, 'handover', 'k', 'OPERATIONS'],
    [SystemIssueKind.LIVE_WAYBILL, 'OrderAttentionService', 'k', 'OPERATIONS'],
    [SystemIssueKind.INTEGRATION, 'courier-pickup.auto', 'k', 'OPERATIONS'],
    [SystemIssueKind.INTEGRATION, 'courier-pickup.unpacked', 'k', 'OPERATIONS'],
    [SystemIssueKind.INTEGRATION, 'courier-pickup.parcels', 'k', 'OPERATIONS'],
    [SystemIssueKind.INTEGRATION, 'AwbWalletRedriveService', 'k', 'OPERATIONS'],
    [SystemIssueKind.TRACKING_STALLED, 'CourierCatchUpBackfillService', 'k', 'OPERATIONS'],
    [SystemIssueKind.INTEGRATION, 'CourierEscalationWatchService', 'k', 'OPERATIONS'],
    [SystemIssueKind.OTHER, 'warehouse-rto.receive', 'k', 'OPERATIONS'],
    [SystemIssueKind.TRACKING_STALLED, 'OrderAttentionService', 'k', 'OPERATIONS'],
    // What only code or configuration fixes.
    [SystemIssueKind.COURIER_COST_SYNC, 'WalletSyncService', 'k', 'SYSTEM'],
    [SystemIssueKind.COURIER_PORTAL_CHALLENGE, 'PortalSessionService', 'k', 'SYSTEM'],
    [SystemIssueKind.API_ERROR, 'GET /admin/x', 'k', 'SYSTEM'],
    [SystemIssueKind.INTEGRATION, 'tracking-poll', 'worker:tracking-poll', 'SYSTEM'],
    [SystemIssueKind.INTEGRATION, 'EmailDispatchService', 'k', 'SYSTEM'],
    [SystemIssueKind.TRACKING_STALLED, 'tracking-recovery', 'k', 'SYSTEM'],
    [SystemIssueKind.OTHER, 'backup-watch', 'k', 'SYSTEM'],
    // Raised by an operations sweep, but a job that did not finish.
    [SystemIssueKind.INTEGRATION, 'OrderAttentionService', 'webhooks-unprocessed', 'SYSTEM'],
    // The same fact the sweep files for the floor, raised the moment a
    // post-commit hook failed: a code path.
    [SystemIssueKind.INTEGRATION, 'OrderPostCommitHooksService', 'k', 'SYSTEM'],
  ] as const)('%s from %s (%s) → %s', (kind, source, key, want) => {
    expect(issueAudience(kind, source, key)).toBe(want);
  });

  it('a raiser nobody named falls to SYSTEM, never to the floor', () => {
    expect(issueAudience(SystemIssueKind.INTEGRATION, 'SomeNewWorker', 'k')).toBe('SYSTEM');
    expect(issueAudience(SystemIssueKind.OTHER, 'something-new', 'k')).toBe('SYSTEM');
  });

  it('every kind lands on a list', () => {
    for (const kind of Object.values(SystemIssueKind)) {
      expect(['OPERATIONS', 'SYSTEM']).toContain(issueAudience(kind, 'x', 'k'));
    }
  });

  it('the four keys exist in the catalogue', () => {
    for (const k of [
      'issues.operations.view',
      'issues.operations.resolve',
      'issues.system.view',
      'issues.system.resolve',
    ]) {
      expect(ALL_PERMISSION_KEYS).toContain(k);
    }
  });
});

describe('the controller checks the key of THE ISSUE’S list, not just any', () => {
  const OPS = { id: 'ops-1', audience: 'OPERATIONS' as const };
  const SYS = { id: 'sys-1', audience: 'SYSTEM' as const };

  function make(permissions: string[]) {
    const svc = {
      list: jest.fn(async (o: { audience?: string }) =>
        [OPS, SYS].filter((r) => o.audience === undefined || r.audience === o.audience),
      ),
      audienceOf: jest.fn(async (id: string) =>
        id === OPS.id ? 'OPERATIONS' : id === SYS.id ? 'SYSTEM' : null,
      ),
      acknowledge: jest.fn(async () => ({ acknowledgedAt: new Date() })),
      resolve: jest.fn(async () => ({ resolvedAt: new Date() })),
    };
    const ctl = new AdminSystemIssueController(svc as never, {} as never, {} as never);
    const staff = { id: 's', roleNames: ['Floor'], permissions } as never;
    return { ctl, svc, staff };
  }

  it('one list, asked for by someone who holds only the other, is refused', async () => {
    const { ctl, staff } = make(['issues.operations.view']);
    await expect(ctl.list(staff, undefined, 'SYSTEM')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(ctl.list(staff, undefined, 'OPERATIONS')).resolves.toEqual([OPS]);
  });

  it('no list named: only the rows of lists the caller may see', async () => {
    const { ctl, staff } = make(['issues.system.view']);
    await expect(ctl.list(staff, undefined, undefined)).resolves.toEqual([SYS]);
  });

  it('closing an operations issue needs the operations key — an id is not a permission', async () => {
    const { ctl, svc, staff } = make(['issues.system.resolve']);
    await expect(ctl.resolve(OPS.id, { note: 'done it' }, staff)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(svc.resolve).not.toHaveBeenCalled();
    await ctl.resolve(SYS.id, { note: 'done it' }, staff);
    expect(svc.resolve).toHaveBeenCalledWith(SYS.id, 's', 'done it');
  });

  it('marking as looked-at needs that list’s view key', async () => {
    const { ctl, svc, staff } = make(['issues.operations.view']);
    await ctl.acknowledge(OPS.id, staff);
    await expect(ctl.acknowledge(SYS.id, staff)).rejects.toBeInstanceOf(ForbiddenException);
    expect(svc.acknowledge).toHaveBeenCalledTimes(1);
  });
});

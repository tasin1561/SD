import { NotFoundException } from '@nestjs/common';
import { AdminSellerService } from '../../src/modules/admin-seller/services/admin-seller.service';
import type { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import type { AuditLogService } from '../../src/modules/auth-common/services/audit-log.service';

function make(seller: { id: string; isTest: boolean; companyName: string } | null) {
  const findMany = jest.fn(async () => []);
  const count = jest.fn(async () => 0);
  const update = jest.fn(async () => ({}));
  const prisma = {
    client: {
      seller: { findMany, count, update, findFirst: jest.fn(async () => seller) },
      sellerOnboardingProgress: { findMany: jest.fn(async () => []) },
    },
  };
  const audit = { log: jest.fn(async () => 'a') };
  const svc = new AdminSellerService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditLogService,
    {} as never,
    {} as never,
    {} as never,
  );
  return { svc, findMany, count, update, audit };
}

describe('Test clients (owner, 2026-12-30)', () => {
  it('the client list hides test clients by default', async () => {
    const { svc, findMany, count } = make(null);
    await svc.list({});
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ isTest: false }) }),
    );
    expect(count).toHaveBeenCalledWith({ where: expect.objectContaining({ isTest: false }) });
  });

  it('includeTest shows them', async () => {
    const { svc, findMany } = make(null);
    await svc.list({ includeTest: true });
    const where = (findMany.mock.calls[0] as unknown as [{ where: object }])[0].where;
    expect(where).not.toHaveProperty('isTest');
  });

  it('marking writes the flag and an audit row; the same value again is a no-op', async () => {
    const { svc, update, audit } = make({ id: 's1', isTest: false, companyName: 'Menev Store' });
    await expect(svc.updateTestFlag('s1', true, 'staff1')).resolves.toEqual({
      sellerId: 's1',
      isTest: true,
    });
    expect(update).toHaveBeenCalledWith({ where: { id: 's1' }, data: { isTest: true } });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'staff.seller.marked_test' }),
    );

    const again = make({ id: 's1', isTest: true, companyName: 'Menev Store' });
    await again.svc.updateTestFlag('s1', true, 'staff1');
    expect(again.update).not.toHaveBeenCalled();
  });

  it('an unknown client is a 404', async () => {
    const { svc } = make(null);
    await expect(svc.updateTestFlag('nope', true, 'staff1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

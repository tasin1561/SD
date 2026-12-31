import { SystemIssueService } from '../../src/modules/system-issues/services/system-issue.service';

/** A person closed it and nothing changed: the nightly check leaves it closed. */
function make(last: Record<string, unknown> | null) {
  const create = jest.fn(async () => ({ id: 'new' }));
  const svc = new SystemIssueService(
    {
      client: {
        systemIssue: {
          updateMany: jest.fn(async () => ({ count: 0 })),
          findFirst: jest.fn(async () => last),
          create,
        },
      },
    } as never,
    { notify: jest.fn(async () => undefined) } as never,
  );
  return { svc, create };
}

const input = {
  kind: 'MONEY',
  severity: 'MEDIUM',
  title: 'Invoice X differs',
  detail: '1 waybill, 52.57',
  source: 'test',
  dedupeKey: 'delhivery-invoice:a:X',
} as const;
const closed = {
  id: 'old',
  title: input.title,
  detail: input.detail,
  resolvedByStaffId: 'st-1',
  lastSeenAt: new Date(),
};

describe('an issue closed by hand', () => {
  it('stays closed while the finding is the same', async () => {
    const t = make(closed);
    await expect(t.svc.raise({ ...input, staysClosedByHand: true })).resolves.toEqual({
      id: 'old',
      isNew: false,
    });
    expect(t.create).not.toHaveBeenCalled();
  });

  it('force closed stays closed whatever raised it, except a scan hold', async () => {
    const t = make({ ...closed, metadata: { forceClosed: true } });
    await t.svc.raise(input);
    expect(t.create).not.toHaveBeenCalled();
    await t.svc.raise({ ...input, kind: 'WAREHOUSE_SCAN' });
    expect(t.create).toHaveBeenCalledTimes(1);
  });

  it('force closed: the problem starting again after it stopped is a new issue', async () => {
    const t = make({
      ...closed,
      metadata: { forceClosed: true },
      lastSeenAt: new Date(Date.now() - 5 * 24 * 3_600_000),
    });
    await t.svc.raise(input);
    expect(t.create).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a figure changed', { ...closed, detail: '2 waybills, 99.00' }, true],
    ['the system closed it, not a person', { ...closed, resolvedByStaffId: null }, true],
    ['it was never closed', null, true],
    ['the raiser did not ask for this', { ...closed, metadata: null }, false],
  ])('opens when %s', async (_why, last, asked) => {
    const t = make(last);
    await t.svc.raise({ ...input, ...(asked ? { staysClosedByHand: true } : {}) });
    expect(t.create).toHaveBeenCalledTimes(1);
  });
});

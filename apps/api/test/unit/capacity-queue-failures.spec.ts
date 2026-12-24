import { CapacityService } from '../../src/modules/system-capacity/services/capacity.service';

interface Metric {
  key: string;
  current: number;
  status: string;
  detail?: string;
}

function makeService(failed: Record<string, Array<number>>, waiting: Record<string, number> = {}) {
  const now = Date.now();
  const client = {
    keys: jest.fn(async (pattern: string) =>
      pattern.endsWith(':failed')
        ? Object.keys(failed).map((q) => `bull:${q}:failed`)
        : Object.keys(waiting).map((q) => `bull:${q}:wait`),
    ),
    llen: jest.fn(async (k: string) => waiting[k.replace(/^bull:|:wait$/g, '')] ?? 0),
    zcard: jest.fn(async (k: string) => failed[k.replace(/^bull:|:failed$/g, '')]!.length),
    zcount: jest.fn(
      async (k: string, min: number) =>
        failed[k.replace(/^bull:|:failed$/g, '')]!.filter((t) => t >= min).length,
    ),
  };
  const svc = new CapacityService(
    {} as never,
    { client } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  const run = async (): Promise<Metric[]> =>
    (svc as unknown as { queueDepth(): Promise<Metric[]> }).queueDepth();
  return { run, now };
}

describe('Background jobs failed, last 24 hours', () => {
  const hour = 60 * 60 * 1000;

  it('splits kept failures into the last 24 hours, by queue, busiest first', async () => {
    const now = Date.now();
    const { run } = makeService({
      notifications: [now - 2 * hour, now - 30 * hour, now - 40 * hour],
      'courier-tracking': [now - hour, now - 3 * hour, now - 5 * hour],
    });
    const m = (await run()).find((x) => x.key === 'queue_failed_day')!;
    expect(m.current).toBe(4);
    expect(m.status).toBe('WATCH');
    expect(m.detail).toContain('6 kept in all, 4 in the last 24 h');
    expect(m.detail!.indexOf('courier-tracking 3/3')).toBeLessThan(
      m.detail!.indexOf('notifications 1/3'),
    );
  });

  it('is healthy when only old failures are kept', async () => {
    const now = Date.now();
    const { run } = makeService({ notifications: [now - 50 * hour] });
    const m = (await run()).find((x) => x.key === 'queue_failed_day')!;
    expect(m.current).toBe(0);
    expect(m.status).toBe('OK');
  });
});

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  IssueAutoCloseService,
  QUIET_AFTER_MS,
} from '../../src/modules/order-attention/services/issue-auto-close.service';

/** An issue leaves the board when its problem is solved, and only then. */
type Row = Record<string, unknown>;

function make(open: string[], tables: Record<string, Row[]> = {}, failing: string[] = []) {
  const closed: Record<string, string> = {};
  const table = (name: string) => ({
    findMany: async () => {
      if (failing.includes(name)) throw new Error('db');
      return tables[name] ?? [];
    },
  });
  const names = ['shipment', 'order', 'ticket', 'systemIssue', 'withdrawalRequest'];
  names.push('orderDeliveryActionRequest', 'sellerWalletEntry');
  const svc = new IssueAutoCloseService(
    { client: Object.fromEntries(names.map((n) => [n, table(n)])) } as never,
    {
      openDedupeKeys: async (p: string) => open.filter((k) => k.startsWith(p)),
      resolveByKey: async (k: string, note: string) => {
        closed[k] = note;
        return 1;
      },
    } as never,
  );
  return { svc, closed };
}

const parcel = (id: string, over: Row = {}): Row => ({
  id,
  status: 'RTO_DELIVERED',
  rtoReceivedAt: null,
  deletedAt: null,
  supersededAt: null,
  orderShipments: [{ order: { orderNumber: 'SD-2026-26-000001' } }],
  ...over,
});

describe('IssueAutoCloseService', () => {
  it('closes a return that was received, moved on or replaced; keeps one still at the door', async () => {
    const ids = ['got', 'moved', 'gone', 'test', 'door'];
    const t = make(
      ids.map((i) => `rto-unreceived:${i}`),
      {
        shipment: [
          parcel('got', { rtoReceivedAt: new Date() }),
          parcel('moved', { status: 'RTO_IN_TRANSIT' }),
          parcel('gone', { supersededAt: new Date() }),
          parcel('test', { orderShipments: [{ order: { orderNumber: 'SD-TEST-1' } }] }),
          parcel('door'),
        ],
      },
    );
    await t.svc.sweep();
    expect(Object.keys(t.closed).sort()).toEqual(
      ['got', 'moved', 'gone', 'test'].map((i) => `rto-unreceived:${i}`).sort(),
    );
  });

  it('a parcel it cannot find stays on the board', async () => {
    const t = make(['rto-unreceived:unknown', 'courier-catch-up:o1']);
    await t.svc.sweep();
    expect(t.closed).toEqual({});
  });

  it('lets go of a twice-scanned box once the courier delivered it', async () => {
    const t = make(['duplicate-scan:HANDOVER:s1'], {
      shipment: [parcel('s1', { status: 'DELIVERED' })],
    });
    await t.svc.sweep();
    expect(t.closed['duplicate-scan:HANDOVER:s1']).toMatch(/delivered/);
  });

  it("closes last month's budget alert, not this month's", async () => {
    const t = make(['assistant-budget:2026-11:80', 'assistant-budget:2026-12:80']);
    await t.svc.sweep(new Date('2026-12-31T10:00:00Z'));
    expect(Object.keys(t.closed)).toEqual(['assistant-budget:2026-11:80']);
  });

  it('one check failing does not stop the others', async () => {
    const t = make(['rto-unreceived:s1', 'courier-catch-up:o1'], { order: [{ id: 'o1' }] }, [
      'shipment',
    ]);
    await t.svc.sweep();
    expect(Object.keys(t.closed)).toEqual(['courier-catch-up:o1']);
  });
});

/**
 * Raised here and closed by a person ON PURPOSE. Adding a line is saying
 * no code can tell when it is solved; otherwise give it a closer.
 */
const A_PERSON_DECIDES = [
  'job-failed:', // the work did not happen; a later run closes a scheduled one
  'wallet-txn-mutated:', // the courier rewrote history: a question to put to them
  'wallet-txn-missing:', // same
  'delivered-without-carriage:', // money withheld until somebody finds proof
  'reseller-credit-not-rewritable:', // settled by hand on /wallet-transfers
  'assistant-monitor-safety:', // somebody has to read the conversation
];

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === 'generated' ? [] : sources(p);
    return p.endsWith('.ts') ? [readFileSync(p, 'utf8')] : [];
  });
}

describe('every issue that is raised has a way to close', () => {
  it('no raiser with an inline key is left without a closer', () => {
    const files = sources(join(__dirname, '../../src/modules'));
    const raised = new Set<string>();
    for (const s of files)
      for (const m of s.matchAll(/dedupeKey: [`']([a-z-]+:)/g)) raised.add(m[1] ?? '');
    // The key somewhere other than the raise itself: a resolve or a check.
    const elsewhere = files.map((s) => s.replace(/dedupeKey: [`'][^`']*[`']/g, '')).join('\n');
    const orphans = [...raised].filter(
      (k) => !A_PERSON_DECIDES.includes(k) && !(k in QUIET_AFTER_MS) && !elsewhere.includes(k),
    );
    expect(raised.size).toBeGreaterThan(20);
    expect(orphans).toEqual([]);
  });
});

import { OrderStatus } from '@skydrop/db';
import { NsaCourierService } from '../../src/modules/order-attention/services/nsa-courier.service';

const MSG = 'Where is this parcel, please?';

function make(
  opts: {
    order?: Record<string, unknown> | null;
    existing?: { id: string; ticketNumber: string } | null;
  } = {},
) {
  const order =
    opts.order === null
      ? null
      : {
          id: 'o1',
          sellerId: 'sel-1',
          status: OrderStatus.OUT_FOR_DELIVERY,
          nsaNote: null,
          orderShipments: [{ shipment: { id: 's1', awbNumber: 'AWB1', courierCode: 'delhivery' } }],
          ...opts.order,
        };
  const tx = {
    $executeRaw: jest.fn(async () => 1),
    $queryRaw: jest.fn(async () => []),
    ticket: { findFirst: jest.fn(async () => opts.existing ?? null) },
  };
  const client = {
    order: {
      findFirst: jest.fn(async () => order),
      findMany: jest.fn(async () => [{ id: 'o1', nsaAcknowledgedByStaffId: 'st1' }]),
    },
    ticket: {
      findMany: jest.fn(async () => [{ id: 't1', ticketNumber: 'TK-1', orderId: 'o1' }]),
      findUniqueOrThrow: jest.fn(async () => ({ handling: 'MANUAL' })),
    },
    staffUser: { findMany: jest.fn(async () => [{ id: 'st1', email: 'ops@example.test' }]) },
    $transaction: jest.fn(async (fn: (t: unknown) => unknown) => fn(tx)),
  };
  const attention = {
    list: jest.fn(async () => [{ orderId: 'o1' }, { orderId: 'o2' }]),
    acknowledge: jest.fn(async () => ({})),
  };
  const tickets = {
    openOrFind: jest.fn(async () => ({
      created: true,
      ticket: { id: 't1', ticketNumber: 'TK-1' },
    })),
  };
  const escalation = { escalate: jest.fn(async () => undefined) };
  const svc = new NsaCourierService(
    { client } as never,
    attention as never,
    tickets as never,
    escalation as never,
  );
  return { svc, attention, tickets, escalation };
}

describe('NsaCourierService', () => {
  it('opens one ticket, takes it to the courier as staff, and records who asked', async () => {
    const { svc, attention, escalation } = make();
    const r = await svc.ask('o1', 'st1', MSG);
    expect(r).toEqual({ created: true, ticket: { id: 't1', number: 'TK-1' }, handling: 'MANUAL' });
    expect(escalation.escalate).toHaveBeenCalledWith({
      ticketId: 't1',
      sellerId: 'sel-1',
      staffId: 'st1',
      description: MSG,
    });
    expect(attention.acknowledge).toHaveBeenCalledWith('o1', 'st1', 'Asked the courier (TK-1)');
  });

  it('returns the open ticket rather than asking the courier twice', async () => {
    const { svc, tickets, escalation } = make({ existing: { id: 't0', ticketNumber: 'TK-0' } });
    const r = await svc.ask('o1', 'st1', MSG);
    expect(r.created).toBe(false);
    expect(r.ticket.number).toBe('TK-0');
    expect(tickets.openOrFind).not.toHaveBeenCalled();
    expect(escalation.escalate).not.toHaveBeenCalled();
  });

  it('keeps a note somebody already wrote', async () => {
    const { svc, attention } = make({ order: { nsaNote: 'Customer still wants it' } });
    await svc.ask('o1', 'st1', MSG);
    expect(attention.acknowledge).toHaveBeenCalledWith('o1', 'st1', null);
  });

  it.each([
    ['not flagged any more', null],
    ['already delivered', { status: OrderStatus.DELIVERED }],
    ['without a waybill', { orderShipments: [] }],
  ])('refuses a parcel %s and opens nothing', async (_n, order) => {
    const { svc, tickets } = make({ order });
    await expect(svc.ask('o1', 'st1', MSG)).rejects.toThrow();
    expect(tickets.openOrFind).not.toHaveBeenCalled();
  });

  it('adds who is on it and the open ticket to the staff list only', async () => {
    const { svc } = make();
    const [a, b] = await svc.list();
    expect(a).toMatchObject({
      acknowledgedBy: 'ops@example.test',
      courierTicket: { id: 't1', number: 'TK-1' },
    });
    expect(b).toMatchObject({ acknowledgedBy: null, courierTicket: null });
  });
});

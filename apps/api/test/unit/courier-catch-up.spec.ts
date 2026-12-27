import { ConflictException } from '@nestjs/common';
import { OrderStatus, ShipmentStatus } from '@skydrop/db';
import { catchUpSteps } from '../../src/modules/courier-catch-up/catch-up-steps';
import { CourierCatchUpService } from '../../src/modules/courier-catch-up/services/courier-catch-up.service';
import { TrackingStatusMappingService } from '../../src/modules/tracking-events/services/tracking-status-mapping.service';
import type { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import type { OrderWriteService } from '../../src/modules/order/services/order-write.service';
import type { AuditLogService } from '../../src/modules/auth-common/services/audit-log.service';
import type { SystemIssueService } from '../../src/modules/system-issues/services/system-issue.service';

const mapping = new TrackingStatusMappingService();

function stepsFor(current: OrderStatus, scan: ShipmentStatus): OrderStatus[] | null {
  const d = mapping.mapScan(scan);
  if (d.kind !== 'TRANSITION' && d.kind !== 'DELIVERY_ATTEMPT') throw new Error('not a move');
  return catchUpSteps(current, d.targetOrderStatus, d.allowedFromOrderStatuses);
}

describe('catchUpSteps — the steps a courier scan skipped', () => {
  it('collected before handover, scanned in transit: pack, then dispatch', () => {
    expect(stepsFor(OrderStatus.PICKED, ShipmentStatus.IN_TRANSIT)).toEqual([
      OrderStatus.PACKED,
      OrderStatus.DISPATCHED,
    ]);
  });

  it('collected before handover, already delivered: every step to out-for-delivery', () => {
    expect(stepsFor(OrderStatus.PICKED, ShipmentStatus.DELIVERED)).toEqual([
      OrderStatus.PACKED,
      OrderStatus.DISPATCHED,
      OrderStatus.IN_TRANSIT,
      OrderStatus.OUT_FOR_DELIVERY,
    ]);
  });

  it('packed but never handed over, now coming back: dispatch only', () => {
    expect(stepsFor(OrderStatus.PACKED, ShipmentStatus.RTO_IN_TRANSIT)).toEqual([
      OrderStatus.DISPATCHED,
    ]);
    expect(stepsFor(OrderStatus.PENDING_DISPATCH, ShipmentStatus.LOST)).toEqual([
      OrderStatus.DISPATCHED,
    ]);
  });

  it('dispatched with the road scans missed, delivered: in transit and out for delivery', () => {
    expect(stepsFor(OrderStatus.DISPATCHED, ShipmentStatus.DELIVERED)).toEqual([
      OrderStatus.IN_TRANSIT,
      OrderStatus.OUT_FOR_DELIVERY,
    ]);
    expect(stepsFor(OrderStatus.DISPATCHED, ShipmentStatus.DELIVERY_ATTEMPTED)).toEqual([
      OrderStatus.IN_TRANSIT,
    ]);
    expect(stepsFor(OrderStatus.DELIVERY_FAILED, ShipmentStatus.DELIVERED)).toEqual([
      OrderStatus.OUT_FOR_DELIVERY,
    ]);
  });

  it('nothing to walk when the scan already lands from here', () => {
    expect(stepsFor(OrderStatus.DISPATCHED, ShipmentStatus.IN_TRANSIT)).toEqual([]);
    expect(stepsFor(OrderStatus.OUT_FOR_DELIVERY, ShipmentStatus.DELIVERED)).toEqual([]);
  });

  it('no path for an order not picked yet, cancelled, or past the scan', () => {
    expect(stepsFor(OrderStatus.PENDING_PICK, ShipmentStatus.DELIVERED)).toBeNull();
    expect(stepsFor(OrderStatus.CONFIRMED, ShipmentStatus.IN_TRANSIT)).toBeNull();
    expect(stepsFor(OrderStatus.CANCELLED, ShipmentStatus.DELIVERED)).toBeNull();
    // A stale backward scan never walks an order backwards.
    expect(stepsFor(OrderStatus.DELIVERED, ShipmentStatus.IN_TRANSIT)).toBeNull();
    expect(stepsFor(OrderStatus.OUT_FOR_DELIVERY, ShipmentStatus.IN_TRANSIT)).toBeNull();
  });
});

function makeService(opts: {
  enabled?: boolean;
  pickedUnits?: number;
  failOn?: OrderStatus;
  conflictOn?: OrderStatus;
}) {
  let status: OrderStatus = OrderStatus.PICKED;
  const transitions: Array<{ to: OrderStatus; expectedFrom?: OrderStatus }> = [];
  const shipmentUpdates: unknown[] = [];
  const prisma = {
    client: {
      systemSetting: {
        findUnique: jest.fn(async () => ({ valueBoolean: opts.enabled ?? true })),
      },
      stockUnit: { count: jest.fn(async () => opts.pickedUnits ?? 0) },
      order: {
        findUnique: jest.fn(async () => ({ status, orderNumber: 'SD-1' })),
      },
      shipment: {
        update: jest.fn(async (a: unknown) => {
          shipmentUpdates.push(a);
          return {};
        }),
        updateMany: jest.fn(async (a: unknown) => {
          shipmentUpdates.push(a);
          return { count: 1 };
        }),
      },
    },
  };
  const orderWrite = {
    transitionStatus: jest.fn(async (i: { to: OrderStatus; expectedFrom?: OrderStatus }) => {
      if (i.to === opts.failOn) throw new Error('reservation missing');
      if (i.to === opts.conflictOn) throw new ConflictException({ code: 'STALE' });
      transitions.push(i);
      status = i.to;
      return { status: i.to };
    }),
  };
  const audit = { log: jest.fn(async () => 'a') };
  const issues = { raise: jest.fn(async () => ({ id: 'i', isNew: true })) };
  const svc = new CourierCatchUpService(
    prisma as unknown as PrismaService,
    orderWrite as unknown as OrderWriteService,
    audit as unknown as AuditLogService,
    issues as unknown as SystemIssueService,
  );
  return { svc, transitions, shipmentUpdates, issues, audit };
}

const input = (scan: ShipmentStatus) => ({
  orderId: 'o1',
  shipmentId: 's1',
  current: OrderStatus.PICKED,
  decision: mapping.mapScan(scan),
  scanAt: new Date('2026-12-15T10:00:00Z'),
  via: 'delhivery poll',
});

describe('CourierCatchUpService.bringForward', () => {
  it('walks PICKED → PACKED → DISPATCHED, each guarded, and marks the shipment as with the courier', async () => {
    const { svc, transitions, shipmentUpdates, audit } = makeService({});
    const at = await svc.bringForward(input(ShipmentStatus.IN_TRANSIT));
    expect(at).toBe(OrderStatus.DISPATCHED);
    expect(transitions).toEqual([
      expect.objectContaining({ to: OrderStatus.PACKED, expectedFrom: OrderStatus.PICKED }),
      expect.objectContaining({ to: OrderStatus.DISPATCHED, expectedFrom: OrderStatus.PACKED }),
    ]);
    expect(shipmentUpdates).toContainEqual(
      expect.objectContaining({ data: { status: ShipmentStatus.HANDED_TO_COURIER } }),
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'order.courier_catch_up' }),
    );
  });

  it('does nothing while the switch is off', async () => {
    const { svc, transitions } = makeService({ enabled: false });
    expect(await svc.bringForward(input(ShipmentStatus.DELIVERED))).toBe(OrderStatus.PICKED);
    expect(transitions).toHaveLength(0);
  });

  it('force (the one-off run) ignores the switch', async () => {
    const { svc, transitions } = makeService({ enabled: false });
    await svc.bringForward(input(ShipmentStatus.IN_TRANSIT), { force: true });
    expect(transitions).toHaveLength(2);
  });

  it('a parcel with serial-numbered units is left for the pack bench, with an issue', async () => {
    const { svc, transitions, issues } = makeService({ pickedUnits: 2 });
    expect(await svc.bringForward(input(ShipmentStatus.IN_TRANSIT))).toBe(OrderStatus.PICKED);
    expect(transitions).toHaveLength(0);
    expect(issues.raise).toHaveBeenCalledWith(
      expect.objectContaining({ dedupeKey: 'courier-catch-up:o1' }),
    );
  });

  it('a failure part-way stops there, returns the real status and raises an issue — never throws', async () => {
    const { svc, issues } = makeService({ failOn: OrderStatus.DISPATCHED });
    expect(await svc.bringForward(input(ShipmentStatus.IN_TRANSIT))).toBe(OrderStatus.PACKED);
    expect(issues.raise).toHaveBeenCalled();
  });

  it('a race (409) returns the real status quietly', async () => {
    const { svc, issues } = makeService({ conflictOn: OrderStatus.PACKED });
    expect(await svc.bringForward(input(ShipmentStatus.IN_TRANSIT))).toBe(OrderStatus.PICKED);
    expect(issues.raise).not.toHaveBeenCalled();
  });

  it('informational scans never walk anything', async () => {
    const { svc, transitions } = makeService({});
    await svc.bringForward(input(ShipmentStatus.RTO_DELIVERED));
    expect(transitions).toHaveLength(0);
  });
});

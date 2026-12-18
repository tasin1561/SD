import { ActorType, ShipmentStatus } from '@skydrop/db';

import type { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import type { CourierOpsDispatchService } from '../../src/modules/courier-ops/services/courier-ops-dispatch.service';
import type { CourierShipmentActionService } from '../../src/modules/courier-ops/services/courier-shipment-action.service';
import {
  AUTO_CANCEL_BATCH,
  AUTO_CANCEL_GRACE_MS,
  AUTO_CANCEL_SETTING_KEY,
  NEVER_SCANNED,
  VoidedWaybillCancelService,
} from '../../src/modules/courier-ops/services/voided-waybill-cancel.service';

const NOW = new Date('2026-12-18T06:00:00Z');

function ship(id: string, over: Record<string, unknown> = {}) {
  return {
    id,
    awbNumber: `AWB-${id}`,
    courierCode: 'shiprocket',
    courierAccountId: 'acc-1',
    courierShipmentId: `sr-${id}`,
    pickedUpByCourierAt: null as Date | null,
    ...over,
  };
}

function makeSut(opts: {
  rows?: ReturnType<typeof ship>[];
  setting?: boolean | null;
  standing?: Record<string, string>;
  cancel?: (id: string) => Promise<{ success: boolean }>;
}) {
  const findMany = jest.fn(async (_args: unknown) => opts.rows ?? []);
  const prisma = {
    client: {
      shipment: { findMany },
      systemSetting: {
        findUnique: jest.fn(async ({ where }: { where: { key: string } }) =>
          where.key === AUTO_CANCEL_SETTING_KEY &&
          opts.setting !== undefined &&
          opts.setting !== null
            ? { valueBoolean: opts.setting }
            : null,
        ),
      },
    },
  } as unknown as PrismaService;
  const cancelWithCourier = jest.fn(
    async (_actor: unknown, id: string, _reason: string, _ctx: unknown) =>
      opts.cancel !== undefined ? opts.cancel(id) : { success: true },
  );
  const actions = { cancelWithCourier } as unknown as CourierShipmentActionService;
  const opsDispatch = {
    readParcelStatus: jest.fn(async (c: string, _a: string, sid: string) =>
      c === 'delhivery' ? null : { label: null, standing: opts.standing?.[sid] ?? 'BOOKABLE' },
    ),
  } as unknown as CourierOpsDispatchService;
  return {
    svc: new VoidedWaybillCancelService(prisma, actions, opsDispatch),
    findMany,
    cancelWithCourier,
  };
}

describe('VoidedWaybillCancelService', () => {
  it('cancels every live waybill on a voided shipment, as the runner', async () => {
    const { svc, cancelWithCourier } = makeSut({ rows: [ship('a'), ship('b')] });
    await expect(svc.sweep(NOW)).resolves.toEqual({
      enabled: true,
      cancelled: 2,
      failed: 0,
      skipped: 0,
    });
    expect(cancelWithCourier).toHaveBeenCalledTimes(2);
    const [actor, id] = cancelWithCourier.mock.calls[0] ?? [];
    expect(id).toBe('a');
    expect(actor).toMatchObject({ type: ActorType.SYSTEM, trigger: { kind: 'RUNNER' } });
  });

  it('selects only voided, un-cancelled, non-manual waybills past the grace period', async () => {
    const { svc, findMany } = makeSut({ rows: [] });
    await svc.sweep(NOW);
    const args = findMany.mock.calls[0]?.[0] as {
      where: Record<string, unknown>;
      take: number;
    };
    expect(args.where).toMatchObject({
      status: ShipmentStatus.CANCELLED,
      awbNumber: { not: null },
      isManualCourier: false,
      courierCancelledAt: null,
      OR: [
        { deletedAt: { lte: new Date(NOW.getTime() - AUTO_CANCEL_GRACE_MS) } },
        { deletedAt: null, updatedAt: { lte: new Date(NOW.getTime() - AUTO_CANCEL_GRACE_MS) } },
      ],
      ...NEVER_SCANNED,
    });
    expect(args.take).toBe(AUTO_CANCEL_BATCH);
  });

  it('leaves a parcel the courier says it already has for a person', async () => {
    const { svc, cancelWithCourier } = makeSut({
      rows: [ship('a'), ship('b')],
      standing: { 'sr-a': 'COLLECTED' },
    });
    const out = await svc.sweep(NOW);
    expect(out).toMatchObject({ cancelled: 1, skipped: 1 });
    expect(cancelWithCourier.mock.calls.map((c) => c[1])).toEqual(['b']);
  });

  it('leaves a parcel whose courier status cannot be read', async () => {
    const { svc, cancelWithCourier } = makeSut({
      rows: [ship('a'), ship('b', { courierShipmentId: null })],
      standing: { 'sr-a': 'UNKNOWN' },
    });
    await expect(svc.sweep(NOW)).resolves.toMatchObject({ cancelled: 0, skipped: 2 });
    expect(cancelWithCourier).not.toHaveBeenCalled();
  });

  it('cancels a parcel whose pickup failed at the courier (never collected)', async () => {
    const { svc } = makeSut({ rows: [ship('a')], standing: { 'sr-a': 'NEEDS_REBOOK' } });
    await expect(svc.sweep(NOW)).resolves.toMatchObject({ cancelled: 1 });
  });

  it('cancels a parcel handed over at our dock that the courier never collected', async () => {
    const { svc } = makeSut({
      rows: [ship('a', { pickedUpByCourierAt: new Date('2026-12-05T11:24:00Z') })],
      standing: { 'sr-a': 'NEEDS_REBOOK' },
    });
    await expect(svc.sweep(NOW)).resolves.toMatchObject({ cancelled: 1 });
  });

  it('for a courier without a status read, cancels only a parcel that never left our dock', async () => {
    const { svc, cancelWithCourier } = makeSut({
      rows: [
        ship('a', { courierCode: 'delhivery' }),
        ship('b', {
          courierCode: 'delhivery',
          pickedUpByCourierAt: new Date('2026-12-05T11:24:00Z'),
        }),
      ],
    });
    await expect(svc.sweep(NOW)).resolves.toMatchObject({ cancelled: 1, skipped: 1 });
    expect(cancelWithCourier.mock.calls.map((c) => c[1])).toEqual(['a']);
  });

  it('carries on past a refusal and counts it', async () => {
    const { svc } = makeSut({
      rows: [ship('a'), ship('b'), ship('c')],
      cancel: async (id) => {
        if (id === 'a') throw new Error('COURIER_STUBBED');
        return { success: id !== 'b' };
      },
    });
    await expect(svc.sweep(NOW)).resolves.toMatchObject({ cancelled: 1, failed: 2 });
  });

  it('does nothing at all when switched off', async () => {
    const { svc, findMany, cancelWithCourier } = makeSut({ rows: [ship('a')], setting: false });
    await expect(svc.sweep(NOW)).resolves.toMatchObject({ enabled: false, cancelled: 0 });
    expect(findMany).not.toHaveBeenCalled();
    expect(cancelWithCourier).not.toHaveBeenCalled();
  });

  it('is on when the setting row is absent', async () => {
    const { svc } = makeSut({ rows: [ship('a')], setting: null });
    await expect(svc.sweep(NOW)).resolves.toMatchObject({ enabled: true, cancelled: 1 });
  });
});

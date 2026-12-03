import { ConflictException } from '@nestjs/common';
import { ShipmentStatus } from '@skydrop/db';
import { runEach } from '../../src/common/bulk/bulk-runner.service';
import { WarehouseBulkOverrideService } from '../../src/modules/warehouse-bulk-override/services/warehouse-bulk-override.service';

/**
 * Owner, 2026-12-03: a super admin packs the selected parcels, and hands
 * over one courier's selected parcels, in one click. Each parcel runs the
 * single-parcel path; a refusal skips it and the rest carry on.
 */
function make(opts: { superAdmin?: boolean; shipments?: Record<string, unknown> } = {}) {
  const ship = (id: string) =>
    (opts.shipments ?? {})[id] ?? {
      awbNumber: `AWB-${id}`,
      courierCode: 'delhivery',
      status: ShipmentStatus.CREATED,
      packCompletedAt: new Date(),
    };
  const prisma = {
    client: {
      staffUser: {
        findFirst: jest.fn(async () => (opts.superAdmin === false ? null : { id: 's' })),
      },
      shipment: {
        findFirst: jest.fn(async ({ where }: { where: { id: string } }) => ship(where.id)),
      },
    },
  };
  const audit = { log: jest.fn(async () => 'a') };
  // The real loop, without Redis.
  const bulk = {
    run: jest.fn(
      async (
        input: { action: string; ids: string[] },
        each: (id: string) => Promise<string | void>,
      ) => {
        const results = await runEach(input.ids, each);
        return {
          action: input.action,
          results,
          done: results.filter((r) => r.outcome === 'DONE').length,
          skipped: results.filter((r) => r.outcome === 'SKIPPED').length,
          failed: results.filter((r) => r.outcome === 'FAILED').length,
          replayed: false,
        };
      },
    ),
  };
  const scanBlock = { assertParcelNotOnHold: jest.fn(async () => undefined) };
  const pack = { complete: jest.fn(async () => ({ alreadyComplete: false })) };
  const handoff = { recordHandoverScan: jest.fn(async () => ({})) };
  const svc = new WarehouseBulkOverrideService(
    prisma as never,
    audit as never,
    bulk as never,
    scanBlock as never,
    pack as never,
    handoff as never,
  );
  return { svc, audit, scanBlock, pack, handoff };
}

const KEY = 'click-0001';

describe('super-admin bulk pack', () => {
  it('force-completes each selected parcel with the reason, after its hold check', async () => {
    const { svc, pack, scanBlock, audit } = make();
    const r = await svc.bulkPack({
      staffId: 'st',
      shipmentIds: ['a', 'b'],
      reason: 'Bench down, parcels checked by hand',
      idempotencyKey: KEY,
    });
    expect(r).toMatchObject({ done: 2, skipped: 0, failed: 0 });
    expect(scanBlock.assertParcelNotOnHold).toHaveBeenCalledWith('a', 'PACK');
    expect(pack.complete).toHaveBeenCalledWith(
      'a',
      'st',
      undefined,
      undefined,
      expect.stringContaining('Bench down, parcels checked by hand'),
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'warehouse.bulk_pack', severity: 'HIGH' }),
    );
  });

  it('skips a refused parcel (held, serial, not picked) and packs the rest', async () => {
    const { svc, pack } = make();
    pack.complete.mockImplementationOnce(async () => {
      throw new ConflictException({ code: 'UNIT_SCAN_REQUIRED', message: 'serials' });
    });
    const r = await svc.bulkPack({
      staffId: 'st',
      shipmentIds: ['a', 'b'],
      reason: 'Bench down, parcels checked by hand',
      idempotencyKey: KEY,
    });
    expect(r.done).toBe(1);
    expect(r.results[0]).toMatchObject({
      shipmentId: 'a',
      outcome: 'SKIPPED',
      code: 'UNIT_SCAN_REQUIRED',
    });
  });

  it('refuses anyone who is not a super admin, before touching a parcel', async () => {
    const { svc, pack } = make({ superAdmin: false });
    await expect(
      svc.bulkPack({
        staffId: 'st',
        shipmentIds: ['a'],
        reason: 'x'.repeat(20),
        idempotencyKey: KEY,
      }),
    ).rejects.toMatchObject({ response: { code: 'SUPER_ADMIN_ONLY' } });
    expect(pack.complete).not.toHaveBeenCalled();
  });
});

describe('super-admin bulk handover', () => {
  const base = {
    awbNumber: 'AWB-1',
    courierCode: 'delhivery',
    status: ShipmentStatus.CREATED,
    packCompletedAt: new Date(),
  };

  it("runs the handover scan per parcel, skipping other couriers', unpacked and already-handed ones", async () => {
    const { svc, handoff } = make({
      shipments: {
        ok: base,
        sr: { ...base, courierCode: 'shiprocket' },
        unpacked: { ...base, packCompletedAt: null },
        gone: { ...base, status: ShipmentStatus.HANDED_TO_COURIER },
      },
    });
    const r = await svc.bulkHandover({
      staffId: 'st',
      courierCode: 'delhivery',
      shipmentIds: ['ok', 'sr', 'unpacked', 'gone'],
      idempotencyKey: KEY,
    });
    expect(r.done).toBe(1);
    expect(r.results.map((x) => x.code ?? 'DONE')).toEqual([
      'DONE',
      'COURIER_MISMATCH',
      'NOT_PACKED',
      'ALREADY_HANDED_OVER',
    ]);
    // An already-handed parcel never reaches the scan, so a re-click cannot
    // put it on hold as a duplicate box.
    expect(handoff.recordHandoverScan).toHaveBeenCalledTimes(1);
    expect(handoff.recordHandoverScan).toHaveBeenCalledWith('AWB-1', 'st', undefined);
  });

  it('refuses anyone who is not a super admin', async () => {
    const { svc, handoff } = make({ superAdmin: false });
    await expect(
      svc.bulkHandover({
        staffId: 'st',
        courierCode: 'delhivery',
        shipmentIds: ['a'],
        idempotencyKey: KEY,
      }),
    ).rejects.toMatchObject({ response: { code: 'SUPER_ADMIN_ONLY' } });
    expect(handoff.recordHandoverScan).not.toHaveBeenCalled();
  });
});

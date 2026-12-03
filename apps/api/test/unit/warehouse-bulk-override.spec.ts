import { ConflictException } from '@nestjs/common';
import { ShipmentStatus } from '@skydrop/db';
import { runEach } from '../../src/common/bulk/bulk-runner.service';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { WarehouseBulkOverrideService } from '../../src/modules/warehouse-bulk-override/services/warehouse-bulk-override.service';
import { WarehouseBulkPackDto } from '../../src/modules/warehouse-bulk-override/dto/warehouse-bulk-override.dto';

/**
 * Owner, 2026-12-03: a super admin packs the selected parcels, and hands
 * over one courier's selected parcels, in one click. Each parcel runs the
 * single-parcel path; a refusal skips it and the rest carry on.
 */
function make(
  opts: {
    superAdmin?: boolean;
    shipments?: Record<string, unknown>;
    replayed?: boolean;
    audited?: unknown;
    openBoxFor?: string;
  } = {},
) {
  const ship = (id: string) =>
    (opts.shipments ?? {})[id] ?? {
      awbNumber: `AWB-${id}`,
      courierCode: 'delhivery',
      status: ShipmentStatus.CREATED,
      packCompletedAt: new Date(),
    };
  const prisma = {
    client: {
      auditLog: { findFirst: jest.fn(async () => opts.audited ?? null) },
      packBox: {
        findFirst: jest.fn(async ({ where }: { where: { shipmentId: string } }) =>
          where.shipmentId === opts.openBoxFor ? { id: 'box-1' } : null,
        ),
      },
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
          replayed: opts.replayed ?? false,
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
      'WRONG_COURIER',
      'NOT_PACKED',
      'ALREADY_HANDED_OVER',
    ]);
    // An already-handed parcel never reaches the scan, so a re-click cannot
    // put it on hold as a duplicate box.
    expect(handoff.recordHandoverScan).toHaveBeenCalledTimes(1);
    expect(handoff.recordHandoverScan).toHaveBeenCalledWith('AWB-1', 'st', undefined, {
      alreadyHandedIsSkip: true,
    });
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

describe('bulk review fixes (2026-12-03)', () => {
  const REASON = 'Bench down, parcels checked by hand';

  it('an already-packed parcel is SKIPPED, so `done` counts only what this click packed', async () => {
    const { svc, pack } = make();
    pack.complete.mockImplementationOnce(async () => ({ alreadyComplete: true }));
    const r = await svc.bulkPack({
      staffId: 'st',
      shipmentIds: ['a', 'b'],
      reason: REASON,
      idempotencyKey: KEY,
    });
    expect(r.done).toBe(1);
    expect(r.results[0]).toMatchObject({ outcome: 'SKIPPED', code: 'ALREADY_PACKED' });
  });

  it('a replay writes the summary audit row when the first attempt never did', async () => {
    const { svc, audit } = make({ replayed: true, audited: null });
    await svc.bulkPack({ staffId: 'st', shipmentIds: ['a'], reason: REASON, idempotencyKey: KEY });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'warehouse.bulk_pack',
        metadata: expect.objectContaining({ idempotencyKey: KEY }),
      }),
    );
  });

  it('a replay does not write a second summary row when one exists', async () => {
    const { svc, audit } = make({ replayed: true, audited: { id: 'x' } });
    await svc.bulkPack({ staffId: 'st', shipmentIds: ['a'], reason: REASON, idempotencyKey: KEY });
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('the reason is trimmed before its 20-character minimum is checked', () => {
    const base = { shipmentIds: ['01a2122c-fdd2-7c09-b9e8-f0ae32107cda'], idempotencyKey: KEY };
    const padded = plainToInstance(WarehouseBulkPackDto, {
      ...base,
      reason: `${' '.repeat(20)}ok`,
    });
    expect(validateSync(padded).length).toBeGreaterThan(0);
    const real = plainToInstance(WarehouseBulkPackDto, { ...base, reason: `  ${REASON}  ` });
    expect(validateSync(real)).toHaveLength(0);
    expect(real.reason).toBe(REASON);
  });
});

describe('bulk pack never takes a parcel from a packer (cloud review, 2026-12-03)', () => {
  it('skips a parcel with a box OPEN at a bench, and packs the rest', async () => {
    const { svc, pack } = make({ openBoxFor: 'a' });
    const r = await svc.bulkPack({
      staffId: 'st',
      shipmentIds: ['a', 'b'],
      reason: 'Bench down, parcels checked by hand',
      idempotencyKey: KEY,
    });
    expect(r.results[0]).toMatchObject({
      shipmentId: 'a',
      outcome: 'SKIPPED',
      code: 'PACK_IN_PROGRESS',
    });
    expect(r.done).toBe(1);
    expect(pack.complete).toHaveBeenCalledTimes(1);
    expect(pack.complete).toHaveBeenCalledWith('b', 'st', undefined, undefined, expect.any(String));
  });
});

import { ActorType } from '@skydrop/db';
import { CourierOpsDispatchService } from '../../src/modules/courier-ops/services/courier-ops-dispatch.service';
import type { DelhiveryShipmentEditService } from '../../src/modules/courier-delhivery/services/delhivery-shipment-edit.service';
import type { DelhiveryEwaybillService } from '../../src/modules/courier-delhivery/services/delhivery-ewaybill.service';
import type { DelhiveryPickupService } from '../../src/modules/courier-delhivery/services/delhivery-pickup.service';
import type { DelhiveryWarehouseService } from '../../src/modules/courier-delhivery/services/delhivery-warehouse.service';
import type { ShiprocketClientService } from '../../src/modules/courier-shiprocket/services/shiprocket-client.service';

const ACTOR = { type: ActorType.SYSTEM };

function makeService(
  opts: {
    srPickup?: (id: string) => { ok: boolean; message: string | null };
    /** Shiprocket's own status per parcel; unset = unreadable (null). */
    srStatus?: Record<string, string>;
  } = {},
) {
  const dlCancel = jest.fn(async () => ({
    success: true,
    awbNumber: 'A',
    message: null,
    raw: null,
  }));
  const dlPickup = jest.fn(async () => ({
    success: true,
    pickupId: 'PU-1',
    message: null,
    raw: null,
  }));
  const dlWarehouse = jest.fn(async () => ({
    success: true,
    name: 'BLR',
    message: null,
    raw: null,
  }));
  const srCancel = jest.fn(async () => ({ ok: true, message: null }));
  const srPickup = jest.fn(async (id: string) =>
    opts.srPickup ? opts.srPickup(id) : { ok: true, message: null },
  );
  const srWarehouse = jest.fn(async () => ({ success: true, name: 'BLR', message: null }));
  const srStatus = jest.fn(async (id: string) => opts.srStatus?.[id] ?? null);

  const svc = new CourierOpsDispatchService(
    { cancel: dlCancel } as unknown as DelhiveryShipmentEditService,
    // The e-way bill leg: routed through the dispatcher since
    // 2026-09-19, so a Shiprocket parcel's number stops reaching
    // Delhivery's account under a waybill they never issued.
    { update: jest.fn() } as unknown as DelhiveryEwaybillService,
    { requestPickup: dlPickup } as unknown as DelhiveryPickupService,
    { register: dlWarehouse, update: dlWarehouse } as unknown as DelhiveryWarehouseService,
    {
      cancelShipment: srCancel,
      requestPickup: srPickup,
      fetchShipmentStatus: srStatus,
      registerPickupLocation: srWarehouse,
    } as unknown as ShiprocketClientService,
    { isStubMode: async () => false } as never,
    { isStubMode: async () => false } as never,
    { isProduction: false } as never,
  );
  return { svc, dlCancel, dlPickup, dlWarehouse, srCancel, srPickup, srWarehouse, srStatus };
}

function pickupInput(over: Record<string, unknown> = {}) {
  return {
    courierCode: 'delhivery',
    courierAccountId: null,
    pickupLocation: 'Bengaluru WH',
    pickupDate: '2026-09-01',
    pickupTime: '15:00:00',
    expectedPackageCount: 3,
    courierShipmentIds: [],
    ...over,
  } as Parameters<CourierOpsDispatchService['requestPickup']>[0];
}

describe('CourierOpsDispatchService', () => {
  it('cancels at whichever courier has the parcel', async () => {
    const { svc, dlCancel, srCancel } = makeService();

    await svc.cancel('delhivery', null, 'DLV1', ACTOR);
    expect(dlCancel).toHaveBeenCalledTimes(1);
    expect(srCancel).not.toHaveBeenCalled();

    await svc.cancel('shiprocket', 'sr-1', 'SR1', ACTOR);
    expect(srCancel).toHaveBeenCalledWith('SR1', 'sr-1');
  });

  it('refuses a Shiprocket cancel with no account rather than guessing one', async () => {
    const { svc, srCancel } = makeService();
    const r = await svc.cancel('shiprocket', null, 'SR1', ACTOR);
    expect(srCancel).not.toHaveBeenCalled();
    expect(r.success).toBe(false);
  });

  it('Delhivery pickup is ONE call for the location and day', async () => {
    const { svc, dlPickup } = makeService();
    const r = await svc.requestPickup(pickupInput(), ACTOR);

    expect(dlPickup).toHaveBeenCalledTimes(1);
    expect(r.pickupId).toBe('PU-1');
    // Their one request covers everything waiting there.
    expect(r.scheduled).toBe(3);
  });

  it('Shiprocket pickup is one call PER PARCEL, and counts them', async () => {
    const { svc, srPickup } = makeService();
    const r = await svc.requestPickup(
      pickupInput({
        courierCode: 'shiprocket',
        courierAccountId: 'sr-1',
        courierShipmentIds: ['1', '2', '3'],
      }),
      ACTOR,
    );

    expect(srPickup).toHaveBeenCalledTimes(3);
    expect(r.scheduled).toBe(3);
    expect(r.failed).toBe(0);
    // They have no per-location pickup id to record.
    expect(r.pickupId).toBeNull();
  });

  it('reports a PARTIAL Shiprocket pickup honestly instead of as a boolean', async () => {
    const { svc } = makeService({
      srPickup: (id) =>
        id === '2' ? { ok: false, message: 'already scheduled' } : { ok: true, message: null },
    });
    const r = await svc.requestPickup(
      pickupInput({
        courierCode: 'shiprocket',
        courierAccountId: 'sr-1',
        courierShipmentIds: ['1', '2', '3'],
      }),
      ACTOR,
    );

    // A van IS coming, which is what the pickup row records — but two
    // of three is a real state an operator has to be able to see, and
    // collapsing it to "success" would hide a parcel left behind.
    expect(r.success).toBe(true);
    expect(r.scheduled).toBe(2);
    expect(r.failed).toBe(1);
    expect(r.message).toContain('2 booked');
    expect(r.message).toContain('1 refused: already scheduled');
    expect(r.parcels?.find((p) => p.courierShipmentId === '2')?.outcome).toBe('REFUSED');
  });

  it('one parcel throwing does not lose the rest of the day’s collection', async () => {
    const { svc } = makeService({
      srPickup: (id) => {
        if (id === '1') throw new Error('shiprocket 500');
        return { ok: true, message: null };
      },
    });
    const r = await svc.requestPickup(
      pickupInput({
        courierCode: 'shiprocket',
        courierAccountId: 'sr-1',
        courierShipmentIds: ['1', '2'],
      }),
      ACTOR,
    );
    expect(r.scheduled).toBe(1);
    expect(r.failed).toBe(1);
  });

  // 2026-12-05: 9 of 11 parcels came back "Invalid Status for pickup
  // generation" because they already had a pickup, or a cancelled one.
  it('reads each parcel first and never re-asks one already booked, collected or cancelled', async () => {
    const { svc, srPickup } = makeService({
      srStatus: {
        '1': 'READY TO SHIP',
        '2': 'OUT FOR PICKUP',
        '3': 'PICKUP SCHEDULED',
        '4': 'PICKUP EXCEPTION',
        '5': 'CANCELED',
        '6': 'IN TRANSIT',
      },
    });
    const r = await svc.requestPickup(
      pickupInput({
        courierCode: 'shiprocket',
        courierAccountId: 'sr-1',
        courierShipmentIds: ['1', '2', '3', '4', '5', '6', '7'],
      }),
      ACTOR,
    );

    // Only the bookable one and the unreadable one (7) are asked for.
    expect(srPickup.mock.calls.map((c) => c[0])).toEqual(['1', '7']);
    expect(r.parcels?.map((p) => p.outcome)).toEqual([
      'BOOKED',
      'ALREADY_BOOKED',
      'ALREADY_BOOKED',
      'NEEDS_REBOOK',
      'NEEDS_REBOOK',
      'COLLECTED',
      'BOOKED',
    ]);
    expect(r.success).toBe(true);
    expect(r.scheduled).toBe(4);
    expect(r.failed).toBe(2);
    expect(r.message).toBe(
      '2 booked, 2 already had a pickup, 1 already collected, 2 cancelled at Shiprocket — rebook',
    );
  });

  it('a day where every parcel already has a pickup still counts as a van coming', async () => {
    const { svc, srPickup } = makeService({ srStatus: { '1': 'PICKUP SCHEDULED' } });
    const r = await svc.requestPickup(
      pickupInput({
        courierCode: 'shiprocket',
        courierAccountId: 'sr-1',
        courierShipmentIds: ['1'],
      }),
      ACTOR,
    );
    expect(srPickup).not.toHaveBeenCalled();
    expect(r.success).toBe(true);
  });

  it('registers a pickup location with the named courier', async () => {
    const { svc, dlWarehouse, srWarehouse } = makeService();
    const input = {
      courierAccountId: 'acc-1',
      name: 'Bengaluru WH',
      phone: '+919876543210',
      pin: '560001',
      address: '12 MG Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      email: 'wh@skydrop.global',
      returnAddress: '12 MG Road',
    };

    await svc.registerWarehouse({ ...input, courierCode: 'delhivery' }, ACTOR);
    expect(dlWarehouse).toHaveBeenCalledTimes(1);

    await svc.registerWarehouse({ ...input, courierCode: 'shiprocket' }, ACTOR);
    // Each courier keeps its own list and neither can see the other's,
    // so a building known to both must be registered with both.
    expect(srWarehouse).toHaveBeenCalledTimes(1);
  });

  it('a manual courier is refused with something an operator can act on', async () => {
    const { svc, dlCancel, srCancel } = makeService();
    const r = await svc.cancel('bluedart', null, 'BD1', ACTOR);
    expect(dlCancel).not.toHaveBeenCalled();
    expect(srCancel).not.toHaveBeenCalled();
    expect(r.message).toContain('by hand');
  });
});

describe('CourierOpsDispatchService — editing a live parcel', () => {
  function withEdit() {
    const dlEdit = jest.fn(async () => ({
      success: true,
      awbNumber: 'A',
      message: null,
      raw: null,
    }));
    const srEdit = jest.fn<
      Promise<{ ok: boolean; message: string | null }>,
      [{ courierOrderId: string }, string]
    >(async () => ({ ok: true, message: null }));
    const svc = new CourierOpsDispatchService(
      { cancel: jest.fn(), edit: dlEdit } as unknown as DelhiveryShipmentEditService,
      { update: jest.fn() } as unknown as DelhiveryEwaybillService,
      { requestPickup: jest.fn() } as unknown as DelhiveryPickupService,
      { register: jest.fn() } as unknown as DelhiveryWarehouseService,
      { editShipment: srEdit } as unknown as ShiprocketClientService,
      { isStubMode: async () => false } as never,
      { isStubMode: async () => false } as never,
      { isProduction: false } as never,
    );
    return { svc, dlEdit, srEdit };
  }

  const base = {
    courierAccountId: 'acc-1',
    courierShipmentId: '99887',
    // Shiprocket's address endpoint keys on their ORDER id — the parcel
    // id is refused as invalid, which is how that edit had never worked.
    courierOrderId: '1574853420',
    // ...and it validates the WHOLE shipping block, so the current
    // destination travels with the edit to merge over.
    currentDestination: {
      name: 'A Customer',
      addressLine1: '1 Old Street',
      addressLine2: 'Old landmark',
      city: 'Bengaluru',
      stateProvince: 'Karnataka',
      postalCode: '560001',
      phoneE164: '+919876543210',
      email: null,
    },
    awbNumber: 'AWB1',
    address: '14 MG Road, near the water tank',
  };

  it('edits at whichever courier has the parcel', async () => {
    const { svc, dlEdit, srEdit } = withEdit();

    await svc.edit({ ...base, courierCode: 'delhivery' }, ACTOR);
    expect(dlEdit).toHaveBeenCalledTimes(1);

    await svc.edit({ ...base, courierCode: 'shiprocket' }, ACTOR);
    expect(srEdit).toHaveBeenCalledTimes(1);
    // Their endpoint keys on THEIR ORDER id — not the AWB, and not the
    // parcel id, which they refuse as invalid.
    expect(srEdit.mock.calls[0]?.[0].courierOrderId).toBe('1574853420');
  });

  it('refuses a description-ONLY change on Shiprocket, without calling them', async () => {
    // Measured 2026-09-09: their update/adhoc answers
    // 400 "Order update not allowed" once a waybill exists, and our edit
    // path only ever runs on a parcel that has one. Calling to be told
    // that is a round trip to reach a known answer.
    const { svc, srEdit } = withEdit();
    // Built by OMITTING the consignee key rather than setting it to
    // undefined: `exactOptionalPropertyTypes` treats an explicit
    // undefined as a value, and "absent" is what this case is about.
    // `base` carries only `address`, so that is the one to drop.
    const { address: _a, ...withoutConsignee } = base;
    const r = await svc.edit(
      { ...withoutConsignee, courierCode: 'shiprocket', productsDesc: 'Two widgets' },
      ACTOR,
    );
    expect(srEdit).not.toHaveBeenCalled();
    expect(r.success).toBe(false);
    expect(r.message).toContain('product description');
  });

  it('still applies the consignee half when a description rides along', async () => {
    // The bug this replaces: refusing the WHOLE edit meant an operator
    // correcting a wrong flat number AND tidying the description lost
    // the flat number too — the part that would have worked.
    const { svc, srEdit } = withEdit();
    const r = await svc.edit(
      { ...base, courierCode: 'shiprocket', productsDesc: 'Two widgets' },
      ACTOR,
    );

    expect(srEdit).toHaveBeenCalledTimes(1);
    // And it SAYS what did not land, rather than reporting a clean success.
    expect(r.message).toContain('description was NOT');
  });

  it('refuses a Shiprocket edit with no ORDER id, without calling them', async () => {
    // The ORDER id is the gate, not the parcel id: their address
    // endpoint refuses a parcel id as invalid, so a shipment booked
    // before we persisted the order id cannot be addressed at all.
    const { svc, srEdit } = withEdit();
    const r = await svc.edit({ ...base, courierCode: 'shiprocket', courierOrderId: null }, ACTOR);
    expect(srEdit).not.toHaveBeenCalled();
    expect(r.success).toBe(false);
  });
});

describe('CourierOpsDispatchService.isStubbedInProduction', () => {
  function build(production: boolean, dlStub: boolean, srStub: boolean): CourierOpsDispatchService {
    return new CourierOpsDispatchService(
      {} as unknown as DelhiveryShipmentEditService,
      {} as unknown as DelhiveryEwaybillService,
      {} as unknown as DelhiveryPickupService,
      {} as unknown as DelhiveryWarehouseService,
      {} as unknown as ShiprocketClientService,
      { isStubMode: async () => dlStub } as never,
      { isStubMode: async () => srStub } as never,
      { isProduction: production } as never,
    );
  }
  it('outside production a stub is the point — never refused', async () => {
    expect(await build(false, true, true).isStubbedInProduction('delhivery')).toBe(false);
  });
  it('in production, reports each courier’s own stub mode', async () => {
    const svc = build(true, false, true);
    expect(await svc.isStubbedInProduction('delhivery')).toBe(false);
    expect(await svc.isStubbedInProduction('shiprocket')).toBe(true);
    expect(await svc.isStubbedInProduction('manual')).toBe(false);
  });
});

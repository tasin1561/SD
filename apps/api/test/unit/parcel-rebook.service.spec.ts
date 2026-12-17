import { ParcelRebookService } from '../../src/modules/courier-awb/services/parcel-rebook.service';

/**
 * One-tap rebook (2026-12-05). Pins the refusals that keep it from
 * turning a moving parcel into a return, the order of the steps, and
 * that a half-done rebook is finished by asking again.
 */
type AnyArgs = Record<string, unknown>;

const OLD = '0198f3c2-0000-7000-8000-000000000old';
const NEW = '0198f3c2-0000-7000-8000-000000000new';

function shipment(over: AnyArgs = {}) {
  return {
    id: OLD,
    shipmentNumber: 'SHP-1',
    courierCode: 'shiprocket',
    courierAccountId: 'acc-1',
    courierShipmentId: 'cs-535',
    awbNumber: '80207432410',
    status: 'AWB_GENERATED',
    supersededAt: null,
    supersedesShipmentId: null,
    courierCancelledAt: null,
    codAmountInr: { toFixed: () => '1000.00' },
    destPostalCode: '700001',
    totalWeightGrams: 500,
    deletedAt: null,
    orderShipments: [{ order: { orderNumber: 'SD-2026-26-000535', status: 'DISPATCHED' } }],
    ...over,
  };
}

function make(opts: {
  row?: AnyArgs;
  status?: { label: string | null; standing: string } | null;
  cancelOk?: boolean;
  booking?: AnyArgs;
  /** The courier wallet's balance; undefined = no wallet / unreadable. */
  wallet?: number;
}) {
  const steps: string[] = [];
  const row = shipment(opts.row);
  const findUnique = jest.fn(async (args: { select: AnyArgs }) =>
    // The post-booking re-read selects the origin warehouse; the load does not.
    'originWarehouseId' in args.select
      ? { courierCode: 'shiprocket', courierAccountId: 'acc-1', originWarehouseId: 'wh-1' }
      : row,
  );
  const update = jest.fn(async (args: AnyArgs) => {
    steps.push('stamp-choice');
    return args;
  });
  const updateMany = jest.fn(async () => {
    steps.push('record-their-cancel');
    return { count: 1 };
  });
  const cancelWithCourier = jest.fn(async () => {
    steps.push('cancel');
    return {
      success: opts.cancelOk ?? true,
      awbNumber: row.awbNumber,
      message: opts.cancelOk === false ? 'out for pickup' : null,
    };
  });
  const supersede = jest.fn(async () => {
    steps.push('supersede');
    return {
      oldShipmentId: OLD,
      newShipmentId: NEW,
      newShipmentNumber: 'SHP-2',
      orderId: 'o',
      alreadySuperseded: false,
    };
  });
  const generateForShipment = jest.fn(async () => {
    steps.push('book');
    return (
      opts.booking ?? {
        status: 'GENERATED',
        shipmentId: NEW,
        awbNumber: 'NEWAWB',
        courierShipmentId: 'cs-new',
        labelSpacesKey: 'k',
        labelVersion: 1,
      }
    );
  });
  const raiseIfDue = jest.fn(async () => {
    steps.push('pickup');
    return { fired: true, reason: 'REQUESTED', requestId: 'r' };
  });
  const svc = new ParcelRebookService(
    {
      client: {
        shipment: { findUnique, update, updateMany },
      },
    } as never,
    { log: jest.fn() } as never,
    {
      pickupSchedulesPerParcel: (c: string) => c === 'shiprocket',
      readWalletBalance: jest.fn(async () => opts.wallet ?? null),
      readParcelStatus: jest.fn(async () =>
        opts.status === undefined
          ? { label: 'PICKUP EXCEPTION', standing: 'NEEDS_REBOOK' }
          : opts.status,
      ),
    } as never,
    { cancelWithCourier } as never,
    { supersede } as never,
    { generateForShipment } as never,
    { raiseIfDue } as never,
    {
      quoteCarriers: jest.fn(async () => [
        {
          courierCompanyId: 7,
          courierName: 'Xpressbees',
          rateInr: 80,
          estimatedDays: 4,
          etd: null,
        },
        {
          courierCompanyId: 2,
          courierName: 'Blue Dart Air',
          rateInr: 120,
          estimatedDays: 3,
          etd: null,
        },
      ]),
    } as never,
  );
  return { svc, steps, cancelWithCourier, supersede, generateForShipment, update };
}

const ctx = { ipAddress: null, userAgent: null, requestId: null } as never;

describe('ParcelRebookService', () => {
  it('cancels, replaces, books with the chosen carrier, then books the pickup — in that order', async () => {
    const { svc, steps, update } = make({});
    const r = await svc.rebook({ shipmentId: OLD, courierCompanyId: 7, staffId: 'staff-1', ctx });

    expect(steps).toEqual(['cancel', 'supersede', 'stamp-choice', 'book', 'pickup']);
    expect(r.awbNumber).toBe('NEWAWB');
    expect(r.pickup).toBe('REQUESTED');
    const data = (update.mock.calls[0]?.[0] as { data: AnyArgs }).data;
    expect(data.chosenCourierCompanyId).toBe(7);
    expect(data.courierAccountId).toBe('acc-1');
    // The old box was already packed: the replacement goes back through
    // Printing → re-label → Handover (owner, 2026-12-06).
    expect(data.packCompletedAt).toBeNull();
    expect(data.labelPrintedAt).toBeNull();
  });

  it('leaves the pack state alone when the order was not packed yet', async () => {
    const { svc, update } = make({
      row: { orderShipments: [{ order: { orderNumber: 'X', status: 'PICKED' } }] },
    });
    await svc.rebook({ shipmentId: OLD, courierCompanyId: 7, staffId: 's', ctx });
    const data = (update.mock.calls[0]?.[0] as { data: AnyArgs }).data;
    expect('packCompletedAt' in data).toBe(false);
  });

  it('records a cancellation the courier already made instead of re-sending it', async () => {
    const { svc, steps, cancelWithCourier } = make({
      status: { label: 'CANCELED', standing: 'NEEDS_REBOOK' },
    });
    await svc.rebook({ shipmentId: OLD, courierCompanyId: null, staffId: 's', ctx });
    expect(cancelWithCourier).not.toHaveBeenCalled();
    expect(steps[0]).toBe('record-their-cancel');
  });

  it('an empty wallet refuses BEFORE the old waybill is cancelled (2026-12-17)', async () => {
    const { svc, steps, cancelWithCourier } = make({ wallet: 35.36 });
    await expect(
      svc.rebook({ shipmentId: OLD, courierCompanyId: 7, staffId: 's', ctx }),
    ).rejects.toMatchObject({ response: { code: 'REBOOK_WALLET_TOO_LOW' } });
    expect(cancelWithCourier).not.toHaveBeenCalled();
    expect(steps).toEqual([]);
  });

  it('the preview says the wallet is too low and offers no carriers', async () => {
    const { svc } = make({ wallet: 35.36 });
    const p = await svc.preview(OLD);
    expect(p.canRebook).toBe(false);
    expect(p.refusal).toMatch(/too little for a new booking/);
    expect(p.options).toEqual([]);
  });

  it('a funded wallet rebooks as before', async () => {
    const { svc, steps } = make({ wallet: 5000 });
    await svc.rebook({ shipmentId: OLD, courierCompanyId: 7, staffId: 's', ctx });
    expect(steps[0]).toBe('cancel');
  });

  it('refuses when the courier already has the parcel — that would be a return', async () => {
    const { svc, steps } = make({ status: { label: 'IN TRANSIT', standing: 'COLLECTED' } });
    await expect(
      svc.rebook({ shipmentId: OLD, courierCompanyId: 7, staffId: 's', ctx }),
    ).rejects.toThrow(/already has this parcel/);
    expect(steps).toEqual([]);
  });

  it('refuses when the status cannot be read', async () => {
    const { svc, steps } = make({ status: null });
    await expect(
      svc.rebook({ shipmentId: OLD, courierCompanyId: 7, staffId: 's', ctx }),
    ).rejects.toThrow(/could not be read/);
    expect(steps).toEqual([]);
  });

  it('stops after a refused cancel and changes nothing else', async () => {
    const { svc, steps } = make({
      status: { label: 'OUT FOR PICKUP', standing: 'ALREADY_BOOKED' },
      cancelOk: false,
    });
    await expect(
      svc.rebook({ shipmentId: OLD, courierCompanyId: 7, staffId: 's', ctx }),
    ).rejects.toThrow(/would not cancel/);
    expect(steps).toEqual(['cancel']);
  });

  it('refuses a Delhivery parcel and an order already in transit', async () => {
    await expect(
      make({ row: { courierCode: 'delhivery' } }).svc.rebook({
        shipmentId: OLD,
        courierCompanyId: null,
        staffId: 's',
        ctx,
      }),
    ).rejects.toThrow(/Shiprocket parcels/);
    await expect(
      make({
        row: { orderShipments: [{ order: { orderNumber: 'X', status: 'IN_TRANSIT' } }] },
      }).svc.rebook({
        shipmentId: OLD,
        courierCompanyId: null,
        staffId: 's',
        ctx,
      }),
    ).rejects.toThrow(/IN_TRANSIT/);
  });

  it('finishes a half-done rebook: a replacement with no waybill is just booked', async () => {
    const { svc, steps } = make({
      row: {
        id: NEW,
        awbNumber: null,
        courierShipmentId: null,
        status: 'CREATED',
        supersedesShipmentId: OLD,
      },
    });
    await svc.rebook({ shipmentId: NEW, courierCompanyId: 7, staffId: 's', ctx });
    expect(steps).toEqual(['stamp-choice', 'book', 'pickup']);
  });

  it('a refused booking is reported, and no pickup is asked for', async () => {
    const { svc, steps } = make({
      booking: {
        status: 'FAILED',
        shipmentId: NEW,
        serviceable: true,
        errorCode: 'TRANSIENT',
        errorMessage: 'WALLET_EMPTY: top up',
      },
    });
    const r = await svc.rebook({ shipmentId: OLD, courierCompanyId: 7, staffId: 's', ctx });
    expect(r.awbNumber).toBeNull();
    expect(r.bookingMessage).toContain('WALLET_EMPTY');
    expect(steps).not.toContain('pickup');
  });

  it('previews the live status and the carriers, cheapest first', async () => {
    const p = await make({}).svc.preview(OLD);
    expect(p.canRebook).toBe(true);
    expect(p.courierStatus).toBe('PICKUP EXCEPTION');
    expect(p.options.map((o) => o.courierName)).toEqual(['Xpressbees', 'Blue Dart Air']);
  });
});

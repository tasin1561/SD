import type { CourierWriteGuardService } from '../../src/modules/courier-shared/services/courier-write-guard.service';
import { ShiprocketClientService } from '../../src/modules/courier-shiprocket/services/shiprocket-client.service';
import type { ShiprocketHttpService } from '../../src/modules/courier-shiprocket/services/shiprocket-http.service';
import type { ShiprocketAwbRequest } from '../../src/modules/courier-shiprocket/types/shiprocket.types';
import type { PrismaService } from '../../src/infrastructure/prisma/prisma.service';

type Call = { path: string; body?: unknown; method: string };

function makeSut(
  opts: {
    stub?: boolean;
    responses?: Record<string, unknown>;
    throwOn?: string;
    throwWith?: string;
    /** The account's registered pickup location; null = none recorded. */
    pickupLocationName?: string | null;
    /**
     * `courier.shiprocket_pickup_location` — SHIPROCKET's own fallback
     * key, the sibling of Delhivery's, seeded EMPTY. Undefined here
     * means the row is absent.
     */
    pickupLocationSetting?: string;
    /** Their order id stored on our shipment; undefined = none stored. */
    courierOrderId?: string;
  } = {},
) {
  const calls: Call[] = [];
  const http = {
    isStubMode: async () => opts.stub ?? false,
    request: async (o: { method: string; path: string; body?: unknown }) => {
      calls.push({ path: o.path, body: o.body, method: o.method });
      if (opts.throwOn !== undefined && o.path.includes(opts.throwOn)) {
        throw new Error(opts.throwWith ?? 'boom');
      }
      const hit = Object.entries(opts.responses ?? {}).find(([k]) => o.path.includes(k));
      return hit?.[1] ?? {};
    },
  } as unknown as ShiprocketHttpService;
  // Every write now passes the courier write guard, exactly as the
  // Delhivery paths do. These tests exercise the wire marshalling with
  // the guard permitting — a guard-refuses case belongs with the guard's
  // own suite, which already covers it for both couriers.
  const assertWritable = jest.fn(async () => undefined);
  const writeGuard = { assertWritable } as unknown as CourierWriteGuardService;
  // The account's registered pickup location — what every real booking
  // must send as `pickup_location`.
  const prisma = {
    client: {
      shipment: { findFirst: async () => ({ courierOrderId: opts.courierOrderId ?? null }) },
      courierAccount: {
        findUnique: async () => ({
          pickupLocationName:
            opts.pickupLocationName === undefined ? 'warehouse' : opts.pickupLocationName,
        }),
      },
      // The account's name wins; this is the single-account fallback,
      // and it is SHIPROCKET's own key. Reading Delhivery's would send
      // a name registered with one company to the other.
      systemSetting: {
        findUnique: async ({ where }: { where: { key: string } }) =>
          where.key === 'courier.shiprocket_pickup_location' &&
          opts.pickupLocationSetting !== undefined
            ? { valueString: opts.pickupLocationSetting }
            : null,
      },
    },
  } as unknown as PrismaService;
  return { svc: new ShiprocketClientService(http, writeGuard, prisma), calls, assertWritable };
}

const REQ: ShiprocketAwbRequest = {
  shipmentId: '01930000-0000-7000-8000-000000000042',
  orderNumber: 'SD-2026-08-000042',
  recipient: {
    name: 'Pooja Sharma',
    addressLine1: '12 MG Road',
    addressLine2: 'Near the temple',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560001',
    phoneE164: '+919876543210',
    email: 'pooja@example.in',
  },
  items: [{ name: 'Kurta', sku: 'KUR-1', quantity: 2, unitPriceInr: 499 }],
  paymentMode: 'COD',
  subTotalInr: 998,
  weightGrams: 750,
  lengthCm: 20,
  breadthCm: 15,
  heightCm: 8,
};

const OK_CREATE = { order_id: 8811, shipment_id: 9911, status: 'NEW', status_code: 1 };
const OK_ASSIGN = {
  awb_assign_status: 1,
  response: { data: { awb_code: 'SR12345678', courier_name: 'Bluedart Surface' } },
};

describe('ShiprocketClientService.generateAwb — two calls, one waybill', () => {
  it('creates the order FIRST, then assigns the AWB against their shipment id', async () => {
    // Delhivery manifests and returns a waybill in one call. Shiprocket
    // takes two, and the AWB saga must not learn that — hiding it is
    // the adapter's whole job.
    const sut = makeSut({
      responses: { 'orders/create/adhoc': OK_CREATE, 'courier/assign/awb': OK_ASSIGN },
    });

    const r = await sut.svc.generateAwb(REQ, 'acct-1');

    expect(sut.calls.map((c) => c.path)).toEqual([
      '/v1/external/orders/create/adhoc',
      '/v1/external/courier/assign/awb',
    ]);
    expect((sut.calls[1]?.body as { shipment_id: number }).shipment_id).toBe(9911);
    expect(r).toMatchObject({
      ok: true,
      awbNumber: 'SR12345678',
      // THEIR id, kept — label, pickup and cancel all key on it rather
      // than on the AWB.
      courierShipmentId: '9911',
      courierOrderId: '8811',
    });
  });

  it("sends the ACCOUNT's registered pickup location — never our warehouse id", async () => {
    // Shiprocket matches `pickup_location` against names registered on
    // the account. The booking used to be handed our warehouse's UUID,
    // which no Shiprocket account has, so every real booking would have
    // been refused.
    const sut = makeSut({
      pickupLocationName: 'warehouse',
      responses: { 'orders/create/adhoc': OK_CREATE, 'courier/assign/awb': OK_ASSIGN },
    });
    await sut.svc.generateAwb(REQ, 'acct-1');
    expect((sut.calls[0]?.body as { pickup_location: string }).pickup_location).toBe('warehouse');
  });

  it('refuses as TRANSIENT, and calls nothing, when the account has no pickup location', async () => {
    // A setup gap, not an opinion about the parcel: it must not fail over
    // or land in manual placement, and nothing may reach Shiprocket.
    const sut = makeSut({
      pickupLocationName: null,
      responses: { 'orders/create/adhoc': OK_CREATE, 'courier/assign/awb': OK_ASSIGN },
    });
    const r = await sut.svc.generateAwb(REQ, 'acct-1');
    expect(r).toMatchObject({ ok: false, failure: 'TRANSIENT' });
    expect((r as { message: string }).message).toMatch(/PICKUP_LOCATION_NOT_CONFIGURED/);
    expect(sut.calls).toHaveLength(0);
    expect(sut.assertWritable).not.toHaveBeenCalled();
  });

  /**
   * The fallback is SHIPROCKET's own setting key, not Delhivery's —
   * the sibling of `courier.delhivery_pickup_location`, the shape every
   * other `courier.<code>_*` switch already has. Reading Delhivery's
   * would send a name registered with one company to the other, and
   * their booking would be refused for a location that is not theirs.
   */
  it("falls back to SHIPROCKET's own pickup-location setting when the account has none", async () => {
    const sut = makeSut({
      pickupLocationName: null,
      pickupLocationSetting: 'Skydrop Bengaluru (SR)',
      responses: { 'orders/create/adhoc': OK_CREATE, 'courier/assign/awb': OK_ASSIGN },
    });
    await sut.svc.generateAwb(REQ, 'acct-1');
    expect((sut.calls[0]?.body as { pickup_location: string }).pickup_location).toBe(
      'Skydrop Bengaluru (SR)',
    );
  });

  /**
   * Seeded EMPTY on purpose (never guess a registered name), so an
   * empty row is the same setup gap as no row at all.
   */
  it('treats an EMPTY setting as no location at all', async () => {
    const sut = makeSut({
      pickupLocationName: null,
      pickupLocationSetting: '   ',
      responses: { 'orders/create/adhoc': OK_CREATE, 'courier/assign/awb': OK_ASSIGN },
    });
    const r = await sut.svc.generateAwb(REQ, 'acct-1');
    expect(r).toMatchObject({ ok: false, failure: 'TRANSIENT' });
    expect(sut.calls).toHaveLength(0);
  });

  it("the ACCOUNT's own name still wins over the setting", async () => {
    const sut = makeSut({
      pickupLocationName: 'account-warehouse',
      pickupLocationSetting: 'setting-warehouse',
      responses: { 'orders/create/adhoc': OK_CREATE, 'courier/assign/awb': OK_ASSIGN },
    });
    await sut.svc.generateAwb(REQ, 'acct-1');
    expect((sut.calls[0]?.body as { pickup_location: string }).pickup_location).toBe(
      'account-warehouse',
    );
  });

  it('converts grams to KILOGRAMS, because their API takes kg', async () => {
    const sut = makeSut({
      responses: { 'orders/create/adhoc': OK_CREATE, 'courier/assign/awb': OK_ASSIGN },
    });
    await sut.svc.generateAwb(REQ, 'acct-1');
    expect((sut.calls[0]?.body as { weight: number }).weight).toBe(0.75);
  });

  it('sends a bare 10-digit phone, not E.164', async () => {
    const sut = makeSut({
      responses: { 'orders/create/adhoc': OK_CREATE, 'courier/assign/awb': OK_ASSIGN },
    });
    await sut.svc.generateAwb(REQ, 'acct-1');
    expect((sut.calls[0]?.body as { billing_phone: string }).billing_phone).toBe('9876543210');
  });

  it('does NOT retry the create when the assign fails', async () => {
    // A retry would make a second order for the same parcel — their
    // adhoc order_id is not enforced unique. An orphaned order in their
    // dashboard is recoverable; a duplicate shipment is not.
    const sut = makeSut({
      responses: { 'orders/create/adhoc': OK_CREATE },
      throwOn: 'courier/assign/awb',
      throwWith: 'Shiprocket 503',
    });

    const r = await sut.svc.generateAwb(REQ, 'acct-1');

    expect(r).toMatchObject({ ok: false, failure: 'TRANSIENT' });
    expect(sut.calls.filter((c) => c.path.includes('create/adhoc'))).toHaveLength(1);
  });

  it('reads "not serviceable" out of their message so the saga supersedes', async () => {
    // The distinction decides whether the AWB job routes to manual
    // placement or leaves it for the next retry (CUR-2b).
    const sut = makeSut({
      responses: {
        'orders/create/adhoc': OK_CREATE,
        'courier/assign/awb': { awb_assign_status: 0, message: 'Pincode not serviceable' },
      },
    });
    const r = await sut.svc.generateAwb(REQ, 'acct-1');
    expect(r).toMatchObject({ ok: false, failure: 'NON_SERVICEABLE' });
  });

  it.each([
    [
      'inside the data',
      { awb_assign_status: 0, response: { data: { awb_assign_error: 'Courier is down' } } },
      'Courier is down',
    ],
    ['as a plain string', { awb_assign_status: 0, response: 'Try later' }, 'Try later'],
    ['nowhere: the reply is kept', { awb_assign_status: 0, code: 77 }, '"code":77'],
  ])('says why they refused — %s', async (_where, reply, expected) => {
    const sut = makeSut({
      responses: { 'orders/create/adhoc': OK_CREATE, 'courier/assign/awb': reply },
    });
    const r = await sut.svc.generateAwb(REQ, 'acct-1');
    expect(r).toMatchObject({ ok: false, failure: 'TRANSIENT' });
    expect((r as { message: string }).message).toMatch(/^SHIPROCKET_NOT_ASSIGNED: /);
    expect((r as { message: string }).message).toContain(expected);
  });

  it('an "invalid address" is sent again plainly, once, and then it is a rejection', async () => {
    const sut = makeSut({
      responses: {
        'orders/create/adhoc': OK_CREATE,
        'orders/address/update': {},
        'courier/assign/awb': {
          awb_assign_status: 0,
          response: { data: { awb_assign_error: 'Invalid Customer Address' } },
        },
      },
    });
    const r = await sut.svc.generateAwb(REQ, 'acct-1');
    expect(sut.calls.map((c) => c.path.split('/').slice(-2).join('/'))).toEqual([
      'create/adhoc',
      'assign/awb',
      'address/update',
      'assign/awb',
    ]);
    expect(sut.calls[2]?.body).toMatchObject({ order_id: '8811', shipping_pincode: '560001' });
    expect(r).toMatchObject({ ok: false, failure: 'NON_SERVICEABLE' });
  });

  it('treats an unrecognised refusal as TRANSIENT, not permanent', async () => {
    // Biased on purpose: retrying a parcel that could never ship wastes
    // a job; superseding one that would have shipped costs an operator
    // a manual placement.
    const sut = makeSut({
      responses: {
        'orders/create/adhoc': OK_CREATE,
        'courier/assign/awb': { awb_assign_status: 0, message: 'Wallet balance low' },
      },
    });
    const r = await sut.svc.generateAwb(REQ, 'acct-1');
    expect(r).toMatchObject({ ok: false, failure: 'TRANSIENT' });
  });
});

describe('ShiprocketClientService.normalizeScan', () => {
  it('maps their vocabulary to ours', async () => {
    const { svc } = makeSut({ stub: true });
    expect(svc.normalizeScan({ rawStatus: 'Delivered' })).toEqual({
      kind: 'NORMALIZED',
      shipmentStatus: 'DELIVERED',
    });
    expect(svc.normalizeScan({ rawStatus: 'RTO Initiated' })).toEqual({
      kind: 'NORMALIZED',
      shipmentStatus: 'RTO_INITIATED',
    });
  });

  it('reports an unknown status as UNMAPPABLE rather than guessing', async () => {
    // Inventing a DELIVERED from an unknown string is how a parcel gets
    // marked arrived because somebody changed a case label.
    const { svc } = makeSut({ stub: true });
    expect(svc.normalizeScan({ rawStatus: 'Held At Customs Depot' })).toMatchObject({
      kind: 'UNMAPPABLE',
    });
  });

  it('their pickup states are not IN_TRANSIT — the parcel is still ours', async () => {
    const { svc } = makeSut({ stub: true });
    expect(svc.normalizeScan({ rawStatus: 'Pickup Scheduled' })).toEqual({
      kind: 'NORMALIZED',
      shipmentStatus: 'HANDED_TO_COURIER',
    });
  });
});

describe('ShiprocketClientService — stub mode', () => {
  it('is deterministic and keyed the same way Delhivery’s stub is', async () => {
    const { svc } = makeSut({ stub: true });
    await expect(
      svc.generateAwb({ ...REQ, recipient: { ...REQ.recipient, pincode: '999999' } }, 'a'),
    ).resolves.toMatchObject({ ok: false, failure: 'TRANSIENT' });
    await expect(
      svc.generateAwb({ ...REQ, recipient: { ...REQ.recipient, pincode: '000000' } }, 'a'),
    ).resolves.toMatchObject({ ok: false, failure: 'NON_SERVICEABLE' });
    await expect(svc.generateAwb(REQ, 'a')).resolves.toMatchObject({ ok: true });
  });

  it('makes no network call at all', async () => {
    const sut = makeSut({ stub: true });
    await sut.svc.generateAwb(REQ, 'a');
    await sut.svc.fetchLabel('9911', 'a');
    await sut.svc.fetchTracking(['SR1'], 'a');
    expect(sut.calls).toHaveLength(0);
  });
});

describe('ShiprocketClientService.fetchTracking — their dates (TRK-3)', () => {
  it('reads their IST scan dates, and drops an unreadable one rather than stamping now', async () => {
    const sut = makeSut({
      responses: {
        'courier/track/awb': {
          tracking_data: {
            shipment_track_activities: [
              {
                date: '2026-09-13 14:51:54',
                'sr-status-label': 'REACHED AT DESTINATION HUB',
                activity: 'Pending - Shipment Received at Facility',
                location: 'Bishalgarh_Raghunathpur_D (Tripura)',
              },
              // An empty date used to become '' and then an Invalid Date
              // downstream — the lookup path's toISOString() threw on it.
              { date: '', 'sr-status-label': 'IN TRANSIT' },
              // Day-first, the shape their webhook uses: 13 September.
              { date: '13 09 2026 09:00:00', 'sr-status-label': 'PICKED UP' },
            ],
          },
        },
      },
    });
    const out = await sut.svc.fetchTracking(['19041955688306'], 'acct-1');
    expect(out[0]?.scans.map((s) => s.eventAtIso)).toEqual([
      '2026-09-13T14:51:54+05:30',
      '2026-09-13T09:00:00+05:30',
    ]);
    for (const s of out[0]?.scans ?? []) {
      expect(Number.isNaN(new Date(s.eventAtIso).getTime())).toBe(false);
    }
  });
});

describe('ShiprocketClientService.checkServiceability', () => {
  it('a list of BLOCKED couriers is still a no', async () => {
    const sut = makeSut({
      responses: {
        'courier/serviceability': {
          data: {
            available_courier_companies: [{ courier_company_id: 1, courier_name: 'X', blocked: 1 }],
          },
        },
      },
    });
    const r = await sut.svc.checkServiceability(
      { pickupPincode: '110042', deliveryPincode: '560001', weightGrams: 500, isCod: true },
      'acct-1',
    );
    expect(r.serviceable).toBe(false);
  });
});

/**
 * CUR-13, applied to Shiprocket (2026-09-09).
 *
 * The classifier defaulted every unrecognised message to TRANSIENT —
 * exactly the shape Delhivery's had before 2026-09-02, and wrong for
 * the same reason: a refusal handed the answer a timeout gets is
 * retried forever, never fails over, and nobody is told.
 *
 * A LIVE booking found it. Shiprocket answered
 * `422 {"message":"Phone number is in invalid format"}` and we called
 * that TRANSIENT, so BullMQ would have retried a call that fails
 * identically every time. No unit test could have caught it first: in
 * stub mode the adapter never calls out.
 */
describe('ShiprocketClientService — a refusal is not a timeout', () => {
  // Reaching a private on purpose: the classification TABLE is the whole
  // behaviour here, and routing every case through generateAwb would test
  // the HTTP plumbing instead of the decision.
  const classify = (msg: string): string =>
    (makeSut().svc as unknown as { classify: (m: string) => string }).classify(msg);

  it('a 422 validation refusal is PERMANENT, not retryable', () => {
    expect(
      classify(
        'Shiprocket POST /v1/external/orders/create/adhoc failed (422): {"message":"Phone number is in invalid format"}',
      ),
    ).toBe('NON_SERVICEABLE');
  });

  it('every other 4xx is a refusal too — they formed an opinion about this parcel', () => {
    for (const code of [400, 403, 404, 422]) {
      expect(classify(`Shiprocket POST /x failed (${code}): nope`)).toBe('NON_SERVICEABLE');
    }
  });

  it('408 and 429 genuinely mean LATER', () => {
    // The two 4xx that are about timing rather than about the parcel.
    for (const code of [408, 429]) {
      expect(classify(`Shiprocket POST /x failed (${code}): slow down`)).toBe('TRANSIENT');
    }
  });

  it('a 5xx is their problem, not the parcel’s', () => {
    for (const code of [500, 502, 503]) {
      expect(classify(`Shiprocket POST /x failed (${code}): boom`)).toBe('TRANSIENT');
    }
  });

  it('an error with no status falls back to the words, not to a guess', () => {
    // A socket timeout carries no status at all; the wording is all
    // there is. Kept as a FALLBACK only — classifying on which words an
    // opinion used is what CUR-13 says not to do.
    expect(classify('fetch failed: ETIMEDOUT')).toBe('TRANSIENT');
    expect(classify('pincode not serviceable')).toBe('NON_SERVICEABLE');
  });
});

/**
 * RS-10 — `reseller_name` on the adhoc create. A channel order's body is
 * exactly what it was; a reseller order adds that ONE key.
 */
describe('ShiprocketClientService — RS-10 reseller_name', () => {
  const BODY_KEYS_BEFORE_RS10 = [
    'order_id',
    'order_date',
    'pickup_location',
    'billing_customer_name',
    'billing_last_name',
    'billing_address',
    'billing_address_2',
    'billing_city',
    'billing_pincode',
    'billing_state',
    'billing_country',
    'billing_email',
    'billing_phone',
    'shipping_is_billing',
    'order_items',
    'payment_method',
    'sub_total',
    'length',
    'breadth',
    'height',
    'weight',
  ];

  async function createBody(req: ShiprocketAwbRequest): Promise<Record<string, unknown>> {
    const sut = makeSut({
      responses: { 'orders/create/adhoc': OK_CREATE, 'courier/assign/awb': OK_ASSIGN },
    });
    await sut.svc.generateAwb(req, 'acct-1');
    const call = sut.calls.find((c) => c.path.includes('orders/create/adhoc'));
    return { ...(call?.body as Record<string, unknown>) };
  }

  it('a channel order: the create body has exactly the pre-RS-10 keys, no reseller_name', async () => {
    const body = await createBody(REQ);
    expect(Object.keys(body)).toEqual(BODY_KEYS_BEFORE_RS10);
    expect(body).not.toHaveProperty('reseller_name');
  });

  it('a reseller order: reseller_name is the store and nothing else changes', async () => {
    const plain = await createBody(REQ);
    const store = await createBody({ ...REQ, resellerName: 'Kurta Corner' });
    expect(store.reseller_name).toBe('Kurta Corner');
    // The pickup location — what Shiprocket matches on — is untouched.
    expect(store.pickup_location).toBe(plain.pickup_location);
    delete store.reseller_name;
    delete store.order_date;
    delete plain.order_date;
    expect(store).toEqual(plain);
  });
});

describe('ShiprocketClientService.fetchShipmentStatus — unreadable fallback', () => {
  it('uses the shipment-details label when it is readable, without a second call', async () => {
    const { svc, calls } = makeSut({
      responses: { '/v1/external/shipments/': { data: { status: 'OUT FOR PICKUP' } } },
    });
    await expect(svc.fetchShipmentStatus('777', 'acc')).resolves.toBe('OUT FOR PICKUP');
    expect(calls.map((c) => c.path)).toEqual(['/v1/external/shipments/777']);
  });

  it('falls back to the tracking answer when the details carry an unknown code', async () => {
    const { svc, calls } = makeSut({
      responses: {
        '/v1/external/shipments/': { data: { status: 21 } },
        '/courier/track/shipment/': {
          tracking_data: { shipment_track: [{ current_status: 'Undelivered' }] },
        },
      },
    });
    await expect(svc.fetchShipmentStatus('777', 'acc')).resolves.toBe('UNDELIVERED');
    expect(calls.map((c) => c.path)).toEqual([
      '/v1/external/shipments/777',
      '/v1/external/courier/track/shipment/777',
    ]);
  });

  it('reads a tracking answer keyed by the shipment id', async () => {
    const { svc } = makeSut({
      responses: {
        '/v1/external/shipments/': { data: {} },
        '/courier/track/shipment/': {
          '777': {
            tracking_data: { shipment_track: [{ current_status: 'Reached at Destination Hub' }] },
          },
        },
      },
    });
    await expect(svc.fetchShipmentStatus('777', 'acc')).resolves.toBe('REACHED AT DESTINATION HUB');
  });

  it('stays null (asks anyway) when the tracking read fails too', async () => {
    const { svc } = makeSut({
      responses: { '/v1/external/shipments/': { data: { status: 99 } } },
      throwOn: '/courier/track/shipment/',
    });
    await expect(svc.fetchShipmentStatus('777', 'acc')).resolves.toBeNull();
  });

  it('reads "cancelled" when Shiprocket reset the order to New with no waybill', async () => {
    const { svc } = makeSut({
      courierOrderId: '1817731443',
      throwOn: '/v1/external/shipments/',
      responses: {
        '/v1/external/orders/show/1817731443': {
          data: { status: 'NEW', shipments: { id: 777, awb: '' } },
        },
      },
    });
    const label = await svc.fetchShipmentStatus('777', 'acc');
    expect(label).toMatch(/CANCEL/);
  });

  it('never calls a parcel cancelled when the order still names a waybill, or cannot be read', async () => {
    const withAwb = makeSut({
      courierOrderId: '9',
      responses: { '/orders/show/9': { data: { status: 'NEW', shipments: [{ awb: '802' }] } } },
    });
    await expect(withAwb.svc.fetchShipmentStatus('777', 'acc')).resolves.toBeNull();
    const other = makeSut({
      courierOrderId: '9',
      responses: { '/orders/show/9': { data: { status: 'READY TO SHIP', shipments: [] } } },
    });
    await expect(other.svc.fetchShipmentStatus('777', 'acc')).resolves.toBeNull();
  });
});

import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ActorType, OrderSource, OrderStatus, PaymentMode, Prisma } from '@skydrop/db';
import { OrderService } from '../../src/modules/order/services/order.service';
import { OrderStateMachineService } from '../../src/modules/order/services/order-state-machine.service';
import type { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import type { CreateOrderDto } from '../../src/modules/order/dto/create-order.dto';

type AnyArgs = Record<string, unknown>;

const CTX = { ipAddress: '1.2.3.4', userAgent: 'jest', requestId: 'req-1' };
const ACTOR = { type: ActorType.SELLER, id: 'seller-user-1' };

function resolvedVariant(over: Partial<Record<string, unknown>> = {}): AnyArgs {
  return {
    variantId: 'v1',
    productId: 'p1',
    sellerId: 's1',
    skuCode: 'SKU-1',
    variantLabel: 'Red / M',
    status: 'ACTIVE',
    attributes: {},
    weightGrams: 500,
    lengthCm: null,
    widthCm: null,
    heightCm: null,
    declaredValueInr: new Prisma.Decimal(200),
    gstRate: new Prisma.Decimal(18),
    lowStockThreshold: null,
    productName: 'Cotton Tee',
    imageUrl: 'https://cdn/x.jpg',
    ...over,
  };
}

function baseDto(over: Partial<CreateOrderDto> = {}): CreateOrderDto {
  return {
    recipientName: 'Asha',
    recipientPhoneE164: '+919876543210',
    recipientAddressLine1: '12 MG Road',
    recipientCity: 'Bengaluru',
    recipientStateProvince: 'Karnataka',
    recipientPostalCode: '560001',
    paymentMode: PaymentMode.COD,
    codAmountInr: 999,
    items: [{ variantId: 'v1', quantity: 2 }],
    ...over,
  } as CreateOrderDto;
}

function makeService(
  opts: {
    variants?: Map<string, AnyArgs>;
    existing?: AnyArgs | null;
    openOrders?: AnyArgs[];
    sellerInitials?: string | null;
    /** uat.recipient_name_prefix. Defaults ON here so the prefix tests below stay meaningful. */
    namePrefix?: boolean;
    overdrawn?: boolean;
    /** An agent holding this order right now, if a test needs one. */
    activeCall?: { assignedAgentId: string | null; assignedAt: Date | null } | null;
    /** The order's live parcel for `recipientChangeRoute`, if a test needs one. */
    liveShipment?: { status: string; awbNumber: string | null } | null;
  } = {},
) {
  const orderCreate = jest.fn(async (args: { data: AnyArgs }) => ({
    id: 'o1',
    ...args.data,
    items: [],
  }));
  const orderUpdate = jest.fn(async (args: { data: AnyArgs }) => ({
    id: 'o1',
    ...args.data,
    items: [],
  }));
  const orderFindFirst = jest.fn(async () => opts.existing ?? null);
  const orderFindMany = jest.fn<Promise<AnyArgs[]>, [AnyArgs]>(async () => [{ id: 'o1' }]);
  const orderCount = jest.fn<Promise<number>, [AnyArgs]>(async () => 1);
  const orderItemDeleteMany = jest.fn(async () => ({ count: 1 }));
  const orderItemUpdate = jest.fn(async () => ({ id: 'oi1' }));
  // The recipient name is stored carrying the seller's short code, so
  // create reads it inside the tx. Default 'ACo' rather than null so the
  // prefixing is exercised by every create test rather than only the
  // one that asks for it.
  // `in` rather than `??`: an explicit null means "this seller has no
  // code", which is a case worth testing and which `??` would swallow.
  const sellerFindUnique = jest.fn(async () => ({
    initials: 'sellerInitials' in opts ? (opts.sellerInitials ?? null) : 'ACo',
  }));
  const txClient = {
    order: { create: orderCreate, update: orderUpdate },
    orderItem: { deleteMany: orderItemDeleteMany, update: orderItemUpdate },
    seller: { findUnique: sellerFindUnique },
  };

  // R5 — the at-placement hook reads the order + the default-warehouse
  // setting post-commit. Returning null from findUnique makes it a clean
  // early-return no-op here; the hook's own behaviour is covered in
  // early-reservation.service.spec.ts.
  const orderFindUnique = jest.fn(async () => null);
  const systemSettingFindUnique = jest.fn(async () => null);

  const client = {} as {
    $transaction: <T>(fn: (tx: unknown) => Promise<T>) => Promise<T>;
    order: {
      findFirst: typeof orderFindFirst;
      findMany: typeof orderFindMany;
      count: typeof orderCount;
      findUnique: typeof orderFindUnique;
    };
    systemSetting: { findUnique: typeof systemSettingFindUnique };
    orderShipment: { findFirst: () => Promise<unknown> };
  };
  // Attach $transaction AFTER the literal (CLAUDE testing note: avoids
  // TS7024 implicit-any from self-reference).
  client.$transaction = <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => fn(txClient);
  client.order = {
    findFirst: orderFindFirst,
    findMany: orderFindMany,
    count: orderCount,
    findUnique: orderFindUnique,
  };
  client.systemSetting = { findUnique: systemSettingFindUnique };
  client.orderShipment = {
    findFirst: async () => (opts.liveShipment ? { shipment: opts.liveShipment } : null),
  };

  const numbering = { nextOrderNumber: jest.fn(async () => 'SD-2026-26-000001') };
  const customers = {
    findOrCreate: jest.fn<Promise<AnyArgs>, [unknown, AnyArgs]>(async () => ({
      id: 'c1',
      sellerId: 's1',
    })),
    recordNewOrder: jest.fn(async () => undefined),
  };
  const events = {
    created: jest.fn<Promise<{ id: string }>, unknown[]>(async () => ({ id: 'e1' })),
    statusChanged: jest.fn(async () => ({ id: 'e2' })),
    note: jest.fn<Promise<{ id: string }>, unknown[]>(async () => ({ id: 'e3' })),
  };
  const addressCache = { recordAddress: jest.fn(async () => undefined) };
  const addressValidation = { assertValid: jest.fn(async () => 'Karnataka') };
  const variants = opts.variants ?? new Map([['v1', resolvedVariant()]]);
  const catalog = {
    getVariantsByIds: jest.fn(async () => variants),
    getVariantBySku: jest.fn(async () => resolvedVariant()),
  };
  const audit = { log: jest.fn(async () => 'a1') };
  const stateMachine = new OrderStateMachineService();

  const enqueueOrder = jest.fn(async () => ({ entry: {}, created: true }));
  // Is an agent on the phone with this customer right now? Null unless
  // a test says otherwise — the ordinary case is nobody is.
  const activeAssignment = jest.fn(async () => opts.activeCall ?? null);
  const callQueue = { enqueueOrder, activeAssignment };

  // M15→M6 best-effort post-commit hook: tests treat as a no-op.
  const persistForOrderSystem = jest.fn(async () => ({ skipped: true, reason: 'TEST' }));
  const orderCharges = { persistForOrderSystem };

  // R5 at-placement booking: another best-effort post-commit hook. Tests
  // treat it as a no-op (the setting is off by default anyway).
  const reserveAtPlacement = jest.fn(async () => ({ reserved: 0, skipped: 0, enabled: false }));
  const earlyReservations = { reserveAtPlacement };

  // No open orders by default, so these cases describe a first order to
  // a customer. The duplicate path has its own suite.
  const findOpenOrdersForPhone = jest.fn(async () => opts.openOrders ?? []);
  const reputation = { findOpenOrdersForPhone };

  const resolveStore = jest.fn(async () => ({ id: 'store-1', name: 'Default store' }));

  const assertCanPlaceOrder = jest.fn(async () => {
    if (opts.overdrawn === true) {
      throw new BadRequestException({ code: 'WALLET_OVERDRAWN', message: 'Overdrawn' });
    }
  });

  const summariesForOrders = jest.fn(async () => new Map<string, unknown>());

  const svc = new OrderService(
    { client } as unknown as PrismaService,
    // Not on hold. A restricted seller is covered in
    // seller-restriction.service.spec.
    { assertAllowed: async () => undefined } as never,
    numbering as never,
    customers as never,
    reputation as never,
    events as never,
    addressCache as never,
    addressValidation as never,
    catalog as never,
    audit as never,
    stateMachine,
    // The shopfront the order is filed under. Returns the default,
    // which is what an order carrying no store id gets in production.
    { resolveForOrder: resolveStore } as never,
    callQueue as never,
    // Calls ON (the default): the policy is a straight enqueue.
    { enqueueOrDefer: enqueueOrder } as never,
    orderCharges as never,
    earlyReservations as never,
    // In credit. The overdrawn path is covered in
    // seller-credit.service.spec, where the allowance maths lives.
    { assertCanPlaceOrder: assertCanPlaceOrder } as never,
    // A seller correcting a reseller store's recipient (2026-09-17).
    { supersedeAddressChanges: jest.fn(async () => 0) } as never,
    {
      orderChangedBySeller: jest.fn(async () => undefined),
      orderChangedByStore: jest.fn(async () => undefined),
    } as never,
    // Re-terming a reseller order's replaced lines (2026-09-18).
    { retermLines: jest.fn(async () => []) } as never,
    {
      assertEditKeepsMoneyCorrectable: jest.fn(async () => undefined),
      recalculateAfterEdit: jest.fn(async () => ({
        outcome: 'NOT_PLANNED_YET',
        parties: [],
        prepaid: null,
      })),
    } as never,
    // The shared post-commit hooks (2026-09-19). `edit` reaches the
    // reseller re-pricing through it, so god mode and the edit form
    // cannot price a change differently.
    {
      runForMoneyAffectingEdit: jest.fn(async () => ({
        ran: false,
        result: null,
        refusal: null,
      })),
    } as never,
    // The list's parcel read — one call per page (WMS-1).
    { summariesForOrders } as never,
    { isShown: async () => opts.namePrefix ?? true } as never,
    // Which courier the client asked for (requested-courier.spec.ts owns the rule).
    {
      resolveForOrder: async (_s: string, c?: string) =>
        c === undefined || c === 'DEFAULT' ? null : c,
    } as never,
  );
  return {
    svc,
    summariesForOrders,
    resolveStore,
    findOpenOrdersForPhone,
    assertCanPlaceOrder,
    enqueueOrder,
    orderCreate,
    orderUpdate,
    orderFindFirst,
    orderFindMany,
    orderCount,
    orderItemDeleteMany,
    orderItemUpdate,
    numbering,
    customers,
    events,
    addressCache,
    addressValidation,
    catalog,
    audit,
  };
}

describe('OrderService.create — the seller code on the recipient name', () => {
  it('stores the name carrying the code, and the CUSTOMER record without it', async () => {
    // Composed HERE rather than in the form, so CSV import and the API
    // land the same shape. The customer is a person who may buy from
    // two sellers, so their record stays clean.
    const { svc, orderCreate, customers } = makeService();
    await svc.create('s1', baseDto(), ACTOR, CTX);

    const data = orderCreate.mock.calls[0]![0].data as AnyArgs;
    expect(data.recipientName).toBe('ACo Asha');
    expect(customers.findOrCreate.mock.calls[0]![1]).toMatchObject({ name: 'Asha' });
  });

  it('does not stack a second code when the name already carries one', async () => {
    // The edit form round-trips the stored value; a CSV re-upload
    // resubmits it. "ACo ACo Asha" would only surface on a waybill.
    const { svc, orderCreate } = makeService();
    await svc.create('s1', baseDto({ recipientName: 'ACo Asha' }), ACTOR, CTX);
    expect((orderCreate.mock.calls[0]![0].data as AnyArgs).recipientName).toBe('ACo Asha');
  });

  it('leaves the name alone for a seller with no code', async () => {
    const { svc, orderCreate } = makeService({ sellerInitials: null });
    await svc.create('s1', baseDto(), ACTOR, CTX);
    expect((orderCreate.mock.calls[0]![0].data as AnyArgs).recipientName).toBe('Asha');
  });
});

describe('OrderService — uat.recipient_name_prefix OFF', () => {
  it('create stores the name exactly as typed (trimmed), customer record clean', async () => {
    const { svc, orderCreate } = makeService({ namePrefix: false });
    await svc.create('s1', baseDto({ recipientName: '  Asha  ' }), ACTOR, CTX);
    expect((orderCreate.mock.calls[0]![0].data as AnyArgs).recipientName).toBe('Asha');
  });

  it('create does not add the code to a name that has none, even for a seller with a code', async () => {
    const { svc, orderCreate } = makeService({ namePrefix: false, sellerInitials: 'MST' });
    await svc.create('s1', baseDto({ recipientName: 'Syed Talha Islam' }), ACTOR, CTX);
    expect((orderCreate.mock.calls[0]![0].data as AnyArgs).recipientName).toBe('Syed Talha Islam');
  });

  it('edit stores a changed name exactly as typed, with no code', async () => {
    const { svc, orderUpdate } = makeService({
      namePrefix: false,
      sellerInitials: 'MST',
      existing: patchableOrder(),
    });
    await svc.applyBulkPatch('s1', 'o1', { ...PATCH, customerName: 'Asha Verma' }, ACTOR);
    expect((orderUpdate.mock.calls[0]![0].data as AnyArgs).recipientName).toBe('Asha Verma');
  });

  it('create with the setting ON adds the code', async () => {
    const { svc, orderCreate } = makeService({ namePrefix: true, sellerInitials: 'MST' });
    await svc.create('s1', baseDto({ recipientName: 'Syed Talha Islam' }), ACTOR, CTX);
    expect((orderCreate.mock.calls[0]![0].data as AnyArgs).recipientName).toBe(
      'MST Syed Talha Islam',
    );
  });
});

describe('OrderService.create — the credit gate', () => {
  it('refuses an overdrawn seller BEFORE anything is written', async () => {
    // Checked at create because it is the last point where nothing is
    // committed: at confirmation an agent finds out with the customer on
    // the line, at dispatch the goods are already picked.
    const { svc, orderCreate } = makeService({ overdrawn: true });

    await expect(svc.create('s1', baseDto(), ACTOR, CTX)).rejects.toMatchObject({
      response: { code: 'WALLET_OVERDRAWN' },
    });
    expect(orderCreate).not.toHaveBeenCalled();
  });

  it('asks about credit on every create, so the CSV path is covered too', async () => {
    // The importer reaches this same method with no screen in front of
    // it. A gate in the controller would have missed it entirely.
    const { svc, assertCanPlaceOrder } = makeService();
    await svc.create('s1', baseDto(), ACTOR, CTX);
    expect(assertCanPlaceOrder).toHaveBeenCalledWith('s1');
  });
});

describe('OrderService.create', () => {
  it('creates a DRAFT order, tx-wrapped, with full snapshot and no reservation (ORD-10)', async () => {
    const { svc, orderCreate, numbering, customers, events, addressCache, audit } = makeService();

    await svc.create('s1', baseDto(), ACTOR, CTX);

    const data = orderCreate.mock.calls[0]![0].data as AnyArgs;
    expect(data.status).toBe(OrderStatus.DRAFT);
    expect(data.source).toBe(OrderSource.MANUAL);
    expect(data.orderNumber).toBe('SD-2026-26-000001');
    expect(data.recipientStateProvince).toBe('Karnataka'); // canonical from validator
    expect(data.placedAt).toBeInstanceOf(Date);

    // Item snapshot copied from the catalog read boundary.
    const items = (data.items as { create: AnyArgs[] }).create;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      variantId: 'v1',
      skuCode: 'SKU-1',
      productName: 'Cotton Tee',
      variantLabel: 'Red / M',
      imageUrl: 'https://cdn/x.jpg',
      quantity: 2,
      unitWeightGrams: 500,
    });
    // qtyReserved is NOT set here — it stays at its schema 0 default.
    expect(items[0]).not.toHaveProperty('qtyReserved');

    // Number allocated inside the tx; collaborators all ran in-tx.
    expect(numbering.nextOrderNumber).toHaveBeenCalledTimes(1);
    expect(customers.findOrCreate).toHaveBeenCalledTimes(1);
    expect(customers.recordNewOrder).toHaveBeenCalledWith(
      expect.anything(),
      'c1',
      expect.any(Date),
    );
    expect(events.created).toHaveBeenCalledTimes(1);
    expect(addressCache.recordAddress).toHaveBeenCalledTimes(1); // MANUAL feeds cache
    expect(audit.log).toHaveBeenCalledTimes(1);
  });

  it('derives declaredValue and totalWeight from item snapshots when omitted', async () => {
    const { svc, orderCreate } = makeService();
    await svc.create('s1', baseDto(), ACTOR, CTX);
    const data = orderCreate.mock.calls[0]![0].data as AnyArgs;
    expect((data.declaredValueInr as Prisma.Decimal).toString()).toBe('400'); // 200 × 2
    expect(data.totalWeightGrams).toBe(1000); // 500 × 2
  });

  // Owner, 2026-10-27: CATALOGUE FIRST, the stated weight only when the
  // catalogue is silent. This reverses the earlier "explicit beats catalogue".
  it('weight: the catalogue wins when the variant HAS a weight and the row states one', async () => {
    const { svc, orderCreate } = makeService();
    await svc.create('s1', baseDto({ totalWeightGrams: 9999 }), ACTOR, CTX);
    expect((orderCreate.mock.calls[0]![0].data as AnyArgs).totalWeightGrams).toBe(1000);
  });
  it('weight: the stated figure lands when the variant has NO weight', async () => {
    const { svc, orderCreate } = makeService({
      variants: new Map([['v1', resolvedVariant({ weightGrams: null })]]),
    });
    await svc.create('s1', baseDto({ totalWeightGrams: 170 }), ACTOR, CTX);
    expect((orderCreate.mock.calls[0]![0].data as AnyArgs).totalWeightGrams).toBe(170);
  });
  it('weight: neither stated nor in the catalogue stays null (no invented default)', async () => {
    const { svc, orderCreate } = makeService({
      variants: new Map([['v1', resolvedVariant({ weightGrams: null })]]),
    });
    await svc.create('s1', baseDto(), ACTOR, CTX);
    expect((orderCreate.mock.calls[0]![0].data as AnyArgs).totalWeightGrams).toBeNull();
  });

  it('does NOT feed the address cache for non-MANUAL sources', async () => {
    const { svc, addressCache } = makeService();
    await svc.create('s1', baseDto(), ACTOR, CTX, { source: OrderSource.BULK_UPLOAD });
    expect(addressCache.recordAddress).not.toHaveBeenCalled();
  });

  it('rejects an archived variant (catalog rule #8)', async () => {
    const { svc } = makeService({
      variants: new Map([['v1', resolvedVariant({ status: 'ARCHIVED' })]]),
    });
    await expect(svc.create('s1', baseDto(), ACTOR, CTX)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects a variant owned by another seller', async () => {
    const { svc } = makeService({
      variants: new Map([['v1', resolvedVariant({ sellerId: 'other' })]]),
    });
    await expect(svc.create('s1', baseDto(), ACTOR, CTX)).rejects.toMatchObject({
      response: { code: 'VARIANT_NOT_FOUND' },
    });
  });

  it('requires codAmountInr > 0 for COD', async () => {
    const { svc } = makeService();
    const dto = baseDto();
    delete (dto as { codAmountInr?: number }).codAmountInr;
    await expect(svc.create('s1', dto, ACTOR, CTX)).rejects.toMatchObject({
      response: { code: 'COD_AMOUNT_REQUIRED' },
    });
  });

  it('forbids codAmountInr on PREPAID', async () => {
    const { svc } = makeService();
    await expect(
      svc.create(
        's1',
        baseDto({ paymentMode: PaymentMode.PREPAID, codAmountInr: 100 }),
        ACTOR,
        CTX,
      ),
    ).rejects.toMatchObject({ response: { code: 'COD_AMOUNT_NOT_ALLOWED' } });
  });

  it('creates a new order when the sellerOrderRef repeats (owner rule 2026-11-19)', async () => {
    const { svc } = makeService();
    const a = await svc.create('s1', baseDto({ sellerOrderRef: 'REF-1' }), ACTOR, CTX);
    const b = await svc.create('s1', baseDto({ sellerOrderRef: 'REF-1' }), ACTOR, CTX);
    expect(a).toBeDefined();
    expect(b).toBeDefined();
  });

  it('never throws DUPLICATE_SELLER_ORDER_REF, even on a stray P2002', async () => {
    const { svc, orderCreate } = makeService();
    orderCreate.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }),
    );
    await expect(
      svc.create('s1', baseDto({ sellerOrderRef: 'REF-1' }), ACTOR, CTX),
    ).rejects.not.toMatchObject({ response: { code: 'DUPLICATE_SELLER_ORDER_REF' } });
  });

  it('propagates address-validation failure before any write', async () => {
    const { svc, numbering } = makeService();
    // Re-wire the validator to throw.
    (
      svc as unknown as { addressValidation: { assertValid: jest.Mock } }
    ).addressValidation.assertValid = jest.fn(async () => {
      throw new BadRequestException('bad PIN');
    });
    await expect(svc.create('s1', baseDto(), ACTOR, CTX)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(numbering.nextOrderNumber).not.toHaveBeenCalled();
  });
});

function existingOrder(over: AnyArgs = {}): AnyArgs {
  return {
    id: 'o1',
    sellerId: 's1',
    orderNumber: 'SD-2026-26-000001',
    status: OrderStatus.DRAFT,
    customerId: 'c1',
    recipientName: 'Asha',
    recipientPhoneE164: '+919876543210',
    recipientAltPhoneE164: null,
    recipientEmail: null,
    recipientPostalCode: '560001',
    recipientStateProvince: 'Karnataka',
    recipientCountryCode: 'IN',
    paymentMode: PaymentMode.COD,
    codAmountInr: new Prisma.Decimal(999),
    items: [],
    ...over,
  };
}

describe('OrderService.submit', () => {
  it('moves DRAFT → PENDING_CONFIRMATION with a status event + CC-6 enqueue', async () => {
    const { svc, orderUpdate, events, enqueueOrder } = makeService({
      existing: existingOrder(),
    });
    await svc.submit('s1', 'o1', ACTOR, CTX);
    expect(orderUpdate.mock.calls[0]![0].data).toMatchObject({
      status: OrderStatus.PENDING_CONFIRMATION,
    });
    expect(events.statusChanged).toHaveBeenCalledTimes(1);
    expect(enqueueOrder).toHaveBeenCalledWith('o1', CTX);
  });

  it('rejects submit from a non-DRAFT status', async () => {
    const { svc } = makeService({
      existing: existingOrder({ status: OrderStatus.CONFIRMED }),
    });
    await expect(svc.submit('s1', 'o1', ACTOR, CTX)).rejects.toMatchObject({
      response: { code: 'NOT_SUBMITTABLE' },
    });
  });

  it('404s when the order is not owned / missing', async () => {
    const { svc } = makeService({ existing: null });
    await expect(svc.submit('s1', 'o1', ACTOR, CTX)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('OrderService.getBySellerOrderRef', () => {
  it('asks for the NEWEST still-editable order sharing the reference', async () => {
    const { svc, orderFindFirst } = makeService({ existing: { id: 'o2', status: 'DRAFT' } });
    const r = await svc.getBySellerOrderRef('s1', 'REF-1', 'store-1');
    expect(r).toMatchObject({ id: 'o2' });
    const args = (orderFindFirst.mock.calls as unknown as AnyArgs[][])[0]![0] as AnyArgs;
    expect(args.orderBy).toEqual({ createdAt: 'desc' });
    expect((args['where'] as AnyArgs)['status']).toEqual({
      in: [OrderStatus.DRAFT, OrderStatus.PENDING_CONFIRMATION],
    });
    expect((args['where'] as AnyArgs)['storeId']).toBe('store-1');
  });

  it('with a CSV match also requires the phone and PIN, and skips orders this upload handled', async () => {
    const { svc, orderFindFirst } = makeService({ existing: null });
    await svc.getBySellerOrderRef('s1', 'REF-1', undefined, {
      phoneE164: '+919876543210',
      postalCode: '560001',
      excludeIds: ['o1'],
    });
    const args = (orderFindFirst.mock.calls as unknown as AnyArgs[][])[0]![0] as AnyArgs;
    expect(args['where']).toMatchObject({
      recipientPhoneE164: '+919876543210',
      recipientPostalCode: '560001',
      id: { notIn: ['o1'] },
    });
  });
});

describe('OrderService.edit', () => {
  it('edits a DRAFT note and writes a note event', async () => {
    const { svc, orderUpdate, events } = makeService({ existing: existingOrder() });
    await svc.edit('s1', 'o1', { sellerNotes: 'rush' }, ACTOR, CTX);
    expect(orderUpdate.mock.calls[0]![0].data).toMatchObject({ sellerNotes: 'rush' });
    expect(events.note).toHaveBeenCalledTimes(1);
  });

  it('lets an edit set a reference another order already has (owner rule 2026-11-19)', async () => {
    const { svc, orderUpdate } = makeService({ existing: existingOrder() });
    await svc.edit('s1', 'o1', { sellerOrderRef: 'DUP-1' }, ACTOR, CTX);
    expect(orderUpdate.mock.calls[0]![0].data).toMatchObject({ sellerOrderRef: 'DUP-1' });
  });

  it('revalidates the address and persists canonical state on recipient edit', async () => {
    const { svc, orderUpdate, addressValidation } = makeService({
      existing: existingOrder({ status: OrderStatus.PENDING_CONFIRMATION }),
    });
    await svc.edit('s1', 'o1', { recipientCity: 'Mysuru' }, ACTOR, CTX);
    expect(addressValidation.assertValid).toHaveBeenCalledTimes(1);
    expect(orderUpdate.mock.calls[0]![0].data).toMatchObject({
      recipientCity: 'Mysuru',
      recipientStateProvince: 'Karnataka',
    });
  });

  it('allows items/economics edits in PENDING_CONFIRMATION', async () => {
    // The whole order is editable until the call confirms it: nothing is
    // committed before CONFIRMED — no reservation (ORD-10), no waybill
    // (CUR-2b), no shipment — and under flat pricing the persisted
    // charges do not depend on weight, COD or contents.
    const { svc, orderUpdate } = makeService({
      existing: existingOrder({ status: OrderStatus.PENDING_CONFIRMATION }),
    });
    await svc.edit('s1', 'o1', { isUrgent: true }, ACTOR, CTX);
    expect(orderUpdate.mock.calls[0]![0].data).toMatchObject({ isUrgent: true });
  });

  it('allows an items/economics edit DURING a call, and says so on the timeline', async () => {
    /*
      `EDIT_DURING_CALL` is GONE (owner decision 4, 2026-09-18). It
      refused the change; what it could not do was make the agent look
      again — the station held a copy of the order taken when the call
      was pulled, so an address could already be stale for reasons this
      guard never covered. The answer is the record plus a station that
      re-reads, not a refusal that cost a seller the ability to fix a
      wrong number at the one moment they find out it is wrong.
    */
    const { svc, orderUpdate, events } = makeService({
      existing: existingOrder({ status: OrderStatus.PENDING_CONFIRMATION }),
      activeCall: { assignedAgentId: 'agent-1', assignedAt: new Date() },
    });
    await svc.edit('s1', 'o1', { codAmountInr: 999 }, ACTOR, CTX);
    expect(orderUpdate).toHaveBeenCalled();
    // The note is the safeguard: whoever picks the order up later can see
    // it moved while somebody had the customer on the phone.
    expect(events.note.mock.calls[0]![2]).toContain('WHILE AN AGENT WAS ON THE CALL');
  });

  it('still allows a recipient correction mid-call', async () => {
    // An agent who has just been told the flat number is wrong wants it
    // fixed now. It describes the same order rather than replacing it.
    const { svc, orderUpdate } = makeService({
      existing: existingOrder({ status: OrderStatus.PENDING_CONFIRMATION }),
      activeCall: { assignedAgentId: 'agent-1', assignedAt: new Date() },
    });
    await svc.edit('s1', 'o1', { recipientAddressLine2: 'Flat 4B, not 4A' }, ACTOR, CTX);
    expect(orderUpdate.mock.calls[0]![0].data).toMatchObject({
      recipientAddressLine2: 'Flat 4B, not 4A',
    });
  });

  it('waiting in the queue is not a call', async () => {
    // Only an ASSIGNED entry blocks. Treating "waiting" as a call would
    // lock a seller out for as long as the queue is deep.
    const { svc, orderUpdate } = makeService({
      existing: existingOrder({ status: OrderStatus.PENDING_CONFIRMATION }),
      activeCall: null,
    });
    await svc.edit('s1', 'o1', { packageType: 'BOX' as never }, ACTOR, CTX);
    expect(orderUpdate.mock.calls[0]![0].data).toMatchObject({ packageType: 'BOX' });
  });

  it('re-links the customer when the recipient phone is corrected', async () => {
    const { svc, customers } = makeService({ existing: existingOrder() });
    await svc.edit('s1', 'o1', { recipientPhoneE164: '+919811111111' }, ACTOR, CTX);
    expect(customers.findOrCreate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ sellerId: 's1', phoneE164: '+919811111111' }),
    );
  });

  it('replaces the line set in DRAFT and recomputes derived totals', async () => {
    const { svc, orderUpdate, orderItemDeleteMany } = makeService({
      existing: existingOrder(),
    });
    await svc.edit('s1', 'o1', { items: [{ variantId: 'v1', quantity: 3 }] }, ACTOR, CTX);
    expect(orderItemDeleteMany).toHaveBeenCalledTimes(1);
    const data = orderUpdate.mock.calls[0]![0].data as AnyArgs;
    expect((data.declaredValueInr as Prisma.Decimal).toString()).toBe('600'); // 200 × 3
    expect(data.totalWeightGrams).toBe(1500); // 500 × 3
  });

  it('refuses to edit a CONFIRMED order (god-mode is separate)', async () => {
    const { svc } = makeService({
      existing: existingOrder({ status: OrderStatus.CONFIRMED }),
    });
    await expect(svc.edit('s1', 'o1', { sellerNotes: 'x' }, ACTOR, CTX)).rejects.toMatchObject({
      response: { code: 'NOT_EDITABLE' },
    });
  });

  it('rejects an empty edit', async () => {
    const { svc } = makeService({ existing: existingOrder() });
    await expect(svc.edit('s1', 'o1', {}, ACTOR, CTX)).rejects.toMatchObject({
      response: { code: 'NOTHING_TO_UPDATE' },
    });
  });
});

describe('OrderService.correctRecipientOnCall — an agent fixes the details mid-call', () => {
  const CALL = { assignmentId: 'call-1', agentId: 'agent-1' };
  const pending = (over: AnyArgs = {}): AnyArgs =>
    existingOrder({
      status: OrderStatus.PENDING_CONFIRMATION,
      recipientAddressLine1: '12 MG Road',
      recipientAddressLine2: 'Near the temple',
      recipientCity: 'Bengaluru',
      ...over,
    });

  it('DIRECT route: writes the fields and an order event naming before -> after and the call', async () => {
    const { svc, orderUpdate, events, audit } = makeService({ existing: pending() });
    await svc.correctRecipientOnCall(
      'o1',
      { recipientAddressLine1: '14 MG Road', recipientPostalCode: '560002' },
      CALL,
      CTX,
    );
    expect(orderUpdate.mock.calls[0]![0].data).toMatchObject({
      recipientAddressLine1: '14 MG Road',
      recipientPostalCode: '560002',
    });
    const [, orderId, description, actor, visible] = events.note.mock.calls[0]!;
    expect(orderId).toBe('o1');
    expect(description).toContain('call call-1');
    expect(description).toContain('Address: 12 MG Road → 14 MG Road');
    expect(description).toContain('PIN code: 560001 → 560002');
    expect(actor).toEqual({ type: ActorType.STAFF, id: 'agent-1' });
    expect(visible).toBe(true);
    expect((audit.log.mock.calls as unknown as unknown[][])[0]![0]).toMatchObject({
      metadata: expect.objectContaining({ correctedOnCall: true, assignmentId: 'call-1' }),
    });
  });

  it('a COURIER route (an AWB exists) is refused by name and nothing is written', async () => {
    const { svc, orderUpdate, events } = makeService({
      existing: pending(),
      liveShipment: { status: 'BOOKED', awbNumber: 'AWB123' },
    });
    await expect(
      svc.correctRecipientOnCall('o1', { recipientAddressLine1: '14 MG Road' }, CALL, CTX),
    ).rejects.toMatchObject({ response: { code: 'COURIER_MUST_ACCEPT_ADDRESS_CHANGE' } });
    expect(orderUpdate).not.toHaveBeenCalled();
    expect(events.note).not.toHaveBeenCalled();
  });

  it('a terminal order is refused', async () => {
    const { svc, orderUpdate } = makeService({
      existing: pending({ status: OrderStatus.CANCELLED }),
    });
    await expect(
      svc.correctRecipientOnCall('o1', { recipientAddressLine1: '14 MG Road' }, CALL, CTX),
    ).rejects.toMatchObject({ response: { code: 'NOT_EDITABLE' } });
    expect(orderUpdate).not.toHaveBeenCalled();
  });

  it('clearing address line 2 (the landmark) is refused', async () => {
    const { svc, orderUpdate } = makeService({ existing: pending() });
    await expect(
      svc.correctRecipientOnCall('o1', { recipientAddressLine2: '   ' }, CALL, CTX),
    ).rejects.toMatchObject({ response: { code: 'LANDMARK_REQUIRED' } });
    expect(orderUpdate).not.toHaveBeenCalled();
  });

  it('an empty city and state are accepted (ORD-5: they store the empty string)', async () => {
    const { svc, orderUpdate, addressValidation } = makeService({ existing: pending() });
    addressValidation.assertValid.mockResolvedValueOnce('');
    await svc.correctRecipientOnCall(
      'o1',
      { recipientCity: '', recipientStateProvince: '' },
      CALL,
      CTX,
    );
    expect(orderUpdate.mock.calls[0]![0].data).toMatchObject({
      recipientCity: '',
      recipientStateProvince: '',
    });
  });

  it('cannot change the phone: a smuggled phone is ignored and the customer is not re-linked', async () => {
    const { svc, orderUpdate, customers } = makeService({ existing: pending() });
    await svc.correctRecipientOnCall(
      'o1',
      { recipientCity: 'Mysuru', recipientPhoneE164: '+919811111111' } as never,
      CALL,
      CTX,
    );
    const data = orderUpdate.mock.calls[0]![0].data as AnyArgs;
    expect(data).not.toHaveProperty('recipientPhoneE164');
    expect(customers.findOrCreate).not.toHaveBeenCalled();
  });

  it('saving with nothing moved is refused rather than writing a noise event', async () => {
    const { svc, events } = makeService({ existing: pending() });
    await expect(
      svc.correctRecipientOnCall('o1', { recipientAddressLine1: '12 MG Road' }, CALL, CTX),
    ).rejects.toMatchObject({ response: { code: 'NOTHING_TO_UPDATE' } });
    expect(events.note).not.toHaveBeenCalled();
  });
});

describe('OrderService admin reads', () => {
  it('adminList is cross-seller by default (no sellerId in where)', async () => {
    const { svc, orderFindMany } = makeService();
    const res = await svc.adminList({});
    const arg = orderFindMany.mock.calls[0]![0] as { where: AnyArgs };
    expect(arg.where).toEqual({ deletedAt: null });
    expect(res).toMatchObject({ total: 1, page: 1, pageSize: 20 });
  });

  it('adminList narrows to one seller when sellerId is set', async () => {
    const { svc, orderFindMany } = makeService();
    await svc.adminList({ sellerId: 's9', status: OrderStatus.CONFIRMED });
    const arg = orderFindMany.mock.calls[0]![0] as { where: AnyArgs };
    expect(arg.where).toMatchObject({
      deletedAt: null,
      sellerId: 's9',
      status: OrderStatus.CONFIRMED,
    });
  });

  it('adminGetById returns the order (no seller scope)', async () => {
    const { svc } = makeService({ existing: existingOrder() });
    await expect(svc.adminGetById('o1')).resolves.toMatchObject({ id: 'o1' });
  });

  it('adminGetForDisplay swaps each line’s dead snapshot URL for a live presigned picture', async () => {
    const order = {
      ...existingOrder(),
      items: [
        { id: 'i1', variantId: 'v1', imageUrl: 'https://bucket/dead-1.jpg' },
        { id: 'i2', variantId: 'v2', imageUrl: 'https://bucket/dead-2.jpg' },
      ],
    };
    const { svc } = makeService({ existing: order as never });
    const thumbs = jest.fn(async () => new Map([['v1', 'https://signed/v1?sig=x']]));
    (svc as unknown as { catalog: Record<string, unknown> }).catalog.thumbnailUrlsByVariant =
      thumbs;
    const view = await svc.adminGetForDisplay('o1');
    expect(thumbs).toHaveBeenCalledWith(['v1', 'v2']);
    expect(view.items.map((i) => i.imageUrl)).toEqual(['https://signed/v1?sig=x', null]);
  });

  it('adminGetById 404s a missing/soft-deleted order', async () => {
    const { svc } = makeService({ existing: null });
    await expect(svc.adminGetById('gone')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('OrderService.create — bulk options (commit 19/21 gap-fill)', () => {
  it('honors initialStatus=PENDING_CONFIRMATION + bulkUploadId + CC-6 enqueue', async () => {
    const { svc, orderCreate, events, enqueueOrder } = makeService();
    await svc.create('s1', baseDto(), ACTOR, CTX, {
      source: OrderSource.BULK_UPLOAD,
      initialStatus: OrderStatus.PENDING_CONFIRMATION,
      bulkUploadId: 'bulk-1',
    });
    const data = orderCreate.mock.calls[0]![0].data as AnyArgs;
    expect(data.status).toBe(OrderStatus.PENDING_CONFIRMATION);
    expect(data.bulkUploadId).toBe('bulk-1');
    // events.created carries the real initial status (not hardcoded DRAFT)
    expect(events.created.mock.calls[0]![4]).toBe(OrderStatus.PENDING_CONFIRMATION);
    // CC-6: a straight-to-PENDING_CONFIRMATION create joins the queue
    expect(enqueueOrder).toHaveBeenCalledTimes(1);
  });

  it('does NOT enqueue a DRAFT create (CC-6 only fires on PENDING_CONFIRMATION)', async () => {
    const { svc, enqueueOrder } = makeService();
    await svc.create('s1', baseDto(), ACTOR, CTX);
    expect(enqueueOrder).not.toHaveBeenCalled();
  });

  it('rejects an initialStatus other than DRAFT/PENDING_CONFIRMATION', async () => {
    const { svc } = makeService();
    await expect(
      svc.create('s1', baseDto(), ACTOR, CTX, {
        initialStatus: OrderStatus.CONFIRMED,
      }),
    ).rejects.toMatchObject({ response: { code: 'INVALID_INITIAL_STATUS' } });
  });
});

function patchableOrder(over: AnyArgs = {}): AnyArgs {
  return {
    id: 'o1',
    status: OrderStatus.PENDING_CONFIRMATION,
    recipientName: 'Asha',
    recipientPhoneE164: '+919876543210',
    recipientEmail: null,
    recipientAddressLine1: '12 MG Road',
    recipientAddressLine2: 'Near City Hospital',
    recipientLandmark: null,
    recipientCity: 'Bengaluru',
    recipientStateProvince: 'Karnataka',
    recipientPostalCode: '560001',
    recipientCountryCode: 'IN',
    codAmountInr: new Prisma.Decimal(999),
    paymentMode: PaymentMode.COD,
    advanceAmountInr: null,
    discountInr: null,
    // Derived from the one line (500g × 2, ₹200 × 2) so that an
    // identical re-upload recomputes to the same figures and stays a
    // genuine no-op.
    totalWeightGrams: 1000,
    declaredValueInr: new Prisma.Decimal(400),
    customerId: 'c1',
    items: [{ id: 'oi1', variantId: 'v1', quantity: 2, unitPriceInr: null }],
    ...over,
  };
}

const PATCH = {
  // One CSV order may carry several lines since 2026-09-29 (ORD-9
  // widened): rows sharing a reference are LINES of one order.
  lines: [{ productSku: 'SKU-1', quantity: 2 }],
  customerName: 'Asha',
  customerPhone: '+919876543210',
  addressLine1: '12 MG Road',
  addressLine2: 'Near City Hospital',
  city: 'Bengaluru',
  state: 'Karnataka',
  pinCode: '560001',
  codAmount: 999, // matches patchableOrder's codAmountInr so the
  // identical-re-upload case is genuinely a no-op
};

describe('OrderService.applyBulkPatch — a row that omits city/state', () => {
  it('leaves the stored locality ALONE rather than writing null', async () => {
    // This exact shape failed a whole CSV import in CI: `patch.city ??
    // null` put null into a NOT NULL column, so tx.order.update threw
    // and the upload came back FAILED. Omitting the key must mean
    // "don't touch", not "clear".
    const { svc, orderUpdate } = makeService({ existing: patchableOrder() });
    const { city: _c, state: _s, ...noLocality } = PATCH;
    const r = await svc.applyBulkPatch('s1', 'o1', noLocality, ACTOR);

    expect(r).toBe('UNCHANGED');
    expect(orderUpdate).not.toHaveBeenCalled();
  });

  it('does not blank a locality the first upload got right', async () => {
    // The softer version of the same bug: writing '' instead of null
    // would not throw, it would quietly erase "Karnataka".
    const { svc, orderUpdate } = makeService({ existing: patchableOrder() });
    const { city: _c, state: _s, ...noLocality } = PATCH;
    await svc.applyBulkPatch('s1', 'o1', { ...noLocality, customerName: 'Asha Verma' }, ACTOR);

    const data = orderUpdate.mock.calls[0]![0].data as AnyArgs;
    expect(data).not.toHaveProperty('recipientCity');
    expect(data).not.toHaveProperty('recipientStateProvince');
    expect(data.recipientName).toBe('Asha Verma'); // the real edit still lands
  });

  it('still applies a city/state the row DOES carry', async () => {
    const { svc, orderUpdate } = makeService({ existing: patchableOrder() });
    await svc.applyBulkPatch('s1', 'o1', { ...PATCH, city: 'Mysuru' }, ACTOR);
    const data = orderUpdate.mock.calls[0]![0].data as AnyArgs;
    expect(data.recipientCity).toBe('Mysuru');
  });
});

describe('OrderService.applyBulkPatch — ORD-9 (commit 21 gap-fill)', () => {
  it('returns UNCHANGED for an identical re-upload (no write)', async () => {
    const { svc, orderUpdate } = makeService({ existing: patchableOrder() });
    const r = await svc.applyBulkPatch('s1', 'o1', { ...PATCH }, ACTOR);
    expect(r).toBe('UNCHANGED');
    expect(orderUpdate).not.toHaveBeenCalled();
  });

  it('PATCHes a changed recipient field + writes a note event', async () => {
    const { svc, orderUpdate, events } = makeService({ existing: patchableOrder() });
    const r = await svc.applyBulkPatch('s1', 'o1', { ...PATCH, city: 'Mysuru' }, ACTOR);
    expect(r).toBe('PATCHED');
    expect((orderUpdate.mock.calls[0]![0].data as AnyArgs).recipientCity).toBe('Mysuru');
    expect(events.note).toHaveBeenCalledTimes(1);
  });

  it('re-resolves the per-seller customer when the phone changes', async () => {
    const { svc, customers } = makeService({ existing: patchableOrder() });
    await svc.applyBulkPatch('s1', 'o1', { ...PATCH, customerPhone: '+919800000000' }, ACTOR);
    expect(customers.findOrCreate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ phoneE164: '+919800000000' }),
    );
  });

  it('re-snapshots the line when the SKU moves', async () => {
    const v2 = resolvedVariant({ variantId: 'v2', skuCode: 'SKU-2' });
    const { svc, orderItemDeleteMany, orderUpdate, catalog } = makeService({
      existing: patchableOrder(),
      variants: new Map([['v2', v2]]),
    });
    (catalog.getVariantBySku as jest.Mock).mockResolvedValueOnce(v2);
    const r = await svc.applyBulkPatch(
      's1',
      'o1',
      { ...PATCH, lines: [{ productSku: 'SKU-2', quantity: 2 }] },
      ACTOR,
    );
    expect(r).toBe('PATCHED');
    // A full REPLACE, as `edit` does it — the patch has to be able to add
    // a line, drop one and move a SKU in one pass now that a CSV order
    // may carry several. Safe only here: this method admits DRAFT and
    // PENDING_CONFIRMATION alone, and nothing is reserved before
    // confirmation (ORD-10).
    expect(orderItemDeleteMany).toHaveBeenCalledTimes(1);
    const data = orderUpdate.mock.calls[0]![0].data as AnyArgs;
    const created = (data.items as { create: AnyArgs[] }).create;
    expect(created).toHaveLength(1);
    expect(created[0]?.variantId).toBe('v2');
  });

  it('places the SECOND line of a two-line CSV order rather than overwriting the first', async () => {
    // The bug this closes: Delhivery's template expresses a two-item
    // order by repeating its Sale Order Number, and the second row used
    // to find the first order by that reference and replace its only
    // line. A two-item order silently became a one-item order carrying
    // the LAST row's SKU.
    const v2 = resolvedVariant({ variantId: 'v2', skuCode: 'SKU-2' });
    const { svc, orderUpdate, catalog } = makeService({
      existing: patchableOrder(),
      variants: new Map([
        ['v1', resolvedVariant()],
        ['v2', v2],
      ]),
    });
    (catalog.getVariantBySku as jest.Mock)
      .mockResolvedValueOnce(resolvedVariant())
      .mockResolvedValueOnce(v2);
    const r = await svc.applyBulkPatch(
      's1',
      'o1',
      {
        ...PATCH,
        lines: [
          { productSku: 'SKU-1', quantity: 2 },
          { productSku: 'SKU-2', quantity: 1 },
        ],
      },
      ACTOR,
    );
    expect(r).toBe('PATCHED');
    const data = orderUpdate.mock.calls[0]![0].data as AnyArgs;
    const created = (data.items as { create: AnyArgs[] }).create;
    expect(created.map((c) => c.variantId)).toEqual(['v1', 'v2']);
    // ...and the order's derived figures follow the whole set.
    expect((data.declaredValueInr as Prisma.Decimal).toNumber()).toBe(600);
    expect(data.totalWeightGrams).toBe(1500);
  });

  it('treats a REORDERED re-upload as unchanged', async () => {
    // Comparing the line SETS, sorted — a file whose rows moved is not a
    // change, and writing an event for it would make every re-upload
    // look like an edit.
    const v2 = resolvedVariant({ variantId: 'v2', skuCode: 'SKU-2' });
    const { svc, orderUpdate, orderItemDeleteMany, catalog } = makeService({
      existing: patchableOrder({
        items: [
          { id: 'oi1', variantId: 'v1', quantity: 2, unitPriceInr: null },
          { id: 'oi2', variantId: 'v2', quantity: 1, unitPriceInr: null },
        ],
        declaredValueInr: new Prisma.Decimal(600),
        totalWeightGrams: 1500,
      }),
      variants: new Map([
        ['v1', resolvedVariant()],
        ['v2', v2],
      ]),
    });
    (catalog.getVariantBySku as jest.Mock)
      .mockResolvedValueOnce(v2)
      .mockResolvedValueOnce(resolvedVariant());
    const r = await svc.applyBulkPatch(
      's1',
      'o1',
      {
        ...PATCH,
        lines: [
          { productSku: 'SKU-2', quantity: 1 },
          { productSku: 'SKU-1', quantity: 2 },
        ],
      },
      ACTOR,
    );
    expect(r).toBe('UNCHANGED');
    expect(orderItemDeleteMany).not.toHaveBeenCalled();
    expect(orderUpdate).not.toHaveBeenCalled();
  });

  it('a stated Prepaid clears the collectable rather than leaving a COD behind', async () => {
    const { svc, orderUpdate } = makeService({ existing: patchableOrder() });
    const r = await svc.applyBulkPatch(
      's1',
      'o1',
      { ...PATCH, paymentMode: PaymentMode.PREPAID },
      ACTOR,
    );
    expect(r).toBe('PATCHED');
    const data = orderUpdate.mock.calls[0]![0].data as AnyArgs;
    expect(data.paymentMode).toBe(PaymentMode.PREPAID);
    expect(data.codAmountInr).toBeNull();
  });

  it('refuses to patch a CONFIRMED+ order', async () => {
    const { svc } = makeService({
      existing: patchableOrder({ status: OrderStatus.CONFIRMED }),
    });
    await expect(svc.applyBulkPatch('s1', 'o1', { ...PATCH }, ACTOR)).rejects.toMatchObject({
      response: { code: 'BULK_PATCH_NOT_ALLOWED' },
    });
  });

  it('404s a missing order', async () => {
    const { svc } = makeService({ existing: null });
    await expect(svc.applyBulkPatch('s1', 'gone', { ...PATCH }, ACTOR)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('rejects an unresolvable SKU', async () => {
    const { svc, catalog } = makeService({ existing: patchableOrder() });
    (catalog.getVariantBySku as jest.Mock).mockResolvedValueOnce(null);
    await expect(svc.applyBulkPatch('s1', 'o1', { ...PATCH }, ACTOR)).rejects.toMatchObject({
      response: { code: 'VARIANT_NOT_FOUND' },
    });
  });
});

describe('OrderService.list — the parcel on each row', () => {
  it('asks for the whole page of shipments in ONE call, and nulls an order with none', async () => {
    const { svc, orderFindMany, summariesForOrders } = makeService();
    orderFindMany.mockResolvedValueOnce([{ id: 'o1' }, { id: 'o2' }, { id: 'o3' }]);
    summariesForOrders.mockResolvedValueOnce(
      new Map([['o2', { awbNumber: 'W1', courierCode: 'manual', manualCourierName: 'Pathao' }]]),
    );
    const out = await svc.list('s1', { pageSize: 3 } as never);
    expect(summariesForOrders).toHaveBeenCalledTimes(1);
    expect(summariesForOrders).toHaveBeenCalledWith(['o1', 'o2', 'o3']);
    expect(out.items.map((i) => i.shipment === null)).toEqual([true, false, true]);
  });
});

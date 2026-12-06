import { ConflictException } from '@nestjs/common';
import { OrderStatus, ShipmentStatus } from '@skydrop/db';
import { DispatchHandoffService } from '../../src/modules/courier-dispatch/services/dispatch-handoff.service';
import { RelabelService } from '../../src/modules/warehouse-pack/services/relabel.service';

/**
 * A REBOOKED box goes round the floor again (owner, 2026-12-06: "send
 * them to print and pack station again, as we need to do the same
 * printing, packing, handover and all again").
 *
 * Printing → the pack station's RE-LABEL scan → Handover. Pins that the
 * re-label moves NO stock and no order status (the goods left at the
 * first pack), that the old cancelled label is refused by name, and that
 * the handover hands the box over without dispatching the order twice.
 */
type AnyArgs = Record<string, unknown>;
const STAFF = '0198f3c2-0000-7000-8000-0000000staff';

describe('RelabelService — the pack station re-label scan', () => {
  function make(row: AnyArgs | null, oldExists = false) {
    const updateMany = jest.fn(async () => ({ count: 1 }));
    const log = jest.fn(async () => 'a');
    const findFirst = jest.fn(async (args: { where: AnyArgs }) =>
      'supersededAt' in args.where && (args.where.supersededAt as AnyArgs | null) !== null
        ? oldExists
          ? { id: 'old' }
          : null
        : row,
    );
    const svc = new RelabelService(
      { client: { shipment: { findFirst, updateMany } } } as never,
      { log } as never,
    );
    return { svc, updateMany, log };
  }
  const rebooked = (over: AnyArgs = {}) => ({
    id: 'new',
    shipmentNumber: 'SHP-2',
    status: ShipmentStatus.CREATED,
    supersedesShipmentId: 'old',
    labelPrintedAt: new Date(),
    packCompletedAt: null,
    orderShipments: [
      { order: { orderNumber: 'SD-2026-26-000650', status: OrderStatus.DISPATCHED } },
    ],
    ...over,
  });

  it('stamps the box packed — and moves nothing else', async () => {
    const { svc, updateMany, log } = make(rebooked());
    const r = await svc.relabel('NEWAWB', STAFF);
    expect(r.alreadyRelabelled).toBe(false);
    const call = (updateMany.mock.calls[0] as unknown as [{ where: AnyArgs; data: AnyArgs }])[0];
    expect(call.where).toMatchObject({ id: 'new', packCompletedAt: null });
    expect(Object.keys(call.data).sort()).toEqual(['packCompletedAt', 'packedByStaffId']);
    expect((log.mock.calls[0] as unknown as [{ metadata: AnyArgs }])[0].metadata.stockMoved).toBe(
      false,
    );
  });

  it('refuses the OLD, cancelled label by name', async () => {
    const { svc } = make(null, true);
    await expect(svc.relabel('OLDAWB', STAFF)).rejects.toMatchObject({
      response: { code: 'OLD_LABEL_SCANNED' },
    });
  });

  it('refuses before the new label is printed, and an ordinary parcel', async () => {
    await expect(
      make(rebooked({ labelPrintedAt: null })).svc.relabel('X', STAFF),
    ).rejects.toMatchObject({
      response: { code: 'LABEL_NOT_PRINTED' },
    });
    await expect(
      make(rebooked({ supersedesShipmentId: null })).svc.relabel('X', STAFF),
    ).rejects.toMatchObject({ response: { code: 'NOT_A_REBOOKED_PARCEL' } });
  });
});

describe('DispatchHandoffService — handing over a rebooked box', () => {
  function make(scanned: AnyArgs) {
    const shipmentUpdateMany = jest.fn(async () => ({ count: 1 }));
    const transitionStatus = jest.fn(async () => ({ status: OrderStatus.DISPATCHED }));
    const svc = new DispatchHandoffService(
      {
        client: {
          shipment: {
            findFirst: jest.fn(async () => scanned),
            updateMany: shipmentUpdateMany,
            update: jest.fn(async () => ({})),
            findMany: jest.fn(async () => []),
          },
          systemSetting: { findUnique: jest.fn(async () => ({ valueBoolean: true })) },
          order: { findUnique: jest.fn(async () => ({ status: OrderStatus.DISPATCHED })) },
          $transaction: async (fn: (tx: unknown) => unknown) => fn({}),
        },
      } as never,
      { assertAllowed: async () => undefined } as never,
      { log: jest.fn(async () => 'a') } as never,
      { transitionStatus } as never,
      {
        advanceUnitsForShipment: jest.fn(async () => 0),
        countForShipment: jest.fn(async () => 0),
      } as never,
      {
        assertNotBlocked: jest.fn(async () => undefined),
        assertParcelNotOnHold: jest.fn(async () => undefined),
        refuseDuplicate: jest.fn(async () => {
          throw new ConflictException('dup');
        }),
      } as never,
    );
    return { svc, shipmentUpdateMany, transitionStatus };
  }
  const box = (over: AnyArgs = {}) => ({
    id: 'new',
    shipmentNumber: 'SHP-2',
    handoverScannedAt: null,
    handoverScannedBy: null,
    status: ShipmentStatus.CREATED,
    manifestId: null,
    supersedesShipmentId: 'old',
    packCompletedAt: new Date(),
    orderShipments: [
      { orderId: 'o1', order: { status: OrderStatus.DISPATCHED, sellerId: 'seller' } },
    ],
    ...over,
  });

  it('hands the box over without dispatching the order a second time', async () => {
    const { svc, shipmentUpdateMany, transitionStatus } = make(box());
    const r = await svc.recordHandoverScan('NEWAWB', STAFF);
    expect(r.dispatched).toBe(true);
    expect(transitionStatus).not.toHaveBeenCalled();
    const handed = shipmentUpdateMany.mock.calls.find(
      (c) =>
        ((c as unknown as [{ data: AnyArgs }])[0].data.status as string) ===
        ShipmentStatus.HANDED_TO_COURIER,
    );
    expect(handed).toBeDefined();
  });

  it('refuses a rebooked box whose new label is not on yet', async () => {
    const { svc, transitionStatus } = make(box({ packCompletedAt: null }));
    await expect(svc.recordHandoverScan('NEWAWB', STAFF)).rejects.toMatchObject({
      response: { code: 'REBOOKED_NOT_RELABELLED' },
    });
    expect(transitionStatus).not.toHaveBeenCalled();
  });

  it('a rebooked box whose order is still PACKED dispatches the ordinary way', async () => {
    const { svc, transitionStatus } = make(
      box({
        orderShipments: [{ orderId: 'o1', order: { status: OrderStatus.PACKED, sellerId: 's' } }],
      }),
    );
    await svc.recordHandoverScan('NEWAWB', STAFF);
    expect(transitionStatus).toHaveBeenCalledTimes(1);
  });
});

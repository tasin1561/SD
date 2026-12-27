import { ConflictException } from '@nestjs/common';
import type { CourierOpsDispatchService } from '../../src/modules/courier-ops/services/courier-ops-dispatch.service';
import { CourierCancelledWaybillService } from '../../src/modules/courier-catch-up/services/courier-cancelled-waybill.service';
import {
  COURIER_CANCELLED_REASON,
  ScanBlockService,
} from '../../src/modules/system-issues/services/scan-block.service';
import { SHIPROCKET_STATUS_MAP } from '../../src/modules/courier-shiprocket/types/shiprocket.types';
import type { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import type { SystemIssueService } from '../../src/modules/system-issues/services/system-issue.service';

describe('Shiprocket cancel spellings (27 Dec 2026)', () => {
  it('reads their one-L "canceled" and the async "cancellation requested" as CANCELLED', () => {
    expect(SHIPROCKET_STATUS_MAP['canceled']).toBe('CANCELLED');
    expect(SHIPROCKET_STATUS_MAP['cancellation requested']).toBe('CANCELLED');
    expect(SHIPROCKET_STATUS_MAP['cancelled']).toBe('CANCELLED');
  });
});

describe('CourierCancelledWaybillService.sweep', () => {
  function make(rows: unknown[], openKeys: string[], panel: unknown[] = [], label = 'NEW') {
    const opsDispatch = {
      readParcelStatus: jest.fn(async () => ({ label, standing: 'BOOKABLE' })),
    };
    const raised: unknown[] = [];
    const resolved: string[] = [];
    const prisma = {
      client: {
        $queryRaw: jest.fn(async () => rows),
        shipment: { findMany: jest.fn(async () => panel) },
        systemIssue: {
          findMany: jest.fn(async () => openKeys.map((dedupeKey) => ({ dedupeKey }))),
        },
      },
    };
    const scanBlock = {
      holdCourierCancelled: jest.fn(async (i: unknown) => {
        raised.push(i);
      }),
      releaseCourierCancelled: jest.fn(async (id: string) => {
        resolved.push(id);
      }),
    };
    const svc = new CourierCancelledWaybillService(
      prisma as unknown as PrismaService,
      scanBlock as unknown as ScanBlockService,
      opsDispatch as unknown as CourierOpsDispatchService,
    );
    return { svc, raised, resolved };
  }

  const row = {
    shipment_id: 's1',
    shipment_number: 'SH-1',
    awb_number: 'SF1',
    courier_code: 'shiprocket',
    order_number: 'SD-1',
    order_status: 'picked',
    event_at: new Date('2026-12-24T10:00:00Z'),
  };

  it('holds every live parcel whose latest courier scan says cancelled', async () => {
    const { svc, raised } = make([row], []);
    expect(await svc.sweep()).toEqual({ held: 1, released: 0 });
    expect(raised[0]).toMatchObject({ shipmentId: 's1', orderStatus: 'PICKED' });
  });

  it('releases a hold whose parcel is settled (cancelled, rebooked or collected)', async () => {
    const { svc, resolved } = make([row], ['courier-cancelled:s1', 'courier-cancelled:s2']);
    expect(await svc.sweep()).toEqual({ held: 1, released: 1 });
    expect(resolved).toEqual(['s2']);
  });

  it('catches a cancel the tracking feed never sent, from the courier panel status', async () => {
    const ship = {
      id: 's7',
      shipmentNumber: 'SH-7',
      awbNumber: 'SF7',
      courierCode: 'shiprocket',
      courierShipmentId: '123',
      courierAccountId: 'acc',
      orderShipments: [{ order: { orderNumber: 'SD-7', status: 'PACKED' } }],
    };
    const { svc, raised } = make([], [], [ship], 'CANCELED');
    expect(await svc.sweep()).toEqual({ held: 1, released: 0 });
    expect(raised[0]).toMatchObject({ shipmentId: 's7', orderStatus: 'PACKED' });
  });

  it('a live panel status raises nothing', async () => {
    const ship = {
      id: 's8',
      shipmentNumber: 'SH-8',
      awbNumber: 'SF8',
      courierCode: 'shiprocket',
      courierShipmentId: '124',
      courierAccountId: 'acc',
      orderShipments: [{ order: { orderNumber: 'SD-8', status: 'PICKED' } }],
    };
    const { svc } = make([], [], [ship], 'PICKUP SCHEDULED');
    expect(await svc.sweep()).toEqual({ held: 0, released: 0 });
  });

  it('never throws', async () => {
    const { svc } = make([], []);
    (svc as unknown as { prisma: { client: { $queryRaw: jest.Mock } } }).prisma.client.$queryRaw =
      jest.fn(async () => {
        throw new Error('db down');
      });
    await expect(svc.sweep()).resolves.toEqual({ held: 0, released: 0 });
  });
});

describe('ScanBlockService — a courier-cancelled hold at the benches', () => {
  it('refuses the parcel with words that say what happened and what to do', async () => {
    const prisma = {
      client: {
        systemIssue: {
          findFirst: jest.fn(async () => ({
            id: 'i1',
            metadata: { reason: COURIER_CANCELLED_REASON, shipmentNumber: 'SH-9' },
          })),
        },
      },
    };
    const svc = new ScanBlockService(
      prisma as unknown as PrismaService,
      {} as unknown as SystemIssueService,
    );
    const err = await svc.assertParcelNotOnHold('s9', 'HANDOVER').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictException);
    const body = (err as ConflictException).getResponse() as { code: string; message: string };
    expect(body.code).toBe('PARCEL_ON_HOLD');
    expect(body.message).toContain('cancelled the waybill');
    expect(body.message).toContain('/needs-a-person');
  });
});

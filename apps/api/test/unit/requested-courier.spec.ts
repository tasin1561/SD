/**
 * The courier a client asks for (owner, 2027-01-02): offered only to the
 * clients it is turned on for, the same answer at every door, and never a
 * guess about a word we do not know.
 */
import ExcelJS from 'exceljs';
import { StagedRowStatus } from '@skydrop/db';
import {
  courierCodeForRequest,
  parseRequestedCourier,
} from '../../src/modules/requested-courier/requested-courier';
import { RequestedCourierService } from '../../src/modules/requested-courier/requested-courier.service';
import { OrderCsvParserService } from '../../src/modules/order-csv-import/services/order-csv-parser.service';
import { OrderCsvImportService } from '../../src/modules/order-csv-import/services/order-csv-import.service';
import { StagedOrderRowService } from '../../src/modules/order-csv-import/services/staged-order-row.service';
import { buildOrderColumnGuide } from '../../src/modules/order-csv-import/order-csv-column-guide';
import { templateColumns } from '../../src/modules/order-csv-import/services/order-csv-import.service';
import {
  ORDER_CSV_REQUIRED_FIELDS,
  withoutRequestedCourier,
} from '../../src/modules/order-csv-import/order-csv-fields';
import { buildCsvExtras } from '../../src/modules/order-csv-import/order-csv-extras';

const U = undefined as never;

function choice(enabled: boolean, active = ['delhivery', 'shiprocket']): RequestedCourierService {
  return new RequestedCourierService(
    {
      client: { courier: { findMany: async () => active.map((code) => ({ code })) } },
    } as never,
    { resolve: async () => ({ value: enabled }) } as never,
  );
}

describe('the words', () => {
  it.each([
    ['Delhivery', 'DELHIVERY'],
    [' ship rocket ', 'SHIPROCKET'],
    ['Other', 'OTHER'],
    ['manual placement', 'OTHER'],
    ['DEFAULT', 'DEFAULT'],
  ])('%s → %s', (raw, want) => expect(parseRequestedCourier(raw)).toBe(want));

  it('a courier we do not know is refused, never guessed', () => {
    expect(parseRequestedCourier('Blue Dart')).toBeNull();
  });

  it('Other is the manual courier', () => expect(courierCodeForRequest('OTHER')).toBe('manual'));
});

describe('who may choose', () => {
  it('off: nothing is offered, and a choice is refused', async () => {
    const svc = choice(false);
    expect(await svc.optionsFor('s1')).toEqual({ enabled: false, options: [] });
    await expect(svc.resolveForOrder('s1', 'SHIPROCKET')).rejects.toMatchObject({
      response: { code: 'COURIER_CHOICE_NOT_ENABLED' },
    });
  });

  it('off: Default and nothing stay allowed, so every other order is untouched', async () => {
    const svc = choice(false);
    expect(await svc.resolveForOrder('s1', undefined)).toBeNull();
    expect(await svc.resolveForOrder('s1', 'DEFAULT')).toBeNull();
  });

  it('on: a courier switched off for new parcels is neither offered nor accepted', async () => {
    const svc = choice(true, ['delhivery']);
    expect((await svc.optionsFor('s1')).options).toEqual(['DEFAULT', 'DELHIVERY', 'OTHER']);
    await expect(svc.resolveForOrder('s1', 'SHIPROCKET')).rejects.toMatchObject({
      response: { code: 'REQUESTED_COURIER_SWITCHED_OFF' },
    });
    expect(await svc.resolveForOrder('s1', 'OTHER')).toBe('OTHER');
  });
});

describe('the upload', () => {
  const parser = new OrderCsvParserService();
  const svc = new OrderCsvImportService(U, U, U, U, U, U, U, U, U);
  const read = (csv: string) => {
    const p = parser.parse(Buffer.from(csv, 'utf8'));
    return { p, mapping: parser.detectMapping(p.headers).mapping };
  };

  it('the template has the column only for a client who may choose', () => {
    expect(svc.buildTemplate(false)).not.toMatch(/Courier\(Optional\)/);
    const { p, mapping } = read(svc.buildTemplate(true));
    expect(mapping.requestedCourier).toBe('Courier(Optional)');
    const { groups, rowErrors } = parser.groupRows(p.rows, mapping);
    expect(rowErrors).toEqual([]);
    expect(groups.map((g) => g.requestedCourier)).toEqual(['DELHIVERY', 'SHIPROCKET', 'DEFAULT']);
    // Every other column still lines up with its own values.
    expect(groups[0]).toMatchObject({ customerName: 'Asha Verma', pinCode: '560001' });
  });

  it('the Excel template offers the four names as a pick-list', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await svc.buildTemplateXlsx(true)) as unknown as ExcelJS.Buffer);
    const ws = wb.worksheets[0]!;
    expect(ws.getCell('C1').value).toBe('Courier(Optional)');
    expect(ws.getCell('C2').dataValidation?.formulae).toEqual([
      '"Default,Delhivery,Shiprocket,Other"',
    ]);
  });

  it('the column guide lists it only for a client who may choose', () => {
    const fields = (on: boolean) =>
      buildOrderColumnGuide(
        templateColumns(on),
        ORDER_CSV_REQUIRED_FIELDS,
        {} as never,
      ).columns.map((c) => c.field);
    expect(fields(true)).toContain('requestedCourier');
    expect(fields(false)).not.toContain('requestedCourier');
  });

  it('an unknown courier fails that row by name', () => {
    const { p, mapping } = read(svc.buildTemplate(true).replace('Delhivery', 'Blue Dart'));
    const { rowErrors } = parser.groupRows(p.rows, mapping);
    expect(rowErrors).toHaveLength(1);
    expect(rowErrors[0]?.errors[0]).toMatchObject({ field: 'requestedCourier' });
  });

  it('off: the same file imports with the column left out, and says why', () => {
    const { p, mapping } = read(svc.buildTemplate(true).replace('Delhivery', 'Blue Dart'));
    const off = withoutRequestedCourier(mapping);
    expect(off.dropped).toBe('Courier(Optional)');
    const { groups, rowErrors } = parser.groupRows(p.rows, off.mapping);
    expect(rowErrors).toEqual([]);
    expect(groups.every((g) => g.requestedCourier === undefined)).toBe(true);
    const extras = buildCsvExtras([{ rowNumber: 2, raw: p.rows[0]! }], off.mapping);
    expect(extras?.rows[0]?.unused).toContainEqual({
      header: 'Courier(Optional)',
      value: 'Blue Dart',
      reason: 'we choose the courier for your orders',
    });
  });
});

describe('a row waiting to be fixed', () => {
  const data = {
    externalRef: 'R1',
    productSku: 'SKU-1',
    quantity: '1',
    customerName: 'Asha',
    customerPhone: '+919876543210',
    addressLine1: '12 MG Road',
    addressLine2: 'Near Hospital',
    city: 'Bengaluru',
    state: 'Karnataka',
    pinCode: '560001',
    codAmount: '500',
  };
  function make(enabled: boolean, courier: string) {
    const row = {
      id: 'r1',
      sellerId: 's1',
      uploadId: 'u1',
      rowNumber: 2,
      status: StagedRowStatus.NEEDS_INPUT,
      data: { ...data, requestedCourier: courier },
      problems: [],
    };
    const create = jest.fn<Promise<{ id: string }>, unknown[]>(async () => ({ id: 'o1' }));
    const prisma = {
      client: {
        stagedOrderRow: {
          findFirst: async () => row,
          findMany: async () => [row],
          update: async () => row,
        },
        productVariant: { findMany: async () => [{ id: 'v1', skuCode: 'SKU-1' }] },
      },
    };
    const svc = new StagedOrderRowService(
      prisma as never,
      { create } as never,
      undefined,
      choice(enabled),
    );
    return { svc, create };
  }

  it('carries the chosen courier onto the order', async () => {
    const { svc, create } = make(true, 'Shiprocket');
    await svc.importRow('s1', 'r1');
    expect(create.mock.calls[0]?.[1]).toMatchObject({ requestedCourier: 'SHIPROCKET' });
  });

  it('an unknown courier is a value to fix', async () => {
    const { svc } = make(true, 'Blue Dart');
    const [row] = await svc.list('s1');
    expect(row?.problems).toContainEqual(expect.objectContaining({ field: 'requestedCourier' }));
  });

  it('turned off since: not shown, not checked, not used', async () => {
    const { svc, create } = make(false, 'Blue Dart');
    const [row] = await svc.list('s1');
    expect(row?.data).not.toHaveProperty('requestedCourier');
    expect(row?.problems).toEqual([]);
    await svc.importRow('s1', 'r1');
    expect(create.mock.calls[0]?.[1]).not.toHaveProperty('requestedCourier');
  });
});

import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ListOrdersQueryDto } from '../../src/modules/order/dto/list-orders-query.dto';
import { StoreOrderListQueryDto } from '../../src/modules/reseller-order/dto/store-order-query.dto';
import { courierFilter } from '../../src/modules/order/services/order.service';

/** Owner, 2026-11-30: every order list filters by manual / Delhivery / Shiprocket. */
describe('order list — filter by courier', () => {
  it('matches the LIVE parcel only, so a retired attempt with another courier does not count', () => {
    expect(courierFilter('manual')).toEqual({
      orderShipments: { some: { shipment: { courierCode: 'manual', supersededAt: null } } },
    });
  });

  it.each([ListOrdersQueryDto, StoreOrderListQueryDto])(
    '%p accepts a courier code (empty = all) and refuses anything else',
    (Dto) => {
      for (const ok of ['manual', 'delhivery', 'shiprocket', '']) {
        expect(validateSync(plainToInstance(Dto, { courier: ok }))).toHaveLength(0);
      }
      for (const bad of ['Manual', "x' OR 1=1", 'a'.repeat(41)]) {
        expect(validateSync(plainToInstance(Dto, { courier: bad })).length).toBeGreaterThan(0);
      }
    },
  );
});

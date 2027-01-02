'use client';

import { useQuery } from '@tanstack/react-query';
import { useApiClient } from '@skydrop/auth/client';

/**
 * May this client choose the courier for an order, and which ones?
 *
 * Skydrop turns it on per client, and the SERVER answers (FE-2): every
 * screen reads this one query, so the choice is either everywhere or
 * nowhere. While the answer is loading or failed, nothing is offered and
 * the order goes with Default, which is what it did before this existed.
 */
export type RequestedCourier = 'DEFAULT' | 'DELHIVERY' | 'SHIPROCKET' | 'OTHER';

export interface CourierChoice {
  readonly enabled: boolean;
  readonly options: readonly RequestedCourier[];
}

const OFF: CourierChoice = { enabled: false, options: [] };

/** The word a spreadsheet cell carries for each choice. */
export const COURIER_CELL: Readonly<Record<RequestedCourier, string>> = {
  DEFAULT: 'Default',
  DELHIVERY: 'Delhivery',
  SHIPROCKET: 'Shiprocket',
  OTHER: 'Other',
};

export function useCourierChoice(): CourierChoice {
  const client = useApiClient();
  const q = useQuery({
    queryKey: ['seller-order-defaults', 'courier-choice'],
    queryFn: () => client.request<CourierChoice>('/api/seller/order-defaults/courier-choice'),
  });
  return q.data?.enabled === true ? q.data : OFF;
}

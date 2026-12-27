import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useApiClient } from '@skydrop/auth/client';
import { usePermission } from './use-permission';

/** Orders the courier is ahead of, and what catching them up would do. */
export interface CatchUpPreview {
  readonly total: number;
  readonly byCourier: Record<string, number>;
  readonly byFrom: Record<string, number>;
  readonly byWhere: Record<'in_transit' | 'delivered' | 'returning' | 'lost', number>;
  readonly toPack: number;
  readonly unitsOffShelf: number;
  readonly toDeliver: number;
  readonly chargesToBillInr: string;
  readonly codOnDeliveredInr: string;
  readonly notPickedYet: number;
  readonly notPickedYetSample: readonly string[];
  readonly enabled: boolean;
  readonly sample: ReadonlyArray<{
    orderNumber: string;
    courier: string;
    from: string;
    to: string;
    scanAt: string;
  }>;
}

export interface CatchUpRunResult {
  readonly processed: number;
  readonly moved: number;
  readonly stopped: ReadonlyArray<{ orderNumber: string; at: string; wanted: string }>;
  readonly remaining: number;
}

export const CATCH_UP_PERMISSION = 'orders.courier_catch_up';

export function useCatchUpPreview(): UseQueryResult<CatchUpPreview> {
  const client = useApiClient();
  const allowed = usePermission(CATCH_UP_PERMISSION);
  return useQuery({
    enabled: allowed,
    queryKey: ['courier-catch-up', 'preview'],
    queryFn: () => client.request<CatchUpPreview>('/api/admin/courier-catch-up/preview'),
  });
}

export function useCatchUpRun(): UseMutationResult<CatchUpRunResult, Error, { limit: number }> {
  const client = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) =>
      client.request<CatchUpRunResult>('/api/admin/courier-catch-up/run', {
        method: 'POST',
        body,
      }),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['courier-catch-up'] });
    },
  });
}

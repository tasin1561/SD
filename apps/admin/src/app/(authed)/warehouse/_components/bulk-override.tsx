'use client';

import { useMemo } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useApiClient } from '@skydrop/auth/client';
import { Checkbox } from '@skydrop/ui/app/checkbox';
import type { RowSelection } from '@skydrop/ui/app/data-table';
import type { BulkResponse, BulkTransport } from '@skydrop/ui/app/bulk-actions';
import type { WarehouseBulkAccess, WarehouseBulkResult } from '@skydrop/api-client';
import './bulk-override.css';

/**
 * Super-admin bulk pack / bulk handover (owner, 2026-12-03; server LBL-4a).
 *
 * Shared by the Pack station and Handover lists. Everything after the tick —
 * the sticky bar, the confirm step with its reason, the idempotency key, the
 * results sheet — is the app's own `BulkActions`; this file only adds what
 * those two lists need around it.
 *
 * The buttons exist only for a super admin: the server answers `allowed`
 * from the person's ROLES, and refuses everyone else with SUPER_ADMIN_ONLY
 * whatever this screen shows (FE-2: the UI never decides the policy).
 */
export function useBulkOverrideAccess(): boolean {
  const client = useApiClient();
  const q = useQuery({
    queryKey: ['warehouse-bulk', 'access'],
    // Who is a super admin changes when roles are edited, not per minute.
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: () => client.request<WarehouseBulkAccess>('/api/admin/warehouse/bulk/access'),
  });
  return q.data?.allowed === true;
}

/**
 * The bar speaks orders (`orderId` / `rowId`); this server answers
 * `shipmentId`. Renamed here so the results sheet can name every parcel.
 */
export function useBulkOverrideTransport(): BulkTransport {
  const client = useApiClient();
  return useMemo<BulkTransport>(
    () => ({
      post: async (path, body) => {
        const r = await client.request<WarehouseBulkResult>(path, { method: 'POST', body });
        const out: BulkResponse = {
          done: r.done,
          skipped: r.skipped,
          failed: r.failed,
          replayed: r.replayed,
          results: r.results.map((x) => ({
            rowId: x.shipmentId,
            outcome: x.outcome,
            ...(x.code === undefined ? {} : { code: x.code }),
            ...(x.message === undefined ? {} : { message: x.message }),
          })),
        };
        return out;
      },
      download: (path, body) => client.requestStream(path, { method: 'POST', body }),
    }),
    [client],
  );
}

/** "Select all" above a bench list. Visible at every width: these lists have no header row. */
export function BulkSelectAll({
  selection,
  label,
  hint,
}: {
  readonly selection: RowSelection;
  readonly label: string;
  readonly hint?: ReactNode;
}): ReactElement {
  return (
    <div className="wh-bulk-all">
      <Checkbox
        checked={selection.allState === true}
        indeterminate={selection.allState === 'indeterminate'}
        onChange={(e) => selection.toggleAll(e.currentTarget.checked)}
        label={label}
      />
      {hint === undefined ? null : <span className="wh-bulk-all__hint">{hint}</span>}
    </div>
  );
}

/**
 * One list row with a tick in front. The tick is its own 44px target, so
 * the row's own links (the AWB copy) keep working; a ticked row is tinted
 * and gains an accent bar on its leading edge.
 */
export function BulkTick({
  selection,
  id,
  label,
  children,
}: {
  readonly selection: RowSelection;
  readonly id: string;
  /** The row's accessible name for the tick, e.g. its AWB. */
  readonly label: string;
  readonly children: ReactNode;
}): ReactElement {
  const on = selection.isSelected(id);
  return (
    <div className="wh-bulk-row" data-on={on ? '1' : undefined}>
      <span className="wh-bulk-row__tick">
        <Checkbox
          checked={on}
          onChange={(e) => selection.toggle(id, e.currentTarget.checked)}
          label={label}
          hideLabel
        />
      </span>
      <div className="wh-bulk-row__body">{children}</div>
    </div>
  );
}

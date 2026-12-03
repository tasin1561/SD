'use client';

import { AwbCopy } from '@skydrop/ui/app/awb-copy';
import { useState } from 'react';
import type { ReactElement } from 'react';
import { useRowSelection } from '@skydrop/ui/app/data-table';
import { BulkActions, type BulkActionDef } from '@skydrop/ui/app/bulk-actions';
import { EmptyState, ErrorState } from '@skydrop/ui/app/empty-state';
import { SkeletonRows } from '@skydrop/ui/app/skeleton';
import { ListRow } from '@skydrop/ui/app/list-row';
import { StatusChip } from '@skydrop/ui/app/status-chip';
import { Package, Truck } from 'lucide-react';
import '../../_components/benches.css';
import { useHandoverQueue, type WaitingHandover } from '@/lib/ops-hooks';
import { useParcelLastTouch, type ParcelLastTouch } from '@/lib/activity-hooks';
import { actorLabel, clockTime } from '@/lib/activity-format';
import { useT } from '@/i18n/client';
import { richMessage } from '@/i18n/client';
import { serverVerdict } from '@/lib/server-verdict';
import {
  BulkSelectAll,
  BulkTick,
  useBulkOverrideAccess,
  useBulkOverrideTransport,
} from '../../_components/bulk-override';

/**
 * What is standing at the bench, waiting for a van.
 *
 * The question a loader actually asks — "is that everything?" — was
 * unanswerable here: the bench had a scan box and a list of what had
 * already been done, so the only way to know what was LEFT was to count
 * boxes on the floor. It draws from the same `HANDOVER_READY` set the
 * scan enforces, so it can never offer a parcel the scan would refuse.
 *
 * A parcel already scanned stays on the list, marked, until it is
 * dispatched. Removing rows as they are scanned makes the remaining pile
 * impossible to check against — and a half-loaded van is precisely when
 * somebody needs to.
 */
export function HandoverQueue(): ReactElement {
  const t = useT();

  const q = useHandoverQueue();
  // One line per row: who was last at this parcel. Several packers work
  // in parallel, so the loader holding a box wants to know whose box it
  // was before asking anybody anything. One request for the whole list.
  const lastTouch = useParcelLastTouch((q.data ?? []).map((w) => w.shipmentId));

  // Super admin only (owner, 2026-12-03): hand ONE courier's ticked parcels
  // over in one click. One courier per click because one van takes them;
  // a parcel already scanned at the door is not offered again.
  const mayBulk = useBulkOverrideAccess();
  const transport = useBulkOverrideTransport();
  const open = (q.data ?? []).filter((w) => w.handoverScannedAtIso === null);
  const couriers = courierCounts(open);
  const [picked, setPicked] = useState<string | null>(null);
  const courier =
    picked !== null && couriers.some((c) => c.code === picked)
      ? picked
      : (couriers[0]?.code ?? null);
  const tickable = open.filter((w) => w.courierCode === courier);
  const selection = useRowSelection(tickable.map((w) => w.shipmentId));
  const courierName = courier === null ? '' : courierLabel(courier);
  const bulkHandover: BulkActionDef = {
    id: 'bulk-handover',
    label: t('warehouseBulk.handAct', { courier: courierName }),
    icon: <Truck size={14} />,
    danger: true,
    kind: 'post',
    path: '/api/admin/warehouse/bulk/handover',
    idsKey: 'shipmentIds',
    withKey: true,
    confirm: {
      // `{n}` is left in for the bar, which puts the count there.
      title: t('warehouseBulk.handTitle', { n: '{n}', courier: courierName }),
      consequence: t('warehouseBulk.handConsequence'),
      confirmLabel: t('warehouseBulk.handConfirm'),
      // Shown in the dialog, so the person confirms WHICH van, and sent as
      // `courierCode`: any parcel of another courier is refused per parcel.
      fields: [
        {
          kind: 'select',
          name: 'courierCode',
          label: t('warehouseBulk.courier'),
          options: courier === null ? [] : [{ value: courier, label: courierName }],
        },
      ],
    },
  };

  // The bar sits at ONE place in the tree whatever the list shows: handing
  // over the last parcels empties the list, and a bar inside it would
  // unmount and take the results sheet with it.
  const bar = mayBulk ? (
    <BulkActions
      selection={selection}
      actions={[bulkHandover]}
      transport={transport}
      labelFor={(id) => q.data?.find((x) => x.shipmentId === id)?.awbNumber}
      explain={(e) => serverVerdict(e)}
      onDone={() => void q.refetch()}
    />
  ) : null;
  const withBar = (node: ReactElement): ReactElement => (
    <>
      {node}
      {bar}
    </>
  );

  if (q.isLoading) {
    return withBar(
      <section className="wh-card">
        <SkeletonRows
          rows={4}
          cols={3}
          label={t('warehouseHandoverHandoverQueue.loadingWhatIsWaiting')}
        />
      </section>,
    );
  }
  if (q.isError) {
    return withBar(
      <ErrorState
        message={t('warehouseHandoverHandoverQueue.couldNotLoadWhatIs')}
        retry={() => void q.refetch()}
      />,
    );
  }

  const waiting = q.data ?? [];
  if (waiting.length === 0) {
    return withBar(
      <EmptyState
        tone="positive"
        title={t('warehouseHandoverHandoverQueue.nothingWaitingForAVan')}
        description={t('warehouseHandoverHandoverQueue.parcelsAppearHereOnceThey')}
      />,
    );
  }

  const scanned = waiting.filter((w) => w.handoverScannedAtIso !== null).length;

  return withBar(
    <section className="wh-card" data-flush="1">
      <div className="wh-card__head">
        <h2 className="wh-card__title">
          {richMessage(t('warehouseHandoverHandoverQueue.waitingForAVan'), {
            span: <span className="sk-figure">{waiting.length}</span>,
          })}
        </h2>
        <div className="wh-card__sub">
          {t('warehouseHandoverHandoverQueue.oldestFirst', {
            value:
              scanned > 0 ? t('warehouseHandoverHandoverQueue.alreadyChecked', { scanned }) : '',
          })}
        </div>
      </div>
      {mayBulk && couriers.length > 0 && courier !== null && (
        <div className="wh-bulk-courier" role="group" aria-label={t('warehouseBulk.courierHere')}>
          <span className="wh-bulk-courier__q">{t('warehouseBulk.courierHere')}</span>
          <div className="wh-bulk-courier__pills">
            {couriers.map((c) => (
              <button
                key={c.code}
                type="button"
                className="wh-bulk-pill"
                aria-pressed={c.code === courier}
                onClick={() => {
                  selection.clear();
                  setPicked(c.code);
                }}
              >
                <Truck size={14} aria-hidden="true" />
                {courierLabel(c.code)}
                <span className="wh-bulk-pill__n sk-figure">{c.count}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {mayBulk && courier !== null && (
        <BulkSelectAll
          selection={selection}
          label={t('warehouseBulk.selectAllWaiting')}
          hint={t('warehouseBulk.courierHint', { courier: courierName })}
        />
      )}
      <ul className="wh-list">
        {waiting.map((w) =>
          mayBulk &&
          courier !== null &&
          w.handoverScannedAtIso === null &&
          w.courierCode === courier ? (
            <li key={w.shipmentId}>
              <BulkTick selection={selection} id={w.shipmentId} label={w.awbNumber}>
                <WaitingRow
                  pack={w}
                  lastTouch={lastTouch.data?.get(w.shipmentId) ?? null}
                  as="div"
                />
              </BulkTick>
            </li>
          ) : (
            <WaitingRow
              key={w.shipmentId}
              pack={w}
              lastTouch={lastTouch.data?.get(w.shipmentId) ?? null}
            />
          ),
        )}
      </ul>
    </section>,
  );
}

/**
 * The carrier as a loader reads it. `manual` is not a courier — it is
 * "somebody booked this by hand", and that parcel needs a person, not a
 * van, so it says so rather than printing the word "manual" as though
 * it were a company.
 */
/** The couriers with parcels still to hand over, most parcels first. */
function courierCounts(
  rows: readonly WaitingHandover[],
): { readonly code: string; readonly count: number }[] {
  const by = new Map<string, number>();
  for (const r of rows) by.set(r.courierCode, (by.get(r.courierCode) ?? 0) + 1);
  return Array.from(by, ([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count);
}

function courierLabel(code: string): string {
  const c = code.trim().toLowerCase();
  if (c === 'delhivery') return 'DELHIVERY';
  if (c === 'shiprocket') return 'SHIPROCKET';
  if (c === 'manual') return 'BOOKED BY HAND';
  return code.trim().toUpperCase();
}

function WaitingRow({
  pack,
  lastTouch,
  as = 'li',
}: {
  pack: WaitingHandover;
  lastTouch: ParcelLastTouch | null;
  /** `div` when a bulk tick already wraps it in the list item. */
  as?: 'li' | 'div';
}): ReactElement {
  const t = useT();
  const checked = pack.handoverScannedAtIso !== null;
  const Wrap = as;
  return (
    <Wrap className={checked ? 'wh-quiet' : undefined}>
      <ListRow
        icon={<Package size={16} />}
        title={
          <span className="wh-ho__head">
            {/* WHOSE VAN IS THIS (owner, 2026-11-12). It was a grey word
                at the end of a subtitle, which is no use to a loader
                with two drivers at the door — the parcel goes on the
                wrong van and nobody finds out until it is scanned at
                somebody else's hub. Beside the AWB, loud, always. */}
            <span className="wh-ho__courier">{courierLabel(pack.courierCode)}</span>
            <AwbCopy awb={pack.awbNumber} size="inherit" />
          </span>
        }
        description={
          <>
            <span className="sk-ident">{pack.shipmentNumber}</span> ·{' '}
            <span className="sk-ident">{pack.orderNumber ?? '—'}</span>
            {pack.recipientName === null ? '' : ` · ${pack.recipientName}`}
            {lastTouch !== null && (
              <>
                <br />
                <span className="wh-faint">
                  {t('activity.trail.lastTouch', {
                    who: actorLabel(lastTouch.actor, t),
                    time: clockTime(lastTouch.atIso),
                  })}
                </span>
              </>
            )}
          </>
        }
        status={
          checked ? (
            <StatusChip kind="delivered" label="checked" size="sm" />
          ) : (
            <StatusChip
              kind="neutral"
              label={t('warehouseHandoverHandoverQueue.notScanned')}
              size="sm"
            />
          )
        }
      />
    </Wrap>
  );
}

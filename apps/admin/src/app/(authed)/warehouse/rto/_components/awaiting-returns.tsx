'use client';

import { AwbCopy } from '@skydrop/ui/app/awb-copy';
import { useState, type ReactElement } from 'react';
import Link from 'next/link';
import { CheckCheck, Download, PackageCheck, PackageOpen, Truck } from 'lucide-react';
import { Button } from '@skydrop/ui/app/button';
import { DateRangeField } from '@skydrop/ui/app/date-range';
import { ConfirmDialog } from '@skydrop/ui/app/dialog';
import { useToast } from '@skydrop/ui/components';
import { StatusChip } from '@skydrop/ui/app/status-chip';
import { Table, TBody, TableEmpty, Td, Th, THead, Tr } from '@skydrop/ui/app/data-table';
import '../../_components/benches.css';
import { useBulkRto, type AwaitingRtoRow, type RtoBulkRow } from '@/lib/api-hooks';
import { usePermission } from '@/lib/use-permission';
import { useT } from '@/i18n/client';
import { downloadText } from '../../../ai/_lib/ai-format';
import { handedBackDay, inHandedBackRange, returnsCsv } from './returns-list';
import type { Translate } from '@skydrop/ui/app/i18n';
import type { MessageKey } from '@/i18n/catalog';

/**
 * Returns that have not reached this bench yet — in two stages.
 *
 * ── WHY THIS LIST HAD TO EXIST ───────────────────────────────────────
 * A return becomes RTO_RECEIVED only when a person receives it at this
 * bench — never from a courier scan (TRK-6), because a webhook driving
 * that would let a bad scan start the restock or write-off with nobody
 * having seen the goods. The rule is right and stays.
 *
 * What was missing was anybody being told. "Waiting on somebody" below
 * lists returns ALREADY received; a parcel the courier had handed back
 * and nobody had received appeared on no screen at all. One sat that way
 * for five days — order stuck in RTO in transit, seller being told their
 * goods were still travelling — and was found by a person noticing an
 * order looked odd.
 *
 * ── TWO STAGES, KEPT APART ───────────────────────────────────────────
 * AT OUR DOOR is a worklist: somebody has to receive each of these, and
 * the age is a count of how long a seller has been misinformed.
 *
 * STILL WITH THE COURIER is not a worklist and is presented as one only
 * by accident if the two are merged — there is nothing to do about a
 * parcel the courier is still carrying. It is here because a bench that
 * knows six returns are coming is different from one that is surprised
 * by them, and because a return that has been "in transit" for weeks is
 * visible nowhere else.
 *
 * Merging them would make the first list's urgency meaningless: a
 * screenful of rows nobody can act on is how people stop reading a
 * screen.
 */
function waitTone(hours: number, stage: AwaitingRtoRow['stage']): 'draft' | 'pending' | 'failed' {
  // Time means different things in the two stages. At our door it is
  // somebody not doing something; with the courier it is just travel,
  // until it has gone on so long that the parcel is probably lost.
  if (stage === 'ON_THE_WAY') return hours >= 14 * 24 ? 'failed' : 'draft';
  if (hours >= 48) return 'failed';
  if (hours >= 12) return 'pending';
  return 'draft';
}

/** Their vocabulary, in ours — the bench reads this, not an enum. */
function courierStage(t: Translate<MessageKey>, status: string): string {
  switch (status) {
    case 'RTO_INITIATED':
      return t('warehouseRtoAwaitingReturns.turningAround');
    case 'RTO_IN_TRANSIT':
      return t('warehouseRtoAwaitingReturns.onItsWayBack');
    case 'RTO_DELIVERED':
      return t('warehouseRtoAwaitingReturns.handedBack');
    default:
      return status.toLowerCase().replaceAll('_', ' ');
  }
}

function Row({
  row,
  onPick,
  onReceive,
  busy,
  next,
  selected,
  onToggle,
}: {
  readonly row: AwaitingRtoRow;
  /** Super admin bulk: present only when the viewer may bulk-receive. */
  readonly selected?: boolean;
  readonly onToggle?: (awb: string) => void;
  /** The first row: its Receive is the next thing to press. */
  readonly next?: boolean;
  readonly onPick?: (awb: string) => void;
  readonly onReceive?: (awb: string) => void;
  readonly busy?: boolean;
}): ReactElement {
  const t = useT();

  return (
    <Tr>
      {onToggle !== undefined && (
        <Td>
          <input
            type="checkbox"
            className="rto-bulk-check"
            checked={selected === true}
            disabled={row.awbNumber === null}
            aria-label={t('warehouseRtoAwaitingReturns.selectRow', {
              awb: row.awbNumber ?? row.shipmentNumber,
            })}
            onChange={() => row.awbNumber !== null && onToggle(row.awbNumber)}
          />
        </Td>
      )}
      <Td>
        <button
          type="button"
          onClick={() => onPick !== undefined && row.awbNumber !== null && onPick(row.awbNumber)}
          disabled={onPick === undefined || row.awbNumber === null}
          className="wh-awb-pick sk-ident"
          title={
            onPick === undefined || row.awbNumber === null
              ? undefined
              : t('warehouseRtoAwaitingReturns.loadThisAwbIntoThe')
          }
        >
          {row.awbNumber ?? row.shipmentNumber}
        </button>
        {/* Copying sits beside the button, not inside it: tapping the AWB
            still loads it into the bench. */}
        {row.awbNumber !== null && <AwbCopy awb={row.awbNumber} className="wh-awb-copy-only" />}
        <div className="wh-faint">{row.courierCode}</div>
      </Td>
      <Td>
        {row.orderId === null ? (
          <span className="wh-faint">—</span>
        ) : (
          <Link href={`/orders/${row.orderId}`} className="sk-ident wh-cell-link">
            {row.orderNumber}
          </Link>
        )}
        <div className="wh-faint">{row.sellerName ?? '—'}</div>
      </Td>
      <Td align="right" className="sk-figure">
        {row.itemCount}
      </Td>
      <Td className="wh-note">{courierStage(t, row.shipmentStatus)}</Td>
      <Td>
        <StatusChip
          kind={waitTone(row.waitingHours, row.stage)}
          label={
            row.waitingHours < 1 ? t('warehouseRtoAwaitingReturns.justNow') : `${row.waitingHours}h`
          }
          size="sm"
        />
        {row.stage === 'RETURNED' && row.returnedAt !== null && (
          <div className="wh-faint sk-figure">{handedBackDay(row)}</div>
        )}
      </Td>
      {onReceive !== undefined && (
        <Td align="right">
          {/* One press: received, and the parcel opens with its one-tap
              "Good — back to stock" (2026-12-20). */}
          <Button
            variant="primary"
            size="sm"
            disabled={busy === true || row.awbNumber === null}
            icon={<PackageOpen size={14} />}
            {...(next === true ? { className: 'rto-next' } : {})}
            onClick={() => row.awbNumber !== null && onReceive(row.awbNumber)}
          >
            {t('warehouseRtoAwaitingReturns.receiveRow')}
          </Button>
        </Td>
      )}
    </Tr>
  );
}

export function AtOurDoorList({
  rows: all,
  onPick,
  onReceive,
  busy,
}: {
  readonly rows: readonly AwaitingRtoRow[];
  /** Receives the parcel and opens it on the Receive tab. */
  readonly onReceive?: (awb: string) => void;
  readonly busy?: boolean;
  /** Fills the receive box AND moves to the Receive tab — the person
   *  reading this list is the one who will scan the parcel, and a click
   *  that quietly filled a field on another tab would look like nothing
   *  happened. */
  readonly onPick: (awb: string) => void;
}): ReactElement {
  const t = useT();
  // Bulk receive is the super admin's (owner, 2026-12-24): the key is
  // held by no preset, so everyone else sees the list exactly as before.
  const mayBulk = usePermission('warehouse.rto.bulk');
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [range, setRange] = useState({ from: '', to: '' });
  const filtered = range.from !== '' || range.to !== '';
  // Everything below reads the rows ON SCREEN, so "select all" and the
  // bulk buttons can never act on a parcel the filter is hiding.
  const rows = all.filter((r) => inHandedBackRange(r, range));
  const download = (): void =>
    downloadText(
      `returns-to-check-${rows.length}.csv`,
      returnsCsv(rows, [
        '#',
        t('rtoList.found'),
        t('rtoList.waybill'),
        t('warehouseRtoAwaitingReturns.order'),
        t('rtoList.client'),
        t('rtoList.courier'),
        t('warehouseRtoAwaitingReturns.items'),
        t('rtoList.handedBack'),
        t('rtoList.daysWaiting'),
        t('rtoList.note'),
      ]),
    );
  const awbs = rows.flatMap((r) => (r.awbNumber === null ? [] : [r.awbNumber]));
  const chosen = awbs.filter((a) => selected.has(a));
  const selection = mayBulk
    ? {
        selected,
        toggle: (awb: string) =>
          setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(awb)) next.delete(awb);
            else next.add(awb);
            return next;
          }),
        toggleAll: () =>
          setSelected((prev) =>
            awbs.length > 0 && awbs.every((a) => prev.has(a)) ? new Set() : new Set(awbs),
          ),
      }
    : undefined;
  return (
    <>
      <div className="rto-find">
        <DateRangeField
          className="rto-find__date"
          label={t('rtoList.handedBack')}
          from={range.from}
          to={range.to}
          onChange={setRange}
        />
        <Button
          variant="secondary"
          icon={<Download size={14} />}
          disabled={rows.length === 0}
          onClick={download}
        >
          {t('rtoList.download')}
        </Button>
        {filtered && (
          <span className="wh-note sk-figure" role="status">
            {t('rtoList.showing', { shown: rows.length, all: all.length })}
          </span>
        )}
      </div>
      {mayBulk && <BulkBar chosen={chosen} onDone={(stopped) => setSelected(new Set(stopped))} />}
      <ReturnsTable
        rows={rows}
        onPick={onPick}
        {...(onReceive === undefined ? {} : { onReceive })}
        busy={busy === true}
        {...(selection === undefined ? {} : { selection })}
        emptyIcon={<PackageCheck size={22} className="wh-empty-cell__icon" />}
        emptyTitle={t(
          filtered && all.length > 0
            ? 'rtoList.noneInRange'
            : 'warehouseRtoAwaitingReturns.nothingWaitingToBeReceived',
        )}
        emptyHint={t(
          filtered && all.length > 0
            ? 'rtoList.noneInRangeHint'
            : 'warehouseRtoAwaitingReturns.everyParcelACourierHas',
        )}
      />
    </>
  );
}

/** At most this many per request (the server's own cap). */
const BULK_MAX = 50;
/** Parcels per request — small enough to finish well inside the proxy's limit. */
const BULK_CHUNK = 5;

/**
 * The super admin's bar over "At our door": receive the ticked parcels,
 * or receive them and put every unchecked item back in stock as good.
 * Parcels the server stops are listed with its own words and stay ticked,
 * so the next press retries exactly those.
 */
function BulkBar({
  chosen,
  onDone,
}: {
  readonly chosen: readonly string[];
  readonly onDone: (stopped: readonly string[]) => void;
}): ReactElement {
  const t = useT();
  const toast = useToast();
  const bulk = useBulkRto();
  const [confirming, setConfirming] = useState(false);
  const [stopped, setStopped] = useState<readonly RtoBulkRow[]>([]);
  const batch = chosen.slice(0, BULK_MAX);

  // Sent in small chunks (2026-12-24): fifty full returns in ONE request
  // ran past the 100-second limit of the proxy in front of the site, so
  // the press failed outright. Five at a time stays well inside it, and
  // the bar can say how far it has got.
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const run = async (finish: boolean): Promise<void> => {
    const all = [...batch];
    const rows: RtoBulkRow[] = [];
    setProgress({ done: 0, total: all.length });
    try {
      for (let i = 0; i < all.length; i += BULK_CHUNK) {
        const r = await bulk.mutateAsync({ awbNumbers: all.slice(i, i + BULK_CHUNK), finish });
        rows.push(...r.rows);
        setProgress({ done: Math.min(all.length, i + BULK_CHUNK), total: all.length });
      }
    } finally {
      setProgress(null);
      const failed = rows.filter((x) => !x.ok);
      // Anything not reached (a chunk that errored) stays ticked too.
      const reached = new Set(rows.map((x) => x.awbNumber));
      const leftOver = all.filter((a) => !reached.has(a));
      setStopped(failed);
      onDone([...failed.map((x) => x.awbNumber), ...leftOver]);
      if (rows.length > 0) {
        toast.success(
          t('warehouseRtoAwaitingReturns.bulkDone', {
            received: rows.filter((x) => x.reached !== 'NONE').length,
            finished: rows.filter((x) => x.reached === 'FINISHED').length,
            failed: failed.length + leftOver.length,
          }),
        );
      }
    }
  };

  return (
    <div
      className="rto-bulk"
      role="region"
      aria-label={t('warehouseRtoAwaitingReturns.bulkReceive')}
    >
      <span className="rto-bulk__count sk-figure">
        {t('warehouseRtoAwaitingReturns.selectedCount', { n: chosen.length })}
      </span>
      <Button
        variant="secondary"
        size="sm"
        icon={<PackageOpen size={14} />}
        disabled={batch.length === 0 || progress !== null}
        onClick={() => void run(false).catch((e: Error) => toast.error(e.message))}
      >
        {t('warehouseRtoAwaitingReturns.bulkReceive')}
      </Button>
      <Button
        variant="primary"
        size="sm"
        icon={<CheckCheck size={14} />}
        disabled={batch.length === 0 || progress !== null}
        onClick={() => setConfirming(true)}
      >
        {t('warehouseRtoAwaitingReturns.bulkReceiveGood')}
      </Button>
      {progress !== null && (
        <span className="wh-note sk-figure" role="status" aria-live="polite">
          {t('warehouseRtoAwaitingReturns.bulkProgress', progress)}
        </span>
      )}
      {chosen.length > BULK_MAX && (
        <span className="wh-note">{t('warehouseRtoAwaitingReturns.bulkLimit')}</span>
      )}
      {stopped.length > 0 && (
        <ul className="rto-bulk__stopped">
          {stopped.map((x) => (
            <li key={x.awbNumber}>
              <span className="sk-ident">{x.awbNumber}</span>{' '}
              <span className="wh-note">
                {t('warehouseRtoAwaitingReturns.bulkStopped')}:{' '}
                {x.code !== null ? `[${x.code}] ` : ''}
                {x.message}
              </span>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t('warehouseRtoAwaitingReturns.bulkGoodTitle', { n: batch.length })}
        entity={t('warehouseRtoAwaitingReturns.selectedCount', { n: batch.length })}
        consequence={t('warehouseRtoAwaitingReturns.bulkGoodConsequence')}
        confirmLabel={t('warehouseRtoAwaitingReturns.bulkGoodConfirm')}
        error={bulk.error?.message ?? null}
        onConfirm={async () => {
          // Close first: the run reports on the bar, not in the dialog.
          setConfirming(false);
          await run(true).catch((e: Error) => toast.error(e.message));
        }}
      />
    </div>
  );
}

export function StillWithCourierList({
  rows,
}: {
  readonly rows: readonly AwaitingRtoRow[];
}): ReactElement {
  const t = useT();
  return (
    <ReturnsTable
      rows={rows}
      // Nothing to click: the courier still has these, so there is no
      // parcel to receive and a clickable AWB would promise an action
      // that cannot be taken yet.
      emptyIcon={<Truck size={22} className="wh-empty-cell__icon" />}
      emptyTitle={t('warehouseRtoAwaitingReturns.noReturnsInTransit')}
      emptyHint={t('warehouseRtoAwaitingReturns.nothingIsCurrentlyOnIts')}
    />
  );
}

function ReturnsTable({
  rows,
  onPick,
  onReceive,
  busy,
  emptyIcon,
  emptyTitle,
  emptyHint,
  selection,
}: {
  readonly rows: readonly AwaitingRtoRow[];
  readonly onPick?: (awb: string) => void;
  readonly onReceive?: (awb: string) => void;
  readonly busy?: boolean;
  readonly selection?: {
    readonly selected: ReadonlySet<string>;
    readonly toggle: (awb: string) => void;
    readonly toggleAll: () => void;
  };
  readonly emptyIcon: ReactElement;
  readonly emptyTitle: string;
  readonly emptyHint: string;
}): ReactElement {
  const t = useT();
  return (
    <Table caption={t('warehouseRtoAwaitingReturns.returns')}>
      <THead>
        <Tr>
          {selection !== undefined && (
            <Th>
              <input
                type="checkbox"
                className="rto-bulk-check"
                aria-label={t('warehouseRtoAwaitingReturns.selectAll')}
                checked={
                  rows.length > 0 &&
                  rows.every((r) => r.awbNumber === null || selection.selected.has(r.awbNumber))
                }
                onChange={selection.toggleAll}
              />
            </Th>
          )}
          <Th>{t('warehouseRtoAwaitingReturns.parcel')}</Th>
          <Th>{t('warehouseRtoAwaitingReturns.order')}</Th>
          <Th align="right">{t('warehouseRtoAwaitingReturns.items')}</Th>
          <Th>{t('warehouseRtoAwaitingReturns.courierSays')}</Th>
          <Th>{t('warehouseRtoAwaitingReturns.waiting')}</Th>
          {onReceive !== undefined && (
            <Th align="right">{t('warehouseRtoAwaitingReturns.action')}</Th>
          )}
        </Tr>
      </THead>
      <TBody>
        {rows.length === 0 ? (
          <TableEmpty
            colSpan={(onReceive === undefined ? 5 : 6) + (selection === undefined ? 0 : 1)}
          >
            <div className="wh-empty-cell">
              {emptyIcon}
              <div className="wh-empty-cell__title">{emptyTitle}</div>
              <div className="wh-note">{emptyHint}</div>
            </div>
          </TableEmpty>
        ) : (
          rows.map((r, i) => (
            <Row
              key={r.shipmentId}
              next={i === 0}
              row={r}
              {...(onPick === undefined ? {} : { onPick })}
              {...(onReceive === undefined ? {} : { onReceive })}
              busy={busy === true}
              {...(selection === undefined
                ? {}
                : {
                    selected: r.awbNumber !== null && selection.selected.has(r.awbNumber),
                    onToggle: selection.toggle,
                  })}
            />
          ))
        )}
      </TBody>
    </Table>
  );
}

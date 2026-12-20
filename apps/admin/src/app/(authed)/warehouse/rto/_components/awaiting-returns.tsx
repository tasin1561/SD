'use client';

import { AwbCopy } from '@skydrop/ui/app/awb-copy';
import type { ReactElement } from 'react';
import Link from 'next/link';
import { PackageCheck, PackageOpen, Truck } from 'lucide-react';
import { Button } from '@skydrop/ui/app/button';
import { StatusChip } from '@skydrop/ui/app/status-chip';
import { Table, TBody, TableEmpty, Td, Th, THead, Tr } from '@skydrop/ui/app/data-table';
import '../../_components/benches.css';
import type { AwaitingRtoRow } from '@/lib/api-hooks';
import { useT } from '@/i18n/client';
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
}: {
  readonly row: AwaitingRtoRow;
  /** The first row: its Receive is the next thing to press. */
  readonly next?: boolean;
  readonly onPick?: (awb: string) => void;
  readonly onReceive?: (awb: string) => void;
  readonly busy?: boolean;
}): ReactElement {
  const t = useT();

  return (
    <Tr>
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
  rows,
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
  return (
    <ReturnsTable
      rows={rows}
      onPick={onPick}
      {...(onReceive === undefined ? {} : { onReceive })}
      busy={busy === true}
      emptyIcon={<PackageCheck size={22} className="wh-empty-cell__icon" />}
      emptyTitle={t('warehouseRtoAwaitingReturns.nothingWaitingToBeReceived')}
      emptyHint={t('warehouseRtoAwaitingReturns.everyParcelACourierHas')}
    />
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
}: {
  readonly rows: readonly AwaitingRtoRow[];
  readonly onPick?: (awb: string) => void;
  readonly onReceive?: (awb: string) => void;
  readonly busy?: boolean;
  readonly emptyIcon: ReactElement;
  readonly emptyTitle: string;
  readonly emptyHint: string;
}): ReactElement {
  const t = useT();
  return (
    <Table caption={t('warehouseRtoAwaitingReturns.returns')}>
      <THead>
        <Tr>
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
          <TableEmpty colSpan={onReceive === undefined ? 5 : 6}>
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
            />
          ))
        )}
      </TBody>
    </Table>
  );
}

'use client';

import type { ReactElement } from 'react';
import Link from 'next/link';
import { PackageSearch } from 'lucide-react';
import { Money } from '@skydrop/ui/components';
import { PageHeader } from '@skydrop/ui/app/page-header';
import { EmptyState, ErrorState } from '@skydrop/ui/app/empty-state';
import { SkeletonRows } from '@skydrop/ui/app/skeleton';
import { StatusChip } from '@skydrop/ui/app/status-chip';
import { Table, TBody, THead, Td, Th, Tr } from '@skydrop/ui/app/data-table';
import { AgeChip, OoSection, type AgeTone } from '../../orders/_components/order-ops-parts';
import {
  useManualPlacementQueue,
  type ManualPlacementQueueRow,
  type SupersedeReasonCode,
} from '@/lib/api-hooks';
import { ManualPlacementPanel } from '../../orders/_components/manual-placement-panel';
import { InfoButton } from '@/components/easy/info-button';
import { When } from '@/components/easy/when';
import '@/components/easy/easy.css';
import './manual-placement.css';
import { useT } from '@/i18n/client';
import type { Translate } from '@skydrop/ui/app/i18n';
import type { MessageKey } from '@/i18n/catalog';

/**
 * Every parcel waiting on a person to arrange carriage.
 *
 * ── WHY THIS PAGE EXISTS ─────────────────────────────────────────────
 * The form for recording a manual waybill lived on the order detail
 * page, which meant finding the work required already knowing which
 * order to open. There was no list. An order nobody happened to think
 * about simply waited — with its stock reserved, its seller told it was
 * on the way, and no screen anywhere showing it had stopped.
 *
 * ── WHAT AN OPERATOR NEEDS BEFORE THEY RING A COURIER ─────────────────
 * Not just an order number. WHY it is here decides what to do about it:
 * an unserved pincode needs a courier who covers it, while a refused
 * consignee needs the details checking before anyone is paid to carry
 * it. Those look identical in a bare list, so the courier's own words
 * are on the row.
 *
 * WHETHER IT NEEDS PICKING decides what happens after the waybill is
 * typed, and it is the difference between a parcel going out today and
 * one entering the warehouse queue (CUR-8 as amended). Worth knowing
 * BEFORE promising a courier a collection time, not after.
 *
 * HOW LONG IT HAS WAITED is the ordering, because nothing else here
 * escalates on its own.
 *
 * ── THE ROW LEAVES WHEN THE JOB IS DONE ──────────────────────────────
 * The list is derived from live rows — no status is stored — so
 * recording the waybill (or cancelling as unfulfillable) drops the row
 * on the next fetch, which both mutations trigger. There is no separate
 * "done" state to get out of step with the orders themselves.
 */
function waitTone(hours: number): AgeTone {
  // A parcel here is not moving, so age is the only thing that gets
  // worse on its own. Half a day is a working day gone.
  if (hours >= 24) return 'late';
  if (hours >= 12) return 'aging';
  return 'fresh';
}

/**
 * The coded reason, in a few words a person can scan.
 *
 * THE CASES ARE THE PRISMA MEMBER NAMES, not the `@map`ped column
 * values. They were the latter, so the switch matched nothing and
 * EVERY row here read "Reason not recorded" — on the one column this
 * screen exists for, and quietly, because the courier's own sentence
 * sits underneath and reads like the answer. Found by filming it.
 *
 * `code` is now the four-value union, so a fifth `SupersedeReason`
 * fails to compile rather than silently falling through to the
 * default. The default is kept for the genuine case: a replacement
 * shipment with nothing retired behind it, where there is no code at
 * all.
 */
function reasonLabel(
  t: Translate<MessageKey>,
  code: SupersedeReasonCode | null,
  said: string | null,
): string {
  switch (code) {
    case 'NON_SERVICEABLE':
      return t('manualPlacementManualPlacementIndex.addressNotServed');
    case 'AWB_REJECTED':
      return t('manualPlacementManualPlacementIndex.courierRefusedIt');
    case 'COURIER_FAILURE':
      return t('manualPlacementManualPlacementIndex.courierUnreachable');
    case 'MANUAL_REPLACEMENT':
      return t('manualPlacementManualPlacementIndex.replacedByHand');
    case null:
      // No refusal behind it: someone (or a job) moved it here, and the
      // order event's words sit underneath (2026-12-18).
      return said !== null
        ? t('manualPlacementManualPlacementIndex.sentByHand')
        : t('manualPlacementManualPlacementIndex.reasonNotRecorded');
    default: {
      const never: never = code;
      return never;
    }
  }
}

/** An order 55 minutes old read "just now"; under an hour is said in minutes. */
function waitedMinutes(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
}

const COURIER_NAME: Readonly<Record<string, string>> = {
  delhivery: 'Delhivery',
  shiprocket: 'Shiprocket',
  DELHIVERY: 'Delhivery',
  SHIPROCKET: 'Shiprocket',
};

/**
 * Why this parcel is here, in full: whose choice the courier was, and what
 * EVERY courier that was asked answered, in its own words. A paraphrase of
 * "[ER0005] suspicious order/consignee" loses the only part that tells an
 * operator what to actually check.
 */
function WhyHere({ row }: { row: ManualPlacementQueueRow }): ReactElement {
  const t = useT();
  const asked = row.requestedCourier ?? null;
  // Sent here by a person or after a hand replacement: that is the reason,
  // whatever the client once asked for.
  const byHand = row.reasonCode === null || row.reasonCode === 'MANUAL_REPLACEMENT';
  const tried = row.tried ?? [];

  if (asked === 'OTHER' && !byHand) {
    return (
      <>
        <span className="oo-strong">{t('courierChoice.whyOther')}</span>
        <span className="oo-sub oo-clip">{t('courierChoice.whyOtherDetail')}</span>
      </>
    );
  }
  const askedName =
    asked === null ? null : asked === 'OTHER' ? t('courierChoice.other') : COURIER_NAME[asked];
  return (
    <>
      <span className="oo-strong">
        {asked !== null && asked !== 'OTHER' && !byHand
          ? t('courierChoice.whyRefused', { courier: askedName ?? '' })
          : reasonLabel(t, row.reasonCode, row.reason)}
      </span>
      {tried.length > 0 && !byHand
        ? tried.map((a) => (
            <span key={a.courierCode} className="oo-sub oo-clip">
              <span className="oo-strong">
                {t('courierChoice.said', { courier: COURIER_NAME[a.courierCode] ?? a.courierCode })}
              </span>
              {': '}
              {a.message ?? t('courierChoice.noWords')}
            </span>
          ))
        : row.reason !== null && <span className="oo-sub oo-clip">{row.reason}</span>}
      {asked !== null && !byHand && (
        <span className="oo-sub oo-clip">{t('courierChoice.noOther')}</span>
      )}
      {askedName !== null && byHand && (
        <span className="oo-sub">
          {t('courierChoice.askedFor')}: {askedName}
        </span>
      )}
    </>
  );
}

function Row({ row }: { row: ManualPlacementQueueRow }): ReactElement {
  const t = useT();

  return (
    <Tr>
      <Td>
        <Link href={`/orders/${row.orderId}`} className="oo-link sk-ident">
          {row.orderNumber}
        </Link>
        <span className="oo-sub">{row.sellerCompanyName ?? row.sellerId}</span>
      </Td>
      <Td>
        <span>{row.destCity || '—'}</span>
        <span className="oo-sub sk-figure">{row.destPostalCode}</span>
      </Td>
      <Td>{row.codAmountInr === null ? '—' : <Money amount={row.codAmountInr} />}</Td>
      <Td>
        <WhyHere row={row} />
      </Td>
      <Td>
        {row.needsPicking ? (
          <StatusChip
            size="sm"
            kind="pending"
            label={t('manualPlacementManualPlacementIndex.needsPicking')}
          />
        ) : (
          <StatusChip
            size="sm"
            kind="confirmed"
            label={t('manualPlacementManualPlacementIndex.readyToGo')}
          />
        )}
      </Td>
      <Td>
        <AgeChip tone={waitTone(row.waitingHours)}>
          {row.waitingHours >= 1
            ? t('easy.hours', { n: row.waitingHours })
            : waitedMinutes(row.arrivedAt) < 1
              ? t('manualPlacementManualPlacementIndex.justNow')
              : t('manualPlacement.minutes', { n: waitedMinutes(row.arrivedAt) })}
        </AgeChip>
        {/* The date and time it came here: "4h" alone made a person do the sum. */}
        <span className="oo-sub sk-figure">
          <When iso={row.arrivedAt} time />
        </span>
      </Td>
      <Td>
        <ManualPlacementPanel
          shipmentId={row.shipmentId}
          shipmentNumber={row.shipmentNumber}
          hasAwb={false}
        />
      </Td>
    </Tr>
  );
}

export function ManualPlacementIndex(): ReactElement {
  const t = useT();
  const queue = useManualPlacementQueue();
  const rows = queue.data ?? [];

  return (
    <div className="oo-page ez-touch mp-page">
      <PageHeader
        title={
          <span className="ez-titled">
            {t('manualPlacementManualPlacementIndex.manualPlacement')}
            <InfoButton
              title={t('manualPlacementManualPlacementIndex.manualPlacement')}
              text={t('manualPlacementManualPlacementIndex.parcelsNoIntegratedCourierWould')}
            />
          </span>
        }
      />

      <OoSection
        title={t('manualPlacementManualPlacementIndex.waitingForAWaybill')}
        note={queue.data === undefined ? undefined : t('easy.waitingCount', { n: rows.length })}
        flush
      >
        {queue.isLoading ? (
          <div className="oo-card__pad">
            <SkeletonRows
              rows={4}
              cols={7}
              label={t('manualPlacementManualPlacementIndex.loadingTheWorklist')}
            />
          </div>
        ) : queue.isError ? (
          <div className="oo-card__pad">
            <ErrorState
              message={
                queue.error?.message ??
                t('manualPlacementManualPlacementIndex.couldNotLoadTheWorklist')
              }
              retry={() => void queue.refetch()}
            />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            bare
            tone="positive"
            icon={<PackageSearch size={20} />}
            title={t('manualPlacementManualPlacementIndex.nothingWaitingOnManualPlacement')}
            description={t('manualPlacementManualPlacementIndex.everyConfirmedParcelHasA')}
          />
        ) : (
          <Table caption={t('manualPlacementManualPlacementIndex.parcelsWaitingOnManualPlacement')}>
            <THead>
              <Tr>
                <Th>{t('manualPlacementManualPlacementIndex.order')}</Th>
                <Th>{t('manualPlacementManualPlacementIndex.destination')}</Th>
                <Th>{t('easy.cod')}</Th>
                <Th>
                  <span className="ez-titled">
                    {t('manualPlacementManualPlacementIndex.whyItIsHere')}
                    <InfoButton
                      title={t('manualPlacementManualPlacementIndex.whyItIsHere')}
                      text={t('ezPlacement.whyInfo')}
                      facts={[
                        {
                          label: t('manualPlacementManualPlacementIndex.addressNotServed'),
                          value: t('ezPlacement.whyNotServed'),
                        },
                        {
                          label: t('manualPlacementManualPlacementIndex.courierRefusedIt'),
                          value: t('ezPlacement.whyRefused'),
                        },
                        {
                          label: t('manualPlacementManualPlacementIndex.courierUnreachable'),
                          value: t('ezPlacement.whyUnreachable'),
                        },
                        {
                          label: t('manualPlacementManualPlacementIndex.replacedByHand'),
                          value: t('ezPlacement.whyByHand'),
                        },
                      ]}
                    />
                  </span>
                </Th>
                <Th>
                  <span className="ez-titled">
                    {t('manualPlacementManualPlacementIndex.afterTheWaybill')}
                    <InfoButton
                      title={t('manualPlacementManualPlacementIndex.afterTheWaybill')}
                      facts={[
                        {
                          label: t('manualPlacementManualPlacementIndex.needsPicking'),
                          value: t('ezPlacement.afterNeedsPicking'),
                        },
                        {
                          label: t('manualPlacementManualPlacementIndex.readyToGo'),
                          value: t('ezPlacement.afterReady'),
                        },
                      ]}
                    />
                  </span>
                </Th>
                <Th>{t('manualPlacementManualPlacementIndex.waiting')}</Th>
                <Th>{t('manualPlacementManualPlacementIndex.placeIt')}</Th>
              </Tr>
            </THead>
            <TBody>
              {rows.map((row) => (
                <Row key={row.shipmentId} row={row} />
              ))}
            </TBody>
          </Table>
        )}
      </OoSection>
    </div>
  );
}

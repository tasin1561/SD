'use client';

import type { ReactElement } from 'react';
import Link from 'next/link';
import { Hourglass } from 'lucide-react';
import { AwbCopy } from '@skydrop/ui/app/awb-copy';
import { EmptyState, ErrorState } from '@skydrop/ui/app/empty-state';
import { SkeletonRows } from '@skydrop/ui/app/skeleton';
import { Table, TBody, THead, Td, Th, Tr } from '@skydrop/ui/app/data-table';
import type { Translate } from '@skydrop/ui/app/i18n';
import type { UseQueryResult } from '@tanstack/react-query';
import type { NdrWatchView } from '@/lib/ops-hooks';
import { InfoButton } from '@/components/easy/info-button';
import { useLocale, useT } from '@/i18n/client';
import { formatDateTime } from '@/i18n/format';
import type { MessageKey } from '@/i18n/catalog';
import { NdrRowActions } from './ndr-row-actions';
import { AgeChip, OoSection, elapsedSince } from '../../orders/_components/order-ops-parts';

/**
 * The parcels running out on Delhivery's NDR panel, on Failed deliveries
 * (2026-12-01, owner: "delivery NDR should be shown on Failed deliveries,
 * not here" — they used to be 73 system issues). The people
 * deciding failed deliveries see which parcels are about to go back, and
 * the queue below carries the same facts on its own rows.
 *
 * Each row can be worked where it stands since 2026-12-31 (owner: "what
 * action my admins will take here?") — see `NdrRowActions`.
 */
export function NdrWatchSection({
  query,
  inQueue,
}: {
  readonly query: UseQueryResult<readonly NdrWatchView[]>;
  /** AWBs that have a request waiting in the queue below. */
  readonly inQueue: ReadonlySet<string>;
}): ReactElement {
  const t = useT();
  const locale = useLocale();
  const rows = query.data ?? [];
  return (
    <OoSection
      title={
        <span className="ez-titled">
          {t('ezDelivery.ndrTitle')}
          <InfoButton title={t('ezDelivery.ndrTitle')} text={t('ezDelivery.ndrInfo')} />
        </span>
      }
      // Not in the table header: phones hide the header row.
      note={
        query.data === undefined ? undefined : rows.length === 0 ? (
          t('ezDelivery.shown', { n: 0 })
        ) : (
          <span className="ez-titled">
            {t('ezDelivery.shown', { n: rows.length })} · {t('ndrAct.guideTitle')}
            <InfoButton
              title={t('ndrAct.guideTitle')}
              facts={[
                { label: t('ndrAct.guidePhone'), value: t('ndrAct.guidePhoneText') },
                { label: t('ndrAct.tryAgain'), value: t('ndrAct.guideTryText') },
                { label: t('ndrAct.fix'), value: t('ndrAct.guideFixText') },
                { label: t('ndrAct.sendBack'), value: t('ndrAct.guideBackText') },
              ]}
            />
          </span>
        )
      }
      tone={rows.length > 0 ? 'warn' : undefined}
      flush
    >
      {query.isLoading ? (
        <div className="oo-card__pad">
          <SkeletonRows rows={2} cols={3} label={t('ezDelivery.ndrTitle')} />
        </div>
      ) : query.isError || query.data === undefined ? (
        <div className="oo-card__pad">
          <ErrorState
            message={query.error?.message ?? t('ezDelivery.ndrCouldNotRead')}
            retry={() => void query.refetch()}
          />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          bare
          tone="positive"
          icon={<Hourglass size={20} />}
          title={t('ezDelivery.ndrNone')}
        />
      ) : (
        <Table caption={t('ezDelivery.ndrTitle')}>
          <THead>
            <Tr>
              <Th>{t('ezDelivery.ndrColParcel')}</Th>
              <Th>{t('ezDelivery.ndrColState')}</Th>
              <Th>{t('ezDelivery.ndrColReason')}</Th>
              <Th>{t('ndrAct.whatToDo')}</Th>
            </Tr>
          </THead>
          <TBody>
            {rows.map((r) => (
              <Tr key={r.shipmentId}>
                <Td>
                  {r.orderId !== null ? (
                    <Link href={`/orders/${r.orderId}`} className="oo-link sk-ident">
                      {r.orderNumber ?? r.shipmentNumber}
                    </Link>
                  ) : (
                    <span className="sk-ident">{r.shipmentNumber}</span>
                  )}
                  {r.awbNumber !== null && r.awbNumber !== '' && (
                    <span className="oo-sub">
                      <AwbCopy awb={r.awbNumber} />
                    </span>
                  )}
                  {r.recipientName !== null && <span className="oo-sub">{r.recipientName}</span>}
                </Td>
                <Td>
                  <div className="oo-stack oo-stack--tight">
                    <NdrChips t={t} row={r} />
                    <span className="oo-faint" title={formatDateTime(r.readAt, locale)}>
                      {t('ezDelivery.ndrRead', { ago: elapsedSince(r.readAt) })}
                    </span>
                    {r.awbNumber !== null && inQueue.has(r.awbNumber) && (
                      <span className="oo-faint">{t('ezDelivery.ndrInQueue')}</span>
                    )}
                  </div>
                </Td>
                <Td className="oo-muted oo-clip">{r.reasonText ?? '—'}</Td>
                <Td>
                  <NdrRowActions row={r} />
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
    </OoSection>
  );
}

/** The panel facts as chips: last attempt (red), deadline (amber), remark. */
export function NdrChips({
  t,
  row,
}: {
  readonly t: Translate<MessageKey>;
  readonly row: NdrWatchView;
}): ReactElement {
  return (
    <span className="oo-row">
      {row.conditions.includes('last-attempt') && (
        <AgeChip tone="late">
          {t('ezDelivery.ndrLast', {
            failed: String(row.attemptsFailed ?? '?'),
            max: String(row.attemptsMax ?? '?'),
          })}
        </AgeChip>
      )}
      {row.conditions.includes('deadline') && (
        <AgeChip tone="aging">
          {(row.deadlineDays ?? 0) <= 0
            ? t('ezDelivery.ndrDeadlineToday')
            : t('ezDelivery.ndrDeadlineTomorrow')}
        </AgeChip>
      )}
      {row.remarkVerified === false && (
        <AgeChip tone="neutral">{t('ezDelivery.ndrRemarkNotVerified')}</AgeChip>
      )}
    </span>
  );
}

/** The same chips on a queue row, when its parcel is running out. */
export function QueueNdrChips({
  t,
  byAwb,
  awb,
}: {
  readonly t: Translate<MessageKey>;
  readonly byAwb: ReadonlyMap<string, NdrWatchView>;
  readonly awb: string | null;
}): ReactElement | null {
  const row = awb === null ? undefined : byAwb.get(awb);
  if (row === undefined) return null;
  return (
    <span className="oo-sub">
      <NdrChips t={t} row={row} />
    </span>
  );
}

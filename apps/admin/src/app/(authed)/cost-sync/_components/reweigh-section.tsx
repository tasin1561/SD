'use client';

import { useState, type ReactElement } from 'react';
import Link from 'next/link';
import { Download } from 'lucide-react';
import { Money } from '@skydrop/ui/components';
import { Button } from '@skydrop/ui/app/button';
import { Table, TableEmpty, TBody, Td, THead, Th, Tr } from '@skydrop/ui/app/data-table';
import { ErrorState } from '@skydrop/ui/app/empty-state';
import { SkeletonRows } from '@skydrop/ui/app/skeleton';
import { InfoButton } from '@/components/easy/info-button';
import { When } from '@/components/easy/when';
import { AfCard, AfSection } from '@/app/(authed)/system/_components/af-parts';
import { useReweighList } from '@/lib/ops-hooks';
import { downloadText } from '@/app/(authed)/ai/_lib/ai-format';
import { useT } from '@/i18n/client';
import { reweighCsv } from './reweigh-csv';

const PAGE = 20;
const KINDS = ['RETURN', 'DELIVERY', 'ALL'] as const;
type Kind = (typeof KINDS)[number];

function OrderLink({
  id,
  number,
  awb,
}: {
  readonly id: string | null;
  readonly number: string | null;
  readonly awb: string;
}): ReactElement {
  return (
    <>
      {id === null ? (
        <span className="af-strong">{number ?? '—'}</span>
      ) : (
        <Link href={`/orders/${id}`} className="af-link">
          {number}
        </Link>
      )}
      <span className="af-small cs-block">{awb}</span>
    </>
  );
}

/** Parcels Delhivery charged more for after weighing them again at the end. */
export function ReweighSection(): ReactElement {
  const t = useT();
  const q = useReweighList();
  const [kind, setKind] = useState<Kind>('RETURN');
  const [shown, setShown] = useState(PAGE);
  const d = q.data;
  const rows = (d?.rows ?? []).filter((r) => kind === 'ALL' || r.kind === kind);
  const extra =
    d === undefined
      ? '0'
      : kind === 'RETURN'
        ? d.returnExtraInr
        : kind === 'DELIVERY'
          ? d.deliveryExtraInr
          : d.allExtraInr;

  return (
    <>
      <AfSection
        id="jp-reweigh"
        title={t('reweigh.title')}
        note={t('reweigh.info')}
        action={
          <Button
            variant="secondary"
            size="sm"
            icon={<Download size={14} />}
            disabled={rows.length === 0}
            onClick={() =>
              downloadText(`delhivery-extra-weight-${rows.length}.csv`, reweighCsv(rows))
            }
          >
            {t('reweigh.download')}
          </Button>
        }
      >
        {q.isLoading ? (
          <AfCard flush>
            <SkeletonRows rows={4} cols={4} label={t('reweigh.title')} />
          </AfCard>
        ) : d === undefined ? (
          <ErrorState message={q.error?.message ?? ''} retry={() => void q.refetch()} />
        ) : (
          <>
            <div className="cs-reweigh-bar">
              <div className="cs-reweigh-kinds" role="group" aria-label={t('reweigh.show')}>
                {KINDS.map((k) => (
                  <Button
                    key={k}
                    variant={kind === k ? 'primary' : 'secondary'}
                    size="sm"
                    aria-pressed={kind === k}
                    onClick={() => {
                      setKind(k);
                      setShown(PAGE);
                    }}
                  >
                    {t(`reweigh.kind.${k}`)}
                  </Button>
                ))}
              </div>
              <p className="af-strong">
                {t('reweigh.count', { n: rows.length })} · <Money amount={extra} />
              </p>
            </div>
            <div className="ez-wrap ez-cards">
              <Table>
                <THead>
                  <Tr>
                    <Th>{t('reweigh.order')}</Th>
                    <Th align="right">{t('reweigh.booked')}</Th>
                    <Th align="right">{t('reweigh.charged')}</Th>
                    <Th align="right">{t('reweigh.before')}</Th>
                    <Th align="right">{t('reweigh.after')}</Th>
                    <Th align="right">{t('reweigh.extra')}</Th>
                    <Th>{t('reweigh.date')}</Th>
                  </Tr>
                </THead>
                <TBody>
                  {rows.length === 0 ? (
                    <TableEmpty colSpan={7}>{t('reweigh.none')}</TableEmpty>
                  ) : (
                    rows.slice(0, shown).map((r) => (
                      <Tr key={r.awbNumber}>
                        <Td>
                          <OrderLink id={r.orderId} number={r.orderNumber} awb={r.awbNumber} />
                        </Td>
                        <Td align="right">{t('reweigh.grams', { n: r.bookedGrams })}</Td>
                        <Td align="right">{t('reweigh.grams', { n: r.chargedGrams })}</Td>
                        <Td align="right">
                          <Money amount={r.beforeInr} />
                        </Td>
                        <Td align="right">
                          <Money amount={r.afterInr} />
                        </Td>
                        <Td align="right">
                          <span className="af-strong">
                            <Money amount={r.extraInr} />
                          </span>
                        </Td>
                        <Td>
                          <When iso={r.at} />
                        </Td>
                      </Tr>
                    ))
                  )}
                </TBody>
              </Table>
            </div>
            {rows.length > shown && (
              <Button variant="ghost" size="sm" onClick={() => setShown((n) => n + 50)}>
                {t('reweigh.more', { n: rows.length - shown })}
              </Button>
            )}
          </>
        )}
      </AfSection>

      {d !== undefined && d.unpricedReturns.length > 0 && (
        <AfSection
          id="jp-unpriced"
          title={
            <span className="ez-titled">
              {t('reweigh.unpriced', { n: d.unpricedReturns.length })}
              <InfoButton
                title={t('reweigh.unpriced', { n: d.unpricedReturns.length })}
                text={t('reweigh.unpricedInfo')}
              />
            </span>
          }
        >
          <div className="ez-wrap ez-cards">
            <Table>
              <THead>
                <Tr>
                  <Th>{t('reweigh.order')}</Th>
                  <Th>{t('reweigh.courier')}</Th>
                  <Th>{t('reweigh.received')}</Th>
                  <Th>{t('reweigh.charges')}</Th>
                </Tr>
              </THead>
              <TBody>
                {d.unpricedReturns.map((r) => (
                  <Tr key={r.awbNumber}>
                    <Td>
                      <OrderLink id={r.orderId} number={r.orderNumber} awb={r.awbNumber} />
                    </Td>
                    <Td>{r.courierCode}</Td>
                    <Td>
                      <When iso={r.receivedAt} />
                    </Td>
                    <Td>
                      {r.charges.length === 0
                        ? t('reweigh.noCharges')
                        : r.charges.map((c, i) => (
                            <span key={i} className="af-small cs-block">
                              {t(c.kind === 'DEBIT' ? 'reweigh.taken' : 'reweigh.refunded')}{' '}
                              <Money amount={c.amountInr} /> · {c.status ?? '—'} ·{' '}
                              <When iso={c.at} />
                            </span>
                          ))}
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </div>
        </AfSection>
      )}
    </>
  );
}

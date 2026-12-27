'use client';

import { useState, type ReactElement } from 'react';
import { AlertTriangle, PackageCheck } from 'lucide-react';
import { AsyncButton } from '@skydrop/ui/app/async-button';
import { Table, TBody, Td, Th, THead, Tr } from '@skydrop/ui/app/data-table';
import { EmptyState } from '@skydrop/ui/app/empty-state';
import { PageHeader } from '@skydrop/ui/app/page-header';
import { SkeletonRows } from '@skydrop/ui/app/skeleton';
import { Ident, Num } from '@skydrop/ui/components';
import { Code } from '@/components/easy/code-label';
import { useT } from '@/i18n/client';
import {
  CATCH_UP_PERMISSION,
  useCatchUpPreview,
  useCatchUpRun,
  type CatchUpRunResult,
} from '@/lib/catch-up-hooks';
import { serverVerdict } from '@/lib/server-verdict';
import { usePermission } from '@/lib/use-permission';
import {
  Actions,
  AreaPage,
  Callout,
  InlineError,
  Note,
  Panel,
  Stack,
} from '../../../inventory/_components/stock-kit';
import './catch-up.css';

/** Orders per request: one request stays well inside the proxy's 100 s. */
const CHUNK = 20;

/**
 * Orders the courier is ahead of: collected before their pack or handover
 * scan, or delivered while a road scan was missed. Shows what catching
 * them up does to stock and billing FIRST; the run is one button, sent in
 * small batches with a running count.
 */
export function CatchUpIndex(): ReactElement {
  const t = useT();
  const allowed = usePermission(CATCH_UP_PERMISSION);
  const preview = useCatchUpPreview();
  const run = useCatchUpRun();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [stopped, setStopped] = useState<CatchUpRunResult['stopped']>([]);
  const [error, setError] = useState<string | null>(null);

  const runAll = async (): Promise<void> => {
    const total = preview.data?.total ?? 0;
    setError(null);
    setStopped([]);
    setProgress({ done: 0, total });
    let done = 0;
    const halted: Array<CatchUpRunResult['stopped'][number]> = [];
    // A stopped order stays a candidate, so the loop ends when a batch
    // moves nothing new rather than when the list is empty.
    for (let guard = 0; guard < 200; guard += 1) {
      try {
        const r = await run.mutateAsync({ limit: CHUNK });
        done += r.moved;
        for (const s of r.stopped) {
          if (!halted.some((h) => h.orderNumber === s.orderNumber)) halted.push(s);
        }
        setProgress({ done, total });
        setStopped([...halted]);
        if (r.remaining === 0 || r.moved === 0) break;
      } catch (e) {
        setError(serverVerdict(e));
        break;
      }
    }
  };

  if (!allowed) {
    return (
      <AreaPage>
        <PageHeader title={t('catchUp.title')} />
        <Callout tone="warn" icon={<AlertTriangle size={16} />}>
          {t('catchUp.superAdminOnly')}
        </Callout>
      </AreaPage>
    );
  }

  const p = preview.data;
  return (
    <AreaPage>
      <PageHeader
        breadcrumbs={[
          { label: t('warehousePickupsPickupsIndex.warehouse'), href: '/warehouse' },
          { label: t('catchUp.title') },
        ]}
        title={t('catchUp.title')}
      />

      <Stack>
        <Note>{t('catchUp.intro')}</Note>

        {preview.isLoading && (
          <Panel flush>
            <SkeletonRows rows={4} />
          </Panel>
        )}
        {preview.isError && <InlineError message={serverVerdict(preview.error)} />}

        {p !== undefined && p.total === 0 && (
          <Panel>
            <EmptyState
              icon={<PackageCheck size={28} />}
              title={t('catchUp.allLevel')}
              description={t('catchUp.allLevelBody')}
            />
          </Panel>
        )}

        {p !== undefined && p.total > 0 && (
          <>
            <div className="cu-tiles">
              <Tile label={t('catchUp.behind')} value={p.total} />
              <Tile label={t('catchUp.delivered')} value={p.byWhere.delivered} />
              <Tile label={t('catchUp.onTheRoad')} value={p.byWhere.in_transit} />
              <Tile label={t('catchUp.comingBack')} value={p.byWhere.returning} />
              {p.byWhere.lost > 0 && <Tile label={t('catchUp.lost')} value={p.byWhere.lost} />}
            </div>

            <Panel title={t('catchUp.whatChanges')}>
              <ul className="cu-effects">
                <li>
                  <strong>{t('catchUp.stockTitle')}</strong>{' '}
                  {t('catchUp.stockBody', {
                    orders: String(p.toPack),
                    units: String(p.unitsOffShelf),
                  })}
                </li>
                <li>
                  <strong>{t('catchUp.billingTitle')}</strong>{' '}
                  {t('catchUp.billingBody', {
                    orders: String(p.toDeliver),
                    amount: p.chargesToBillInr,
                  })}
                </li>
                <li>
                  <strong>{t('catchUp.codTitle')}</strong>{' '}
                  {t('catchUp.codBody', { amount: p.codOnDeliveredInr })}
                </li>
                <li>
                  <strong>{t('catchUp.goingForwardTitle')}</strong>{' '}
                  {p.enabled ? t('catchUp.goingForwardOn') : t('catchUp.goingForwardOff')}
                </li>
              </ul>
              <Actions>
                <AsyncButton
                  onAction={runAll}
                  labels={{
                    idle: t('catchUp.run', { count: String(p.total) }),
                    busy:
                      progress === null
                        ? t('catchUp.working')
                        : t('catchUp.progress', {
                            done: String(progress.done),
                            total: String(progress.total),
                          }),
                    done: t('catchUp.finished'),
                  }}
                  minBusyMs={0}
                />
              </Actions>
              {error !== null && <InlineError message={error} />}
            </Panel>

            <Panel title={t('catchUp.byCourier')}>
              <div className="cu-pairs">
                {Object.entries(p.byCourier).map(([k, v]) => (
                  <span key={k}>
                    {k}: <Num value={v} />
                  </span>
                ))}
                {Object.entries(p.byFrom).map(([k, v]) => (
                  <span key={k}>
                    <Code value={k} />: <Num value={v} />
                  </span>
                ))}
              </div>
            </Panel>

            <Panel title={t('catchUp.first30')} flush>
              <div className="cu-scroll">
                <Table>
                  <THead>
                    <Tr>
                      <Th>{t('catchUp.order')}</Th>
                      <Th>{t('catchUp.courier')}</Th>
                      <Th>{t('catchUp.now')}</Th>
                      <Th>{t('catchUp.becomes')}</Th>
                      <Th>{t('catchUp.scanned')}</Th>
                    </Tr>
                  </THead>
                  <TBody>
                    {p.sample.map((r) => (
                      <Tr key={r.orderNumber}>
                        <Td>
                          <Ident value={r.orderNumber} />
                        </Td>
                        <Td>{r.courier}</Td>
                        <Td>
                          <Code value={r.from} />
                        </Td>
                        <Td>
                          <Code value={r.to} />
                        </Td>
                        <Td className="cu-nowrap">{new Date(r.scanAt).toLocaleString()}</Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
              </div>
            </Panel>
          </>
        )}

        {stopped.length > 0 && (
          <Panel title={t('catchUp.stoppedTitle')}>
            <Note tone="warn">{t('catchUp.stoppedBody')}</Note>
            <ul className="cu-stopped">
              {stopped.map((s) => (
                <li key={s.orderNumber}>
                  <Ident value={s.orderNumber} /> — <Code value={s.at} /> →{' '}
                  <Code value={s.wanted} />
                </li>
              ))}
            </ul>
          </Panel>
        )}

        {p !== undefined && p.notPickedYet > 0 && (
          <Callout tone="warn" icon={<AlertTriangle size={16} />}>
            {t('catchUp.notPicked', { count: String(p.notPickedYet) })}{' '}
            {p.notPickedYetSample.join(', ')}
          </Callout>
        )}
      </Stack>
    </AreaPage>
  );
}

function Tile({ label, value }: { readonly label: string; readonly value: number }): ReactElement {
  return (
    <div className="cu-tile">
      <span className="cu-tile__value">
        <Num value={value} />
      </span>
      <span className="cu-tile__label">{label}</span>
    </div>
  );
}

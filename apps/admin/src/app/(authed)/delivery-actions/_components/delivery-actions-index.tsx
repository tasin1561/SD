'use client';

import { AwbCopy } from '@skydrop/ui/app/awb-copy';
import { useMemo, useState, type ReactElement } from 'react';
import Link from 'next/link';
import { AlertTriangle, Truck } from 'lucide-react';
import { PageHeader } from '@skydrop/ui/app/page-header';
import { Button } from '@skydrop/ui/app/button';
import { AsyncButton } from '@skydrop/ui/app/async-button';
import { Checkbox } from '@skydrop/ui/app/checkbox';
import { Dialog, DialogFooter } from '@skydrop/ui/app/dialog';
import { EmptyState, ErrorState } from '@skydrop/ui/app/empty-state';
import { SkeletonRows } from '@skydrop/ui/app/skeleton';
import { StatusChip } from '@skydrop/ui/app/status-chip';
import { TextArea } from '@skydrop/ui/app/text-field';
import {
  SelectAllTh,
  SelectTd,
  Table,
  TBody,
  THead,
  Td,
  Th,
  Tr,
  useRowSelection,
} from '@skydrop/ui/app/data-table';
import {
  BulkActions,
  BulkSelectStrip,
  deliveryDecisionBulkActions,
  type BulkResponse,
  type BulkTransport,
} from '@skydrop/ui/app/bulk-actions';
import { useUiT } from '@skydrop/ui/app/i18n-client';
import { useApiClient } from '@skydrop/auth/client';
import {
  useDecideDeliveryAction,
  useDeliveryActionQueue,
  useNdrWatch,
  type AdminDeliveryActionView,
} from '@/lib/ops-hooks';
import { NdrWatchSection, QueueNdrChips } from './ndr-watch-section';
import { usePermission } from '@/lib/use-permission';
import { serverVerdict } from '@/lib/server-verdict';
import {
  AgeChip,
  Notice,
  OoCard,
  OoSection,
  elapsedSince,
} from '../../orders/_components/order-ops-parts';
import { InfoButton } from '@/components/easy/info-button';
import '@/components/easy/easy.css';
import { useLocale, useT } from '@/i18n/client';
import { formatDateTime } from '@/i18n/format';
import type { Translate } from '@skydrop/ui/app/i18n';
import type { MessageKey } from '@/i18n/catalog';

/**
 * The operator gate for failed deliveries (CUR-10).
 *
 * A seller has asked us to do something about a parcel that could not be
 * delivered. Approving a re-attempt dispatches a van; approving an RTO
 * turns a moving parcel into a return. Neither may be fired by a
 * seller-facing handler, which is the entire reason this queue exists —
 * a person decides, and the decision is recorded with its reason.
 *
 * RECALL is the exception and is worth recognising on sight: it asks our
 * own agents to phone the customer and reaches no courier at all.
 */
function actionLabel(t: Translate<MessageKey>, a: AdminDeliveryActionView['action']): string {
  switch (a) {
    case 'REATTEMPT':
      return t('deliveryActionsDeliveryActionsIndex.reAttemptDelivery');
    case 'RECALL':
      return t('deliveryActionsDeliveryActionsIndex.callTheCustomer');
    case 'RTO':
      return t('deliveryActionsDeliveryActionsIndex.returnToUs');
  }
}

function statusLabel(t: Translate<MessageKey>, s: AdminDeliveryActionView['status']): string {
  switch (s) {
    case 'PENDING':
      return t('ezDelivery.stPending');
    case 'APPROVED':
      return t('ezDelivery.stApproved');
    case 'EXECUTED':
      return t('ezDelivery.stExecuted');
    case 'FAILED':
      return t('ezDelivery.stFailed');
    case 'REJECTED':
      return t('ezDelivery.stRejected');
    case 'EXPIRED':
      return t('ezDelivery.stExpired');
  }
}

function statusKind(
  s: AdminDeliveryActionView['status'],
): 'pending' | 'confirmed' | 'failed' | 'cancelled' {
  switch (s) {
    case 'PENDING':
    case 'APPROVED':
      return 'pending';
    case 'EXECUTED':
      return 'confirmed';
    case 'FAILED':
      return 'failed';
    case 'REJECTED':
    case 'EXPIRED':
      return 'cancelled';
  }
}

export function DeliveryActionsIndex(): ReactElement {
  const t = useT();
  const locale = useLocale();

  const canDecide = usePermission('courier.ops.write');
  const [showAll, setShowAll] = useState(false);
  const queue = useDeliveryActionQueue(showAll ? undefined : 'PENDING');
  // Delhivery's NDR facts (2026-12-01): parcels running out, shown above the
  // queue and as chips on the queue rows they match (by waybill).
  const ndr = useNdrWatch();
  const ndrByAwb = useMemo(
    () => new Map((ndr.data ?? []).flatMap((n) => (n.awbNumber ? [[n.awbNumber, n]] : []))),
    [ndr.data],
  );
  const decide = useDecideDeliveryAction();

  const [deciding, setDeciding] = useState<{
    row: AdminDeliveryActionView;
    decision: 'approve' | 'reject';
  } | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  /** Resolves true when the decision landed; false when refused (the reason is in `error`). */
  async function submit(): Promise<boolean> {
    if (deciding === null) return false;
    setError(null);
    if (deciding.decision === 'reject' && note.trim().length < 5) {
      setError(t('deliveryActionsDeliveryActionsIndex.sayWhyTheClientSees'));
      return false;
    }
    try {
      await decide.mutateAsync({
        requestId: deciding.row.id,
        decision: deciding.decision,
        ...(note.trim() === '' ? {} : { note: note.trim() }),
      });
      setNote('');
      setDeciding(null);
      return true;
    } catch (err) {
      setError(serverVerdict(err));
      return false;
    }
  }

  const rows = queue.data ?? [];

  // ── Decide many at once: only requests that are waiting on US ───────
  // A decided request, and one the client's own staff decide, get no tick:
  // the server would refuse them, so they are not offered.
  const uiT = useUiT();
  const client = useApiClient();
  const decidable = useMemo(
    () =>
      canDecide
        ? (queue.data ?? [])
            .filter((r) => r.status === 'PENDING' && !r.waitingOnSeller)
            .map((r) => r.id)
        : [],
    [queue.data, canDecide],
  );
  const selection = useRowSelection(decidable);
  const bulkActions = useMemo(
    () => deliveryDecisionBulkActions({ t: uiT, may: () => canDecide }),
    [uiT, canDecide],
  );
  const bulkTransport = useMemo<BulkTransport>(
    () => ({
      post: (path, body) => client.request<BulkResponse>(path, { method: 'POST', body }),
      download: (path, body) => client.requestStream(path, { method: 'POST', body }),
    }),
    [client],
  );
  const mayBulk = bulkActions.length > 0 && decidable.length > 0;

  return (
    <div className="oo-page ez-touch">
      <PageHeader
        title={
          <span className="ez-titled">
            {t('deliveryActionsDeliveryActionsIndex.failedDeliveries')}
            <InfoButton
              title={t('deliveryActionsDeliveryActionsIndex.failedDeliveries')}
              text={t('deliveryActionsDeliveryActionsIndex.whatClientsHaveAskedUs')}
            />
          </span>
        }
      />

      <NdrWatchSection
        query={ndr}
        inQueue={
          new Set(
            (queue.data ?? [])
              .filter((r) => r.status === 'PENDING')
              .flatMap((r) => (r.shipment?.awbNumber ? [r.shipment.awbNumber] : [])),
          )
        }
      />

      <OoCard>
        <Checkbox
          checked={showAll}
          onChange={(e) => setShowAll(e.target.checked)}
          label={t('deliveryActionsDeliveryActionsIndex.showDecidedRequestsToo')}
        />
      </OoCard>

      <OoSection
        title={
          showAll
            ? t('deliveryActionsDeliveryActionsIndex.allRequests')
            : t('deliveryActionsDeliveryActionsIndex.waitingOnADecision')
        }
        note={queue.data === undefined ? undefined : t('ezDelivery.shown', { n: rows.length })}
        flush
      >
        {queue.isLoading ? (
          <div className="oo-card__pad">
            <SkeletonRows
              rows={4}
              cols={6}
              label={t('deliveryActionsDeliveryActionsIndex.loadingTheQueue')}
            />
          </div>
        ) : queue.isError || queue.data === undefined ? (
          <div className="oo-card__pad">
            <ErrorState
              message={
                queue.error?.message ??
                t('deliveryActionsDeliveryActionsIndex.couldNotReadTheQueue')
              }
              retry={() => void queue.refetch()}
            />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            bare
            tone={showAll ? 'neutral' : 'positive'}
            icon={<Truck size={20} />}
            title={
              showAll
                ? t('deliveryActionsDeliveryActionsIndex.noRequestsYet')
                : t('deliveryActionsDeliveryActionsIndex.nothingWaiting')
            }
            description={
              showAll
                ? t('deliveryActionsDeliveryActionsIndex.noClientHasAskedFor')
                : t('deliveryActionsDeliveryActionsIndex.nothingWaitingFailedDeliveriesAppear')
            }
          />
        ) : (
          <div className={mayBulk ? 'sk-bulk-table' : undefined}>
            {mayBulk && <BulkSelectStrip selection={selection} />}
            <Table caption={t('deliveryActionsDeliveryActionsIndex.failedDeliveryRequests')}>
              <THead>
                <Tr>
                  {mayBulk && (
                    <SelectAllTh selection={selection} label={uiT('ui.bulk.selectPage')} />
                  )}
                  <Th>{t('deliveryActionsDeliveryActionsIndex.order')}</Th>
                  <Th>{t('deliveryActionsDeliveryActionsIndex.client')}</Th>
                  <Th>
                    <span className="ez-titled">
                      {t('deliveryActionsDeliveryActionsIndex.askedFor')}
                      {/* What approving each kind of request does. */}
                      <InfoButton
                        title={t('deliveryActionsDeliveryActionsIndex.askedFor')}
                        text={t('deliveryActionsDeliveryActionsIndex.approvingAReAttemptSends')}
                        facts={[
                          {
                            label: t('deliveryActionsDeliveryActionsIndex.reAttemptDelivery'),
                            value: t('ezDelivery.doReattempt'),
                          },
                          {
                            label: t('deliveryActionsDeliveryActionsIndex.callTheCustomer'),
                            value: t('deliveryActionsDeliveryActionsIndex.queuesTheOrderForOne'),
                          },
                          {
                            label: t('deliveryActionsDeliveryActionsIndex.returnToUs'),
                            value: t('ezDelivery.doReturn'),
                          },
                        ]}
                      />
                    </span>
                  </Th>
                  <Th>{t('deliveryActionsDeliveryActionsIndex.why')}</Th>
                  <Th>
                    <span className="ez-titled">
                      {t('deliveryActionsDeliveryActionsIndex.state')}
                      <InfoButton
                        title={t('deliveryActionsDeliveryActionsIndex.state')}
                        facts={[
                          { label: t('ezDelivery.stPending'), value: t('ezDelivery.isPending') },
                          { label: t('ezDelivery.stApproved'), value: t('ezDelivery.isApproved') },
                          { label: t('ezDelivery.stExecuted'), value: t('ezDelivery.isExecuted') },
                          { label: t('ezDelivery.stFailed'), value: t('ezDelivery.isFailed') },
                          { label: t('ezDelivery.stRejected'), value: t('ezDelivery.isRejected') },
                          { label: t('ezDelivery.stExpired'), value: t('ezDelivery.isExpired') },
                        ]}
                      />
                    </span>
                  </Th>
                  <Th align="right">{t('deliveryActionsDeliveryActionsIndex.decide')}</Th>
                </Tr>
              </THead>
              <TBody>
                {rows.map((r) => (
                  <Tr key={r.id} selected={mayBulk && selection.isSelected(r.id)}>
                    {mayBulk &&
                      (decidable.includes(r.id) ? (
                        <SelectTd
                          selection={selection}
                          id={r.id}
                          label={uiT('ui.bulk.selectRow', {
                            name: r.order?.orderNumber ?? r.id.slice(0, 8),
                          })}
                        />
                      ) : (
                        <td className="sk-td sk-td--select" aria-hidden />
                      ))}
                    <Td>
                      <Link
                        href={`/orders?q=${r.order?.orderNumber ?? ''}`}
                        className="oo-link sk-ident"
                      >
                        {r.order?.orderNumber ?? '—'}
                      </Link>
                      {r.shipment?.awbNumber != null && r.shipment.awbNumber !== '' ? (
                        <span className="oo-sub">
                          <AwbCopy awb={r.shipment.awbNumber} />
                        </span>
                      ) : (
                        <span className="oo-sub sk-ident">{r.shipment?.shipmentNumber ?? ''}</span>
                      )}
                      <QueueNdrChips t={t} byAwb={ndrByAwb} awb={r.shipment?.awbNumber ?? null} />
                    </Td>
                    <Td className="oo-muted">
                      {r.seller?.companyName ?? '—'}
                      {r.resellerStore !== null && (
                        <span className="oo-sub">
                          {t('deliveryActionsDeliveryActionsIndex.memberStore', {
                            value: r.resellerStore.displayName ?? r.resellerStore.name,
                          })}
                        </span>
                      )}
                    </Td>
                    <Td>
                      <span className="oo-strong">{actionLabel(t, r.action)}</span>
                      {r.action === 'RECALL' && (
                        <span className="oo-sub">
                          {t('deliveryActionsDeliveryActionsIndex.noCourierInvolved')}
                        </span>
                      )}
                    </Td>
                    <Td className="oo-muted oo-clip">{r.reason}</Td>
                    <Td>
                      <div className="oo-stack oo-stack--tight">
                        <span className="oo-row">
                          <StatusChip
                            size="sm"
                            kind={statusKind(r.status)}
                            label={statusLabel(t, r.status)}
                          />
                          <AgeChip
                            title={t('deliveryActionsDeliveryActionsIndex.asked', {
                              value: formatDateTime(r.createdAt, locale),
                            })}
                          >
                            {elapsedSince(r.createdAt)}
                          </AgeChip>
                        </span>
                        {r.executionError !== null && (
                          <span className="oo-error">{r.executionError}</span>
                        )}
                        {r.decisionNote !== null && (
                          <span className="oo-faint">{r.decisionNote}</span>
                        )}
                      </div>
                    </Td>
                    <Td align="right">
                      {r.waitingOnSeller ? (
                        // Seller staff decide this one — the Reseller
                        // store's policy says so. Skydrop admin can see it,
                        // and the server refuses a decision here anyway.
                        <span className="oo-muted">
                          {t('deliveryActionsDeliveryActionsIndex.waitingOnClientStaff')}
                        </span>
                      ) : r.status === 'PENDING' && canDecide ? (
                        <div className="oo-row oo-row--end">
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => {
                              setDeciding({ row: r, decision: 'approve' });
                              setNote('');
                            }}
                          >
                            {t('deliveryActionsDeliveryActionsIndex.approve')}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setDeciding({ row: r, decision: 'reject' });
                              setNote('');
                            }}
                          >
                            {t('deliveryActionsDeliveryActionsIndex.decline')}
                          </Button>
                        </div>
                      ) : (
                        <span className="oo-faint">—</span>
                      )}
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
            <BulkActions
              selection={selection}
              actions={bulkActions}
              transport={bulkTransport}
              labelFor={(id) => rows.find((r) => r.id === id)?.order?.orderNumber}
              explain={(e) => serverVerdict(e)}
              onDone={() => void queue.refetch()}
              info={<InfoButton title={uiT('ui.bulk.region')} text={uiT('ui.bulk.info')} />}
            />
          </div>
        )}
      </OoSection>

      <Dialog
        open={deciding !== null}
        onOpenChange={(next) => {
          if (!next) {
            setDeciding(null);
            setError(null);
          }
        }}
        title={
          deciding?.decision === 'approve'
            ? t('deliveryActionsDeliveryActionsIndex.approve2', {
                value: deciding ? actionLabel(t, deciding.row.action) : '',
              })
            : t('deliveryActionsDeliveryActionsIndex.declineThisRequest')
        }
        description={
          deciding?.decision === 'approve'
            ? deciding.row.action === 'RECALL'
              ? t('deliveryActionsDeliveryActionsIndex.queuesTheOrderForOne')
              : t('deliveryActionsDeliveryActionsIndex.thisReachesDelhiveryARe')
            : t('deliveryActionsDeliveryActionsIndex.theClientSeesYourReason')
        }
        footer={
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeciding(null)}>
              {t('deliveryActionsDeliveryActionsIndex.cancel')}
            </Button>
            <AsyncButton
              variant="primary"
              labels={{
                idle:
                  deciding?.decision === 'approve'
                    ? t('deliveryActionsDeliveryActionsIndex.approveAndAct')
                    : t('deliveryActionsDeliveryActionsIndex.decline'),
                busy: t('deliveryActionsDeliveryActionsIndex.working'),
              }}
              onAction={async () => {
                const ok = await submit();
                if (!ok) throw new Error('refused');
              }}
            />
          </DialogFooter>
        }
      >
        {deciding !== null && (
          <div className="oo-stack">
            <div className="oo-row">
              <span className="sk-ident oo-strong">{deciding.row.order?.orderNumber ?? '—'}</span>
              <span className="oo-muted">
                {deciding.row.seller?.companyName ?? '—'} · {actionLabel(t, deciding.row.action)}
              </span>
            </div>
            {deciding.decision === 'approve' && deciding.row.action !== 'RECALL' && (
              <Notice tone="warn" icon={<AlertTriangle size={16} />}>
                <p>
                  {t(
                    'deliveryActionsDeliveryActionsIndex.delhiveryAnswersAsynchronouslyThisReturns',
                  )}
                </p>
              </Notice>
            )}
            <TextArea
              label={t('deliveryActionsDeliveryActionsIndex.note')}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder={
                deciding.decision === 'approve'
                  ? t('deliveryActionsDeliveryActionsIndex.optionalNoteForTheClient')
                  : t('deliveryActionsDeliveryActionsIndex.eGTwoAttemptsAlready')
              }
            />
            {error !== null && (
              <p className="oo-error" role="alert">
                {error}
              </p>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}

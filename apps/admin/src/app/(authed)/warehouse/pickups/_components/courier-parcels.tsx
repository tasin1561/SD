'use client';

import Link from 'next/link';
import { useMemo, useState, type ReactElement } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, RotateCcw, Wallet } from 'lucide-react';
import { AsyncButton } from '@skydrop/ui/app/async-button';
import { Button } from '@skydrop/ui/app/button';
import { Dialog, DialogFooter } from '@skydrop/ui/app/dialog';
import { SkeletonRows } from '@skydrop/ui/app/skeleton';
import { StatusChip } from '@skydrop/ui/app/status-chip';
import { useToast } from '@skydrop/ui/app/toast';
import type { StatusKind } from '@skydrop/ui/status';
import {
  useBuildLabels,
  useRebookParcel,
  useRebookPreview,
  useRunParcelCheck,
  useWaitingCourierParcels,
  type CourierWallet,
  type RebookResult,
  type WaitingCourierParcel,
} from '@/lib/ops-hooks';
import { downloadPdf } from '@/lib/print-pdf';
import { serverVerdict } from '@/lib/server-verdict';
import { usePermission } from '@/lib/use-permission';
import { useT } from '@/i18n/client';
import { InlineError, Panel, mutationPhase } from '../../../inventory/_components/stock-kit';
import './courier-parcels.css';

type Filter = 'ACTION' | 'ALL';

/** The courier's own status, as a chip colour. Words always ride with it. */
function courierKind(p: WaitingCourierParcel): StatusKind {
  if (p.attention === 'REBOOK') return 'failed';
  if (p.attention === 'STALE' || p.attention === 'NOT_BOOKED') return 'pending';
  switch (p.standing) {
    case 'ALREADY_BOOKED':
      return 'confirmed';
    case 'COLLECTED':
      return 'in-transit';
    case 'BOOKABLE':
      return 'pending';
    default:
      return 'draft';
  }
}

function daysSince(iso: string | null): number | null {
  if (iso === null) return null;
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));
}

function inr(v: string | null): string {
  if (v === null) return '—';
  return `₹${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

/**
 * Shiprocket parcels waiting for collection, with each one's LIVE
 * Shiprocket status (owner, 2026-12-05: "where will I get the Shiprocket
 * pickup status?"). Needs-a-person first, a one-tap Rebook on each, and
 * the wallet balance on top — the two ways a parcel ends up with nobody
 * coming for it.
 *
 * Cards rather than a table: this is worked from a phone at the dock.
 */
export function CourierParcels(): ReactElement {
  const t = useT();
  const toast = useToast();
  const list = useWaitingCourierParcels('shiprocket');
  const runCheck = useRunParcelCheck();
  const canRebook = usePermission('courier.ops.write');
  const [filter, setFilter] = useState<Filter>('ACTION');
  const [rebooking, setRebooking] = useState<WaitingCourierParcel | null>(null);

  const parcels = list.data?.parcels ?? [];
  const wallets = list.data?.wallets ?? [];
  const counts = useMemo(
    () => ({
      rebook: parcels.filter((p) => p.attention === 'REBOOK').length,
      stale: parcels.filter((p) => p.attention === 'STALE').length,
      notBooked: parcels.filter((p) => p.attention === 'NOT_BOOKED').length,
      booked: parcels.filter((p) => p.attention === null && p.standing === 'ALREADY_BOOKED').length,
    }),
    [parcels],
  );
  const needAction = counts.rebook + counts.stale + counts.notBooked;
  const shown =
    filter === 'ACTION' && needAction > 0 ? parcels.filter((p) => p.attention !== null) : parcels;

  async function checkNow(): Promise<void> {
    try {
      await runCheck.mutateAsync();
      toast.success(t('warehousePickupsCourierParcels.checkQueued'));
    } catch (err) {
      toast.error(serverVerdict(err));
    }
  }

  return (
    <Panel
      className="cpx"
      title={t('warehousePickupsCourierParcels.title')}
      subtitle={t('warehousePickupsCourierParcels.subtitle')}
      action={
        <div className="cpx-head-actions">
          <Button
            variant="ghost"
            size="sm"
            icon={<RefreshCw size={14} />}
            disabled={list.isFetching}
            onClick={() => void list.refetch()}
          >
            {list.isFetching
              ? t('warehousePickupsCourierParcels.reading')
              : t('warehousePickupsCourierParcels.refresh')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={runCheck.isPending}
            onClick={() => void checkNow()}
          >
            {t('warehousePickupsCourierParcels.checkAndReAsk')}
          </Button>
        </div>
      }
    >
      {wallets.map((w) => (
        <WalletLine key={w.accountId} wallet={w} />
      ))}

      {list.isError ? (
        <InlineError message={serverVerdict(list.error)} retry={() => void list.refetch()} />
      ) : list.isLoading ? (
        <SkeletonRows rows={3} cols={3} />
      ) : parcels.length === 0 ? (
        <p className="cpx-empty">
          <CheckCircle2 size={16} aria-hidden />{' '}
          {t('warehousePickupsCourierParcels.nothingWaiting')}
        </p>
      ) : (
        <>
          <div
            className="cpx-summary"
            role="group"
            aria-label={t('warehousePickupsCourierParcels.filter')}
          >
            <button
              type="button"
              className="cpx-pill"
              data-on={filter === 'ACTION' ? '1' : undefined}
              data-tone={needAction > 0 ? 'bad' : 'good'}
              aria-pressed={filter === 'ACTION'}
              onClick={() => setFilter('ACTION')}
            >
              {t('warehousePickupsCourierParcels.needAction', { n: String(needAction) })}
            </button>
            <button
              type="button"
              className="cpx-pill"
              data-on={filter === 'ALL' || needAction === 0 ? '1' : undefined}
              aria-pressed={filter === 'ALL'}
              onClick={() => setFilter('ALL')}
            >
              {t('warehousePickupsCourierParcels.all', { n: String(parcels.length) })}
            </button>
            <span className="cpx-tally">
              {t('warehousePickupsCourierParcels.tally', {
                rebook: String(counts.rebook),
                stale: String(counts.stale),
                notBooked: String(counts.notBooked),
                booked: String(counts.booked),
              })}
            </span>
          </div>

          <ul className="cpx-list">
            {shown.map((p) => (
              <ParcelCard
                key={p.shipmentId}
                parcel={p}
                canRebook={canRebook}
                onRebook={() => setRebooking(p)}
              />
            ))}
          </ul>
        </>
      )}

      <RebookDialog parcel={rebooking} onClose={() => setRebooking(null)} />
    </Panel>
  );
}

function WalletLine({ wallet }: { readonly wallet: CourierWallet }): ReactElement {
  const t = useT();
  return (
    <div
      className="cpx-wallet"
      data-low={wallet.low ? '1' : undefined}
      role={wallet.low ? 'alert' : undefined}
    >
      <Wallet size={16} aria-hidden />
      <span className="cpx-wallet__label">{wallet.accountLabel}</span>
      <strong className="sk-figure">{inr(wallet.balanceInr)}</strong>
      {wallet.low ? (
        <span className="cpx-wallet__note">
          {t('warehousePickupsCourierParcels.walletLow', { warn: inr(wallet.warnBelowInr) })}
        </span>
      ) : wallet.averageDailySpendInr !== null ? (
        <span className="cpx-wallet__note">
          {t('warehousePickupsCourierParcels.walletSpend', {
            daily: inr(wallet.averageDailySpendInr),
          })}
        </span>
      ) : null}
    </div>
  );
}

function ParcelCard({
  parcel: p,
  canRebook,
  onRebook,
}: {
  readonly parcel: WaitingCourierParcel;
  readonly canRebook: boolean;
  readonly onRebook: () => void;
}): ReactElement {
  const t = useT();
  const days = daysSince(p.awbGeneratedAt);
  const why =
    p.attention === 'REBOOK'
      ? t('warehousePickupsCourierParcels.whyRebook')
      : p.attention === 'STALE'
        ? t('warehousePickupsCourierParcels.whyStale', { days: String(days ?? 0) })
        : p.attention === 'NOT_BOOKED'
          ? t('warehousePickupsCourierParcels.whyNotBooked')
          : null;
  const showRebook = canRebook && p.standing !== 'COLLECTED';

  return (
    <li className="cpx-card" data-attention={p.attention ?? undefined}>
      <div className="cpx-card__top">
        <div className="cpx-card__who">
          {p.orderId !== null ? (
            <Link href={`/orders/${p.orderId}`} className="cpx-card__order">
              {p.orderNumber ?? p.shipmentId.slice(0, 8)}
            </Link>
          ) : (
            <span className="cpx-card__order">{p.orderNumber ?? p.shipmentId.slice(0, 8)}</span>
          )}
          <span className="cpx-card__name">{p.recipientName}</span>
          {p.sellerOrderRef !== null && (
            <span className="cpx-card__meta">
              {t('warehousePickupsCourierParcels.clientRef', { ref: p.sellerOrderRef })}
            </span>
          )}
        </div>
        <StatusChip
          size="sm"
          kind={courierKind(p)}
          label={p.courierStatus ?? t('warehousePickupsCourierParcels.statusUnreadable')}
        />
      </div>

      <dl className="cpx-card__facts">
        <div>
          <dt>{t('warehousePickupsCourierParcels.awb')}</dt>
          <dd className="sk-figure">{p.awbNumber ?? '—'}</dd>
        </div>
        <div>
          <dt>{t('warehousePickupsCourierParcels.cod')}</dt>
          <dd className="sk-figure">
            {p.codAmountInr === null
              ? t('warehousePickupsCourierParcels.prepaid')
              : inr(p.codAmountInr)}
          </dd>
        </div>
        <div>
          <dt>{t('warehousePickupsCourierParcels.awbAge')}</dt>
          <dd>
            {days === null
              ? '—'
              : t('warehousePickupsCourierParcels.daysAgo', { days: String(days) })}
          </dd>
        </div>
        <div>
          <dt>{t('warehousePickupsCourierParcels.ours')}</dt>
          <dd>
            {p.ourStatus === 'HANDED_TO_COURIER'
              ? t('warehousePickupsCourierParcels.handedOverOurSide')
              : t('warehousePickupsCourierParcels.atWarehouse', { warehouse: p.warehouseName })}
          </dd>
        </div>
      </dl>

      {(why !== null || showRebook) && (
        <div className="cpx-card__foot">
          {why !== null && (
            <p className="cpx-card__why">
              <AlertTriangle size={14} aria-hidden /> {why}
            </p>
          )}
          {showRebook && (
            <Button
              variant={p.attention === 'REBOOK' || p.attention === 'STALE' ? 'primary' : 'ghost'}
              size="sm"
              icon={<RotateCcw size={14} />}
              onClick={onRebook}
            >
              {t('warehousePickupsCourierParcels.rebook')}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

function RebookDialog({
  parcel,
  onClose,
}: {
  readonly parcel: WaitingCourierParcel | null;
  readonly onClose: () => void;
}): ReactElement {
  const t = useT();
  const toast = useToast();
  const preview = useRebookPreview(parcel?.shipmentId ?? null);
  const rebook = useRebookParcel();
  const labels = useBuildLabels();
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<RebookResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const options = preview.data?.options ?? [];
  const chosen = picked ?? options[0]?.courierCompanyId ?? null;

  function close(): void {
    setPicked(null);
    setResult(null);
    setError(null);
    rebook.reset();
    onClose();
  }

  async function confirm(): Promise<void> {
    if (parcel === null) return;
    setError(null);
    try {
      const r = await rebook.mutateAsync({
        shipmentId: parcel.shipmentId,
        courierCompanyId: chosen,
      });
      setResult(r);
      if (r.awbNumber !== null)
        toast.success(t('warehousePickupsCourierParcels.rebooked', { awb: r.awbNumber }));
    } catch (err) {
      setError(serverVerdict(err));
    }
  }

  async function printLabel(shipmentId: string): Promise<void> {
    try {
      const sheet = await labels.mutateAsync([shipmentId]);
      if (sheet.failed.length > 0) {
        toast.error(sheet.failed[0]?.reason ?? t('warehousePickupsCourierParcels.labelNotReady'));
        return;
      }
      downloadPdf(sheet.pdfBase64, sheet.fileName);
    } catch (err) {
      toast.error(serverVerdict(err));
    }
  }

  const done = result !== null && result.awbNumber !== null;

  return (
    <Dialog
      open={parcel !== null}
      onOpenChange={(next) => {
        if (!next) close();
      }}
      size="md"
      tone={done ? undefined : 'critical'}
      title={t('warehousePickupsCourierParcels.rebookTitle', {
        order: parcel?.orderNumber ?? '',
      })}
      description={t('warehousePickupsCourierParcels.rebookWhat', { awb: parcel?.awbNumber ?? '' })}
      footer={
        <DialogFooter>
          <Button variant="ghost" size="md" onClick={close}>
            {done
              ? t('warehousePickupsCourierParcels.close')
              : t('warehousePickupsCourierParcels.cancel')}
          </Button>
          {done ? (
            <AsyncButton
              variant="primary"
              size="md"
              state={mutationPhase(labels)}
              labels={{
                idle: t('warehousePickupsCourierParcels.printNewLabel'),
                busy: t('warehousePickupsCourierParcels.preparingLabel'),
              }}
              onClick={() => void printLabel(result.newShipmentId)}
            />
          ) : (
            <AsyncButton
              variant="destructive"
              size="md"
              state={mutationPhase(rebook)}
              labels={{
                idle:
                  result !== null
                    ? t('warehousePickupsCourierParcels.tryAgain')
                    : t('warehousePickupsCourierParcels.cancelAndRebook'),
                busy: t('warehousePickupsCourierParcels.rebooking'),
              }}
              disabled={preview.data?.canRebook !== true || rebook.isPending}
              onClick={() => void confirm()}
            />
          )}
        </DialogFooter>
      }
    >
      <div className="cpx-dialog" aria-live="polite">
        {preview.isLoading ? (
          <SkeletonRows rows={3} cols={2} />
        ) : preview.isError ? (
          <InlineError
            message={serverVerdict(preview.error)}
            retry={() => void preview.refetch()}
          />
        ) : preview.data !== undefined && !preview.data.canRebook ? (
          <p className="cpx-dialog__refusal">
            <AlertTriangle size={16} aria-hidden /> {preview.data.refusal}
          </p>
        ) : result !== null ? (
          <div className="cpx-dialog__result" data-ok={done ? '1' : undefined}>
            {done ? (
              <>
                <p>
                  <CheckCircle2 size={16} aria-hidden />{' '}
                  {t('warehousePickupsCourierParcels.newAwb', { awb: result.awbNumber ?? '' })}
                </p>
                <p>
                  {result.pickup === 'REQUESTED'
                    ? t('warehousePickupsCourierParcels.pickupBooked')
                    : t('warehousePickupsCourierParcels.pickupNotBooked', {
                        why: result.pickup ?? '—',
                      })}
                </p>
                <p className="cpx-dialog__hint">
                  {t('warehousePickupsCourierParcels.stickNewLabel')}
                </p>
                <p className="cpx-dialog__hint">
                  {t('warehousePickupsCourierParcels.sentBackToFloor')}
                </p>
              </>
            ) : (
              <p>
                <AlertTriangle size={16} aria-hidden />{' '}
                {t('warehousePickupsCourierParcels.bookingNotFinished', {
                  why: result.bookingMessage ?? result.booking,
                })}
              </p>
            )}
          </div>
        ) : preview.data !== undefined ? (
          <>
            <dl className="cpx-card__facts">
              <div>
                <dt>{t('warehousePickupsCourierParcels.shiprocketNow')}</dt>
                <dd>{preview.data.courierStatus ?? '—'}</dd>
              </div>
              <div>
                <dt>{t('warehousePickupsCourierParcels.codToCollect')}</dt>
                <dd className="sk-figure">
                  {preview.data.codAmountInr === null
                    ? t('warehousePickupsCourierParcels.prepaid')
                    : inr(preview.data.codAmountInr)}
                </dd>
              </div>
            </dl>
            {options.length > 0 ? (
              <fieldset className="cpx-carriers">
                <legend>{t('warehousePickupsCourierParcels.pickCarrier')}</legend>
                {options.map((o) => (
                  <label
                    key={o.courierCompanyId}
                    className="cpx-carrier"
                    data-on={chosen === o.courierCompanyId ? '1' : undefined}
                  >
                    <input
                      type="radio"
                      name="cpx-carrier"
                      checked={chosen === o.courierCompanyId}
                      onChange={() => setPicked(o.courierCompanyId)}
                    />
                    <span className="cpx-carrier__name">{o.courierName}</span>
                    <span className="cpx-carrier__meta sk-figure">
                      ₹{o.rateInr.toLocaleString('en-IN')}
                      {o.estimatedDays !== null
                        ? ` · ${t('warehousePickupsCourierParcels.days', { days: String(o.estimatedDays) })}`
                        : ''}
                    </span>
                  </label>
                ))}
              </fieldset>
            ) : (
              <p className="cpx-dialog__hint">{t('warehousePickupsCourierParcels.noQuote')}</p>
            )}
          </>
        ) : null}
        {error !== null && <InlineError message={error} />}
      </div>
    </Dialog>
  );
}

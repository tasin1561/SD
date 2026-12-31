'use client';

import { useState, type ReactElement } from 'react';
import { PenLine, Phone, RotateCcw, Undo2 } from 'lucide-react';
import { Button } from '@skydrop/ui/app/button';
import { ConfirmDialog } from '@skydrop/ui/app/dialog';
import { TextArea } from '@skydrop/ui/app/text-field';
import { useToast } from '@skydrop/ui/app/toast';
import { useCancelWithCourier, useNdrAction, type NdrWatchView } from '@/lib/ops-hooks';
import { usePermission } from '@/lib/use-permission';
import { serverVerdict } from '@/lib/server-verdict';
import { When } from '@/components/easy/when';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/catalog';
import { EditRecipientModal, ReasonConfirm } from '../../orders/_components/courier-ops-panel';
import './ndr-row-actions.css';

const MIN_REASON = 5;

/** The next step, from what the courier wrote and how many tries are left. */
export function ndrAdvice(row: NdrWatchView): MessageKey {
  if (/refus|cancel/i.test(row.reasonText ?? '')) return 'ndrAct.adviceRefused';
  if (/address|incomplete|not found|entry/i.test(row.reasonText ?? ''))
    return 'ndrAct.adviceAddress';
  if (
    row.attemptsFailed !== null &&
    row.attemptsMax !== null &&
    row.attemptsFailed >= row.attemptsMax
  )
    return 'ndrAct.adviceNoTries';
  return 'ndrAct.adviceUnavailable';
}

/**
 * What an admin does about a failed delivery, on the row itself: ring the
 * customer, ask the courier to go again, correct what it was sent, or bring
 * the parcel back. All four existed, but only inside each order's courier
 * panel. The courier's own rules still decide: a refusal is shown in its
 * words and nothing here moves the order (CUR-11).
 */
export function NdrRowActions({ row }: { readonly row: NdrWatchView }): ReactElement {
  const t = useT();
  const toast = useToast();
  const mayAct = usePermission('courier.ops.write');
  const retry = useNdrAction();
  const cancel = useCancelWithCourier();
  const [open, setOpen] = useState<'retry' | 'edit' | 'back' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const awb = row.awbNumber ?? row.shipmentNumber;

  async function askAgain(): Promise<void> {
    setError(null);
    try {
      const r = await retry.mutateAsync({ shipmentId: row.shipmentId, action: 'RE-ATTEMPT' });
      // A refusal is a normal answer with `success: false`, not an error.
      if (!r.success) throw new Error(r.message ?? t('ndrAct.notAccepted'));
      toast.success(t('ndrAct.retrySent'));
    } catch (e) {
      setError(serverVerdict(e));
      throw e;
    }
  }

  async function sendBack(): Promise<void> {
    try {
      const r = await cancel.mutateAsync({ shipmentId: row.shipmentId, reason: reason.trim() });
      if (!r.success) throw new Error(r.message ?? t('ndrAct.notAccepted'));
      toast.success(t('ndrAct.backSent'));
      setReason('');
    } catch (e) {
      toast.error(serverVerdict(e));
    }
    setOpen(null);
  }

  return (
    <div className="ndr-act">
      <p className="ndr-act__advice">{t(ndrAdvice(row))}</p>
      {row.retryAskedAt !== null && (
        <p className="ndr-act__asked">
          {row.retryStatus === 'FAILED' ? t('ndrAct.retryFailed') : t('ndrAct.retryAsked')}{' '}
          <When iso={row.retryAskedAt} time />
        </p>
      )}
      <div className="ndr-act__buttons">
        {row.recipientPhone !== null && (
          <a
            className="ndr-act__call"
            href={`tel:${row.recipientPhone}`}
            aria-label={t('ndrAct.callAria', { name: row.recipientName ?? row.recipientPhone })}
          >
            <Phone size={14} aria-hidden /> <span className="sk-figure">{row.recipientPhone}</span>
          </a>
        )}
        {mayAct && (
          <>
            <Button
              variant="primary"
              size="sm"
              icon={<RotateCcw size={14} />}
              onClick={() => {
                setError(null);
                setOpen('retry');
              }}
            >
              {t('ndrAct.tryAgain')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<PenLine size={14} />}
              onClick={() => setOpen('edit')}
            >
              {t('ndrAct.fix')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon={<Undo2 size={14} />}
              onClick={() => setOpen('back')}
            >
              {t('ndrAct.sendBack')}
            </Button>
          </>
        )}
      </div>

      {open === 'edit' && (
        <EditRecipientModal
          shipmentId={row.shipmentId}
          open
          onOpenChange={(o) => setOpen(o ? 'edit' : null)}
        />
      )}
      {open === 'retry' && (
        <ConfirmDialog
          open
          onOpenChange={(o) => setOpen(o ? 'retry' : null)}
          title={t('ndrAct.tryAgainTitle')}
          entity={awb}
          entityIsIdentifier
          consequence={t('ndrAct.tryAgainText')}
          confirmLabel={t('ndrAct.tryAgain')}
          onConfirm={askAgain}
          error={error ?? undefined}
        />
      )}
      {open === 'back' && (
        <ReasonConfirm
          open
          onOpenChange={(o) => setOpen(o ? 'back' : null)}
          title={t('ndrAct.sendBackTitle')}
          entity={awb}
          consequence={t('ndrAct.sendBackText')}
          destructive
          confirmLabel={t('ndrAct.sendBack')}
          busyLabel={t('ordersCourierOpsPanel.cancelling')}
          busy={cancel.isPending}
          disabled={cancel.isPending || reason.trim().length < MIN_REASON}
          onConfirm={() => void sendBack()}
        >
          <TextArea
            label={t('ordersCourierOpsPanel.reason')}
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </ReasonConfirm>
      )}
    </div>
  );
}

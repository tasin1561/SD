'use client';

import { useState, type ReactElement } from 'react';
import Link from 'next/link';
import { MessageCircleQuestion, Radar, Ticket, UserCheck } from 'lucide-react';
import { Button } from '@skydrop/ui/app/button';
import { AsyncButton } from '@skydrop/ui/app/async-button';
import { Dialog, DialogFooter } from '@skydrop/ui/app/dialog';
import { ErrorState } from '@skydrop/ui/app/empty-state';
import { SkeletonRows } from '@skydrop/ui/app/skeleton';
import { TextArea } from '@skydrop/ui/app/text-field';
import { useToast } from '@skydrop/ui/app/toast';
import { useAskCourierNsa, useTrackingLookup, type NsaOrderView } from '@/lib/ops-hooks';
import { usePermission } from '@/lib/use-permission';
import { serverVerdict } from '@/lib/server-verdict';
import { When } from '@/components/easy/when';
import { useT } from '@/i18n/client';

/** The courier's own ticket box takes 300 characters. */
const MESSAGE_MAX = 300;
const MESSAGE_MIN = 10;
const SCANS_SHOWN = 5;

/** English on purpose: the courier's desk reads it, whatever language staff use. */
export function askMessage(row: Pick<NsaOrderView, 'awbNumber' | 'outForDeliveryAt'>): string {
  const since =
    row.outForDeliveryAt === null
      ? ''
      : ` since ${new Intl.DateTimeFormat('en-IN', {
          day: 'numeric',
          month: 'short',
          timeZone: 'Asia/Kolkata',
        }).format(new Date(row.outForDeliveryAt))}`;
  return `AWB ${row.awbNumber ?? ''} has been out for delivery${since} and is still not delivered. Please tell us where the parcel is, why it was not delivered, and when it will be.`;
}

/**
 * What staff do about one stuck parcel: read the courier's newest scans,
 * ask the courier in a ticket, and say who is on it. "Try again", "fix
 * address" and "send back" are not here because the courier refuses all
 * three while a parcel is out for delivery; they are on Failed deliveries,
 * where the parcel goes once a failed try is reported.
 */
export function NsaRowActions({
  row,
  onTake,
}: {
  readonly row: NsaOrderView;
  readonly onTake: () => void;
}): ReactElement {
  const t = useT();
  const toast = useToast();
  const mayAsk = usePermission('courier.ops.write');
  const mayLook = usePermission('orders.tracking.run_poll');
  const mayTake = usePermission('orders.tracking.manual_scan');
  const ask = useAskCourierNsa();
  const look = useTrackingLookup();
  const [open, setOpen] = useState<'ask' | 'look' | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const awb = row.awbNumber;

  async function send(): Promise<void> {
    setError(null);
    try {
      const r = await ask.mutateAsync({ orderId: row.orderId, message: message.trim() });
      setOpen(null);
      toast.success(
        t(
          !r.created
            ? 'ezNsa.askExisting'
            : r.handling === 'AUTO'
              ? 'ezNsa.askedAuto'
              : 'ezNsa.askedManual',
          { number: r.ticket.number },
        ),
      );
    } catch (e) {
      setError(serverVerdict(e));
      throw e;
    }
  }

  const found = look.data?.results[0];
  const scans = [...(found?.scans ?? [])]
    .sort((a, b) => b.eventAtIso.localeCompare(a.eventAtIso))
    .slice(0, SCANS_SHOWN);

  return (
    <div className="nsa-act">
      {row.courierTicket !== null ? (
        <Link href={`/tickets?ticketId=${row.courierTicket.id}`} className="nsa-act__ticket">
          <Ticket size={14} aria-hidden />
          {t('ezNsa.openTicket', { number: row.courierTicket.number })}
        </Link>
      ) : (
        mayAsk &&
        awb !== null && (
          <Button
            variant="primary"
            size="sm"
            icon={<MessageCircleQuestion size={14} />}
            onClick={() => {
              setMessage(askMessage(row));
              setError(null);
              setOpen('ask');
            }}
          >
            {t('ezNsa.ask')}
          </Button>
        )
      )}
      {mayLook && awb !== null && (
        <Button
          variant="secondary"
          size="sm"
          icon={<Radar size={14} />}
          onClick={() => {
            setOpen('look');
            look.mutate([awb]);
          }}
        >
          {t('ezNsa.latest')}
        </Button>
      )}
      {mayTake && (
        <Button variant="ghost" size="sm" icon={<UserCheck size={14} />} onClick={onTake}>
          {row.acknowledgedAt === null ? t('nsaNsaIndex.iMOnIt') : t('ezNsa.writeResult')}
        </Button>
      )}

      <Dialog
        open={open === 'ask'}
        onOpenChange={(o) => {
          if (!o) setOpen(null);
        }}
        size="md"
        title={t('ezNsa.ask')}
        description={t('ezNsa.askInfo')}
        footer={
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(null)}>
              {t('nsaNsaIndex.cancel')}
            </Button>
            <AsyncButton
              variant="primary"
              labels={{ idle: t('ezNsa.askSend'), busy: t('ezNsa.askSending') }}
              disabled={message.trim().length < MESSAGE_MIN}
              onAction={send}
            />
          </DialogFooter>
        }
      >
        <div className="oo-stack">
          <TextArea
            label={t('ezNsa.askMessage')}
            hint={t('ezNsa.askHint')}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={5}
            maxLength={MESSAGE_MAX}
            showCount
          />
          {error !== null && (
            <p className="oo-error" role="alert">
              {error}
            </p>
          )}
        </div>
      </Dialog>

      <Dialog
        open={open === 'look'}
        onOpenChange={(o) => {
          if (!o) setOpen(null);
        }}
        size="md"
        title={t('ezNsa.latestTitle', { awb: awb ?? '' })}
        description={t('ezNsa.latestInfo')}
        footer={
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(null)}>
              {t('ezNsa.close')}
            </Button>
          </DialogFooter>
        }
      >
        {look.isPending ? (
          <SkeletonRows rows={3} cols={2} label={t('ezNsa.latest')} />
        ) : look.isError ? (
          <ErrorState
            message={serverVerdict(look.error)}
            retry={() => {
              if (awb !== null) look.mutate([awb]);
            }}
          />
        ) : scans.length === 0 ? (
          <p className="oo-muted">
            {look.data?.unaskedCouriers?.includes(row.courierCode ?? '') === true
              ? t('ezNsa.latestUnasked')
              : t('ezNsa.latestNone')}
          </p>
        ) : (
          <ol className="nsa-scans">
            {scans.map((s, i) => (
              <li key={`${s.eventAtIso}-${i}`} data-newest={i === 0 ? '1' : undefined}>
                <span className="oo-strong">{s.rawStatus}</span>
                {s.description !== null && s.description !== s.rawStatus && (
                  <span className="oo-sub">{s.description}</span>
                )}
                <span className="oo-sub">
                  <When iso={s.eventAtIso} time />
                  {s.location !== null && ` · ${s.location}`}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Dialog>
    </div>
  );
}

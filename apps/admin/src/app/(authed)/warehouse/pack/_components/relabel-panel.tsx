'use client';

import { useRef, useState, type FormEvent, type ReactElement } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '@skydrop/ui/app/button';
import { useRelabelQueue, useRelabelScan } from '@/lib/ops-hooks';
import { serverVerdict } from '@/lib/server-verdict';
import { useT } from '@/i18n/client';

/**
 * RE-LABEL rebooked boxes (owner, 2026-12-06).
 *
 * The box is already packed — its goods left stock at the first pack —
 * but it has a NEW waybill. Cover the old label with the new one, scan
 * the new one: the box goes to Handover. Nothing is re-packed and no
 * stock moves. Shown only when there is something to re-label.
 */
export function RelabelPanel(): ReactElement | null {
  const t = useT();
  const queue = useRelabelQueue();
  const scan = useRelabelScan();
  const [awb, setAwb] = useState('');
  // Inline, not a toast: the bench may run without a toast host, and the
  // packer is looking at this card, not the corner of the screen.
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const rows = queue.data ?? [];
  if (rows.length === 0 && awb === '' && said === null) return null;

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    const code = awb.trim();
    if (code === '') return;
    try {
      const r = await scan.mutateAsync(code);
      setSaid({
        ok: true,
        text: t('warehousePackRelabel.done', { order: r.orderNumber ?? r.shipmentNumber }),
      });
      setAwb('');
    } catch (err) {
      setSaid({ ok: false, text: serverVerdict(err) });
      setAwb('');
    }
    input.current?.focus();
  }

  return (
    <section className="wh-card wh-scan" aria-label={t('warehousePackRelabel.title')}>
      <h2 className="wh-card__title">
        <RotateCcw size={16} aria-hidden /> {t('warehousePackRelabel.title')} ({rows.length})
      </h2>
      <p className="wh-faint">{t('warehousePackRelabel.how')}</p>
      <form className="wh-scan__row" onSubmit={(e) => void onSubmit(e)}>
        <input
          ref={input}
          className="wh-scan__input"
          inputMode="text"
          autoComplete="off"
          aria-label={t('warehousePackRelabel.scanNew')}
          placeholder={t('warehousePackRelabel.scanNew')}
          value={awb}
          onChange={(e) => setAwb(e.target.value)}
        />
        <Button
          type="submit"
          variant="primary"
          size="md"
          disabled={scan.isPending || awb.trim() === ''}
        >
          {t('warehousePackRelabel.confirm')}
        </Button>
      </form>
      {said !== null && (
        <p className={said.ok ? 'wh-good' : 'wh-alert'} role={said.ok ? 'status' : 'alert'}>
          {said.text}
        </p>
      )}
      <ul className="wh-lines">
        {rows.map((r) => (
          <li key={r.shipmentId}>
            <strong>{r.orderNumber}</strong> · {r.recipientName} ·{' '}
            {t('warehousePackRelabel.newOld', { next: r.awbNumber, old: r.oldAwbNumber ?? '—' })}
          </li>
        ))}
      </ul>
    </section>
  );
}

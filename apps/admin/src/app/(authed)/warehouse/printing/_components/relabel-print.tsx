'use client';

import { useState, type ReactElement } from 'react';
import { RotateCcw } from 'lucide-react';
import { AsyncButton } from '@skydrop/ui/app/async-button';
import { Button } from '@skydrop/ui/app/button';
import { useToast } from '@skydrop/ui/components';
import { useBuildLabels, useConfirmLabelsPrinted, useRebookedLabelQueue } from '@/lib/ops-hooks';
import { downloadPdf } from '@/lib/print-pdf';
import { serverVerdict } from '@/lib/server-verdict';
import { useT } from '@/i18n/client';
import { mutationPhase } from '../../../inventory/_components/stock-kit';

/**
 * REBOOKED boxes waiting for their NEW label (owner, 2026-12-06).
 *
 * The courier cancelled or never came, so the box got a fresh waybill.
 * It goes round the floor again: print here, confirm, re-label at the
 * Pack station, hand over. Shown only when there is something to print,
 * and above the ordinary groups because these boxes are already late.
 */
export function RebookedLabels(): ReactElement | null {
  const t = useT();
  const toast = useToast();
  const queue = useRebookedLabelQueue();
  const build = useBuildLabels();
  const confirm = useConfirmLabelsPrinted();
  const [printedIds, setPrintedIds] = useState<string[] | null>(null);

  const rows = queue.data ?? [];
  if (rows.length === 0) return null;
  const ids = rows.map((r) => r.shipmentId);

  async function print(): Promise<void> {
    try {
      const sheet = await build.mutateAsync(ids);
      if (sheet.pdfBase64 !== '') downloadPdf(sheet.pdfBase64, sheet.fileName);
      const ok = ids.filter((id) => !sheet.failed.some((f) => f.shipmentId === id));
      setPrintedIds(ok);
      if (sheet.failed.length > 0)
        toast.error(sheet.failed[0]?.reason ?? t('warehousePrintingRebooked.someFailed'));
    } catch (err) {
      toast.error(serverVerdict(err));
    }
  }

  async function confirmPrinted(): Promise<void> {
    if (printedIds === null || printedIds.length === 0) return;
    try {
      await confirm.mutateAsync(printedIds);
      setPrintedIds(null);
      toast.success(t('warehousePrintingRebooked.nowRelabel'));
    } catch (err) {
      toast.error(serverVerdict(err));
    }
  }

  return (
    <section className="wh-callout" aria-label={t('warehousePrintingRebooked.title')}>
      <h2 className="wh-callout__title">
        <RotateCcw size={16} aria-hidden /> {t('warehousePrintingRebooked.title')} ({rows.length})
      </h2>
      <p className="wh-faint">{t('warehousePrintingRebooked.why')}</p>
      <ul className="wh-lines">
        {rows.map((r) => (
          <li key={r.shipmentId}>
            <strong>{r.orderNumber}</strong> · {r.courierName} ·{' '}
            <span className="sk-figure">{r.awbNumber ?? '—'}</span>
          </li>
        ))}
      </ul>
      <div className="wh-row">
        <AsyncButton
          variant="primary"
          size="md"
          state={mutationPhase(build)}
          labels={{
            idle: t('warehousePrintingRebooked.printNew'),
            busy: t('warehousePrintingRebooked.preparing'),
          }}
          onClick={() => void print()}
        />
        <Button
          variant="secondary"
          size="md"
          disabled={printedIds === null || confirm.isPending}
          onClick={() => void confirmPrinted()}
        >
          {t('warehousePrintingRebooked.confirmPrinted')}
        </Button>
      </div>
    </section>
  );
}

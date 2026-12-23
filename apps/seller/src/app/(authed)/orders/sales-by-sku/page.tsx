'use client';

import Link from 'next/link';
import { useMemo, useState, type ReactElement } from 'react';
import { Download } from 'lucide-react';
import { Money, Num } from '@skydrop/ui/components';
import { PageHeader } from '@skydrop/ui/app/page-header';
import { KpiCard } from '@skydrop/ui/app/kpi-card';
import { Table, TBody, THead, Td, Th, Tr } from '@skydrop/ui/app/data-table';
import { Button } from '@skydrop/ui/app/button';
import { Select } from '@skydrop/ui/app/select';
import { DateRangeField } from '@skydrop/ui/app/date-range';
import { EmptyState, ErrorState } from '@skydrop/ui/app/empty-state';
import { SkeletonRows } from '@skydrop/ui/app/skeleton';
import { istDayRange, lastDays } from '@/lib/ist-day';
import { useSalesBySku } from '@/lib/api-hooks';
import { useT } from '@/i18n/client';
import { verdict } from '@/i18n/verdict';
import { richMessage } from '@/i18n/rich';
import { AboutThis } from '@/components/easy/about';
import { istDdMmYyyy, salesCsv, statusBucket } from './csv';
import './sales-by-sku.css';

/** Rows drawn on screen; the CSV always carries every filtered row. */
const SHOWN = 200;

const BUCKET_KEY = {
  booked: 'salesBySku.statusBooked',
  onTheWay: 'salesBySku.statusOnTheWay',
  delivered: 'salesBySku.statusDelivered',
  returned: 'salesBySku.statusReturned',
  lost: 'salesBySku.statusLost',
} as const;

/**
 * SALES BY SKU (owner, 2026-12-23). Every parcel booked with a courier,
 * one row per product, with the client's own SKU — the list the GST team
 * used to piece together from each courier's export, where Delhivery
 * carries no SKU and one product appears under many spellings.
 *
 * Filters: booking dates (Indian days) and courier. Download CSV gives
 * exactly the filtered rows.
 */
export default function SalesBySkuPage(): ReactElement {
  const t = useT();
  const initial = lastDays(30);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [courier, setCourier] = useState('');
  const window = useMemo(() => istDayRange(from, to), [from, to]);
  const q = useSalesBySku(window);

  const rows = useMemo(
    () => (q.data?.rows ?? []).filter((r) => courier === '' || r.courier === courier),
    [q.data, courier],
  );
  const units = rows.reduce((n, r) => n + r.quantity, 0);
  const amount = rows.reduce((n, r) => n + Number(r.lineAmountInr ?? 0), 0);
  const parcels = new Set(rows.map((r) => r.awbNumber)).size;

  function download(): void {
    const blob = new Blob([salesCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sales-by-sku_${from}_to_${to}${courier === '' ? '' : `_${courier}`}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="sbs-page">
      <PageHeader
        breadcrumbs={[
          { label: t('salesBySku.orders'), href: '/orders' },
          { label: t('salesBySku.title') },
        ]}
        Link={Link}
        title={t('salesBySku.title')}
        subtitle={<AboutThis text={t('salesBySku.about')} />}
        action={
          <Button
            variant="primary"
            size="md"
            icon={<Download size={16} />}
            disabled={rows.length === 0}
            onClick={download}
          >
            {t('salesBySku.downloadCsv')}
          </Button>
        }
      />

      <div className="sbs-filters">
        <DateRangeField
          label={t('salesBySku.dates')}
          fromLabel={t('salesBySku.from')}
          toLabel={t('salesBySku.to')}
          from={from}
          to={to}
          onChange={(r) => {
            setFrom(r.from);
            setTo(r.to);
          }}
        />
        <Select
          id="sbs-courier"
          label={t('salesBySku.courier')}
          value={courier}
          onChange={(e) => setCourier(e.target.value)}
        >
          <option value="">{t('salesBySku.allCouriers')}</option>
          {(q.data?.couriers ?? []).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </div>

      <div className="sbs-kpis">
        <KpiCard label={t('salesBySku.parcels')} figure={<Num value={parcels} />} tone="neutral" />
        <KpiCard
          label={t('salesBySku.lines')}
          figure={<Num value={rows.length} />}
          tone="neutral"
        />
        <KpiCard label={t('salesBySku.units')} figure={<Num value={units} />} tone="neutral" />
        <KpiCard
          label={t('salesBySku.amount')}
          figure={<Money amount={amount.toFixed(2)} />}
          tone="neutral"
        />
      </div>

      {q.data?.truncated === true && <p className="sbs-note">{t('salesBySku.truncated')}</p>}

      {q.isPending ? (
        <SkeletonRows rows={6} />
      ) : q.isError ? (
        <ErrorState message={verdict(q.error, t)} retry={() => void q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title={t('salesBySku.none')} />
      ) : (
        <>
          <div className="sbs-table">
            <Table>
              <THead>
                <Tr>
                  <Th>{t('salesBySku.colDate')}</Th>
                  <Th>{t('salesBySku.colOrder')}</Th>
                  <Th>{t('salesBySku.colAwb')}</Th>
                  <Th>{t('salesBySku.courier')}</Th>
                  <Th>{t('salesBySku.colSku')}</Th>
                  <Th>{t('salesBySku.colProduct')}</Th>
                  <Th align="right">{t('salesBySku.colQty')}</Th>
                  <Th align="right">{t('salesBySku.colAmount')}</Th>
                  <Th>{t('salesBySku.colStatus')}</Th>
                </Tr>
              </THead>
              <TBody>
                {rows.slice(0, SHOWN).map((r, i) => (
                  <Tr key={`${r.awbNumber}-${r.skuCode}-${i}`}>
                    <Td>{istDdMmYyyy(r.bookedAt)}</Td>
                    <Td>
                      <span className="sbs-mono">{r.orderNumber}</span>
                      {r.sellerOrderRef !== null && (
                        <span className="sbs-sub">{r.sellerOrderRef}</span>
                      )}
                    </Td>
                    <Td>
                      <span className="sbs-mono">{r.awbNumber}</span>
                    </Td>
                    <Td>{r.courier}</Td>
                    <Td>
                      <span className="sbs-sku">{r.skuCode}</span>
                    </Td>
                    <Td>
                      {r.productName}
                      {r.variantLabel !== null && <span className="sbs-sub">{r.variantLabel}</span>}
                    </Td>
                    <Td align="right">{r.quantity}</Td>
                    <Td align="right">
                      {r.lineAmountInr === null ? '—' : <Money amount={r.lineAmountInr} />}
                    </Td>
                    <Td>{t(BUCKET_KEY[statusBucket(r.shipmentStatus)])}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </div>
          {rows.length > SHOWN && (
            <p className="sbs-note">
              {richMessage(t('salesBySku.showingFirst'), { shown: SHOWN, total: rows.length })}
            </p>
          )}
        </>
      )}
    </div>
  );
}

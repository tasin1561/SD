'use client';

import { useState, type ReactElement } from 'react';
import { Download, FileWarning } from 'lucide-react';
import { PageHeader } from '@skydrop/ui/app/page-header';
import { EmptyState, ErrorState } from '@skydrop/ui/app/empty-state';
import { SkeletonRows } from '@skydrop/ui/app/skeleton';
import { Table, TBody, THead, Td, Th, Tr } from '@skydrop/ui/app/data-table';
import { Button } from '@skydrop/ui/app/button';
import { Select } from '@skydrop/ui/app/select';
import { useToast } from '@skydrop/ui/app/toast';
import { InfoButton } from '@/components/easy/info-button';
import '@/components/easy/easy.css';
import './order-uploads.css';
import { richMessage, useT } from '@/i18n/client';
import {
  useAdminOrderUploads,
  useDownloadUploadFile,
  type AdminOrderUploadRow,
} from '@/lib/order-upload-hooks';

function when(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * ORDER UPLOADS (owner, 2026-12-23: "see all the bulk csv uploads").
 * Every client's order CSV, newest first, with the original file to
 * download exactly as uploaded. Read-only.
 */
export function OrderUploadsIndex(): ReactElement {
  const t = useT();
  const toast = useToast();
  const [sellerId, setSellerId] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const q = useAdminOrderUploads({ sellerId, page });
  const download = useDownloadUploadFile();
  const pages = q.data === undefined ? 1 : Math.max(1, Math.ceil(q.data.total / q.data.pageSize));

  async function save(row: AdminOrderUploadRow, which: 'file' | 'error-report'): Promise<void> {
    setBusy(`${row.id}:${which}`);
    try {
      await download(row.id, which);
    } catch {
      toast.error(t('orderUploads.couldNotDownload'));
    } finally {
      setBusy(null);
    }
  }

  const byLabel = (r: AdminOrderUploadRow): string =>
    r.uploadedBy === 'STAFF'
      ? t('orderUploads.byStaff')
      : r.uploadedBy === 'STORE'
        ? t('orderUploads.byStore')
        : t('orderUploads.byClient');

  return (
    <div className="ou-page">
      <PageHeader
        title={
          <span className="ez-titled">
            {t('orderUploads.title')}
            <InfoButton title={t('orderUploads.title')} text={t('orderUploads.about')} />
          </span>
        }
      />

      <div className="ou-filters">
        <Select
          id="ou-client"
          label={t('orderUploads.client')}
          value={sellerId}
          onChange={(e) => {
            setSellerId(e.target.value);
            setPage(1);
          }}
        >
          <option value="">{t('orderUploads.allClients')}</option>
          {(q.data?.sellers ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </div>

      {q.isPending ? (
        <SkeletonRows rows={6} />
      ) : q.isError ? (
        <ErrorState message={String(q.error)} retry={() => void q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <EmptyState title={t('orderUploads.none')} />
      ) : (
        <>
          <div className="ou-table">
            <Table>
              <THead>
                <Tr>
                  <Th>{t('orderUploads.uploaded')}</Th>
                  <Th>{t('orderUploads.client')}</Th>
                  <Th>{t('orderUploads.file')}</Th>
                  <Th>{t('orderUploads.by')}</Th>
                  <Th align="right">{t('orderUploads.rows')}</Th>
                  <Th align="right">{t('orderUploads.orders')}</Th>
                  <Th align="right">{t('orderUploads.failed')}</Th>
                  <Th align="right">{t('orderUploads.waiting')}</Th>
                  <Th>{t('orderUploads.status')}</Th>
                  <Th align="right">{t('orderUploads.download')}</Th>
                </Tr>
              </THead>
              <TBody>
                {q.data.items.map((r) => (
                  <Tr key={r.id}>
                    <Td>{when(r.createdAt)}</Td>
                    <Td>
                      {r.sellerName}
                      {r.storeName !== null && <span className="ou-sub">{r.storeName}</span>}
                    </Td>
                    <Td>
                      <span className="ou-file">{r.fileName}</span>
                    </Td>
                    <Td>
                      {byLabel(r)}
                      {r.uploadedByName !== null && (
                        <span className="ou-sub">{r.uploadedByName}</span>
                      )}
                    </Td>
                    <Td align="right">{r.rowCount}</Td>
                    <Td align="right">{r.ordersCreated}</Td>
                    <Td align="right">{r.rowsFailed}</Td>
                    <Td align="right">{r.rowsWaiting}</Td>
                    <Td>{r.status.toLowerCase().replace(/_/g, ' ')}</Td>
                    <Td align="right">
                      <span className="ou-actions">
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<Download size={14} />}
                          disabled={busy !== null}
                          onClick={() => void save(r, 'file')}
                        >
                          {t('orderUploads.downloadFile')}
                        </Button>
                        {r.hasErrorReport && (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<FileWarning size={14} />}
                            disabled={busy !== null}
                            onClick={() => void save(r, 'error-report')}
                          >
                            {t('orderUploads.downloadErrors')}
                          </Button>
                        )}
                      </span>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </div>
          {pages > 1 && (
            <div className="ou-pager">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                {t('orderUploads.previous')}
              </Button>
              <span>{richMessage(t('orderUploads.pageOf'), { page, pages })}</span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= pages}
                onClick={() => setPage((p) => p + 1)}
              >
                {t('orderUploads.next')}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

'use client';

import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useApiClient } from '@skydrop/auth/client';

/* Every client's order CSV uploads, for staff (2026-12-23). */

export interface AdminOrderUploadRow {
  readonly id: string;
  readonly createdAt: string;
  readonly fileName: string;
  readonly fileSizeBytes: number;
  readonly status: string;
  readonly sellerId: string;
  readonly sellerName: string;
  readonly storeName: string | null;
  readonly uploadedBy: 'CLIENT' | 'STAFF' | 'STORE';
  readonly uploadedByName: string | null;
  readonly rowCount: number;
  readonly ordersCreated: number;
  readonly rowsFailed: number;
  readonly rowsSkipped: number;
  readonly rowsWaiting: number;
  readonly hasErrorReport: boolean;
}

export interface AdminOrderUploadPage {
  readonly items: readonly AdminOrderUploadRow[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly sellers: ReadonlyArray<{ readonly id: string; readonly name: string }>;
}

export interface AdminUploadFile {
  readonly fileName: string;
  readonly contentType: string;
  readonly base64: string;
}

export function useAdminOrderUploads(q: {
  readonly sellerId: string;
  readonly page: number;
}): UseQueryResult<AdminOrderUploadPage> {
  const client = useApiClient();
  const params = new URLSearchParams({ page: String(q.page), pageSize: '25' });
  if (q.sellerId !== '') params.set('sellerId', q.sellerId);
  return useQuery({
    queryKey: ['admin-order-uploads', q.sellerId, q.page],
    queryFn: () =>
      client.request<AdminOrderUploadPage>(`/api/admin/order-uploads?${params.toString()}`),
    placeholderData: keepPreviousData,
  });
}

/** Fetch one stored file and save it on this device. */
export function useDownloadUploadFile(): (
  id: string,
  which: 'file' | 'error-report',
) => Promise<void> {
  const client = useApiClient();
  return async (id, which) => {
    // Two literal paths, so the route checker can see both exist.
    const f =
      which === 'file'
        ? await client.request<AdminUploadFile>(`/api/admin/order-uploads/${id}/file`)
        : await client.request<AdminUploadFile>(`/api/admin/order-uploads/${id}/error-report`);
    const binary = atob(f.base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: f.contentType }));
    const a = document.createElement('a');
    a.href = url;
    a.download = f.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // On a timer: Safari has not finished reading the blob when click() returns.
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };
}

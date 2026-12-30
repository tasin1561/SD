'use client';

import { useState, type ReactElement } from 'react';
import { FlaskConical } from 'lucide-react';
import { Button } from '@skydrop/ui/app/button';
import { ConfirmDialog } from '@skydrop/ui/app/dialog';
import { useT } from '@/i18n/client';
import { useUpdateSellerTestFlag } from '@/lib/api-hooks';
import { serverVerdict } from '@/lib/server-verdict';
import { usePermission } from '@/lib/use-permission';

/**
 * The test-client switch (owner, 2026-12-30). A test client is hidden from
 * every client list and picker on the admin side; nothing is deleted and
 * it can still sign in. Super admin only.
 */
export function TestClientPanel({
  sellerId,
  sellerName,
  isTest,
}: {
  readonly sellerId: string;
  readonly sellerName: string;
  readonly isTest: boolean;
}): ReactElement | null {
  const t = useT();
  const allowed = usePermission('sellers.mark_test');
  const update = useUpdateSellerTestFlag(sellerId);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!allowed) return null;

  const next = !isTest;
  return (
    <div className="cd-test-client">
      <p className="cd-test-client__state">
        <FlaskConical size={16} aria-hidden />{' '}
        {isTest ? t('testClient.isTest') : t('testClient.isReal')}
      </p>
      <Button variant={isTest ? 'secondary' : 'destructive'} onClick={() => setOpen(true)}>
        {isTest ? t('testClient.unmark') : t('testClient.mark')}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        entity={sellerName}
        title={next ? t('testClient.confirmMarkTitle') : t('testClient.confirmUnmarkTitle')}
        consequence={next ? t('testClient.confirmMarkBody') : t('testClient.confirmUnmarkBody')}
        confirmLabel={next ? t('testClient.mark') : t('testClient.unmark')}
        destructive={next}
        error={error}
        onConfirm={async () => {
          setError(null);
          try {
            await update.mutateAsync({ isTest: next });
          } catch (e) {
            setError(serverVerdict(e));
            throw e;
          }
        }}
      />
    </div>
  );
}

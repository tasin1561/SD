'use client';

import type { ReactElement } from 'react';
import Link from 'next/link';
import { ChevronRight, RefreshCcwDot } from 'lucide-react';
import { useT } from '@/i18n/client';
import { CATCH_UP_PERMISSION } from '@/lib/catch-up-hooks';
import { usePermission } from '@/lib/use-permission';

/** The hub tile, shown only to whoever can run the catch-up. */
export function CatchUpTile(): ReactElement | null {
  const t = useT();
  if (!usePermission(CATCH_UP_PERMISSION)) return null;
  return (
    <Link href="/warehouse/catch-up" className="wh-tile">
      <span className="wh-tile__chip" aria-hidden>
        <RefreshCcwDot size={20} />
      </span>
      <span className="wh-tile__text">
        <span className="wh-tile__title">{t('catchUp.title')}</span>
        <span className="wh-tile__sub">{t('catchUp.tileSub')}</span>
      </span>
      <ChevronRight size={16} className="wh-tile__arrow" aria-hidden />
    </Link>
  );
}

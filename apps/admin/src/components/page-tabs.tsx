'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, type ReactElement } from 'react';
import './page-tabs.css';

export interface PageTab<T extends string> {
  readonly id: T;
  readonly label: string;
  /** A small count shown beside the label, when there is one. */
  readonly count?: number | undefined;
}

/**
 * Tabs INSIDE one page (owner, 2026-12-30: "sort them into sub-tabs"): a
 * busy page shows one job at a time instead of every panel stacked.
 * Scrolls sideways on a phone. Keyboard: arrows move between tabs.
 */
export function PageTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  readonly tabs: ReadonlyArray<PageTab<T>>;
  readonly value: T;
  readonly onChange: (id: T) => void;
  readonly label: string;
}): ReactElement {
  return (
    <div className="pg-tabs" role="tablist" aria-label={label}>
      {tabs.map((tab, i) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`pg-tab-${tab.id}`}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            className="pg-tabs__tab"
            data-active={active ? '1' : undefined}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
              e.preventDefault();
              const step = e.key === 'ArrowRight' ? 1 : -1;
              const next = tabs[(i + step + tabs.length) % tabs.length];
              if (next !== undefined) {
                onChange(next.id);
                document.getElementById(`pg-tab-${next.id}`)?.focus();
              }
            }}
          >
            {tab.label}
            {tab.count !== undefined && <span className="pg-tabs__count">{tab.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/**
 * The open tab, kept in `?tab=` so a refresh or a shared link lands on the
 * same tab. Unknown values fall back to the first.
 */
export function useTabParam<T extends string>(ids: readonly T[]): [T, (id: T) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const raw = params.get('tab');
  const first = ids[0] as T;
  const value = raw !== null && (ids as readonly string[]).includes(raw) ? (raw as T) : first;
  const set = useCallback(
    (id: T) => {
      const sp = new URLSearchParams(params.toString());
      if (id === first) sp.delete('tab');
      else sp.set('tab', id);
      const qs = sp.toString();
      router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });
    },
    [params, router, pathname, first],
  );
  return [value, set];
}

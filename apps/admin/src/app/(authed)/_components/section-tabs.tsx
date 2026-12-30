'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, type ReactElement } from 'react';
import type { NavGroup } from '@skydrop/ui/app/shell';
import './section-tabs.css';

export interface SectionTab {
  readonly href: string;
  readonly label: string;
}

/**
 * The tab bar across the top of a page that has siblings (owner,
 * 2026-12-30: "too messy … sort them into sub-tabs").
 *
 * The tabs ARE the page's menu group: the order pages, the call-centre
 * pages, the stock pages, client money and so on, already filtered by
 * what this person may open. So a page and its neighbours are one tap
 * apart without reopening the menu, and nothing new has to be kept in
 * step with the menu by hand. Extra sections (the warehouse benches,
 * which sit behind one menu link) are passed in.
 *
 * Shown only on a tab's own page — an order's detail page does not grow
 * the orders tabs — and only when the section has two tabs or more.
 * Scrolls sideways on a phone, with the current tab kept in view.
 */
export function SectionTabs({
  groups,
  extra,
}: {
  readonly groups: readonly NavGroup[];
  readonly extra: ReadonlyArray<{ heading: string; tabs: readonly SectionTab[] }>;
}): ReactElement | null {
  const pathname = usePathname();
  const activeRef = useRef<HTMLAnchorElement | null>(null);

  const sections = [
    ...extra,
    ...groups.map((g) => ({
      heading: g.heading ?? '',
      tabs: g.items.map((i) => ({ href: i.href, label: i.label })),
    })),
  ];
  const section = sections.find((s) => s.tabs.some((tab) => tab.href === pathname));

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [pathname]);

  if (section === undefined || section.tabs.length < 2) return null;
  return (
    <nav className="sec-tabs" aria-label={section.heading}>
      <div className="sec-tabs__track">
        {section.tabs.map((tab) => {
          const active = tab.href === pathname;
          return (
            <Link
              key={tab.href}
              ref={active ? activeRef : undefined}
              href={tab.href}
              className="sec-tabs__tab"
              data-active={active ? '1' : undefined}
              aria-current={active ? 'page' : undefined}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

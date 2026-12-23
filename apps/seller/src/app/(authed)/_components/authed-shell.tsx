'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type ReactNode, type ReactElement } from 'react';
import { useApiClient } from '@skydrop/auth/client';
import type { SellerMe } from '@skydrop/api-client';
import { MenuButton, StripFact, Toaster } from '@skydrop/ui/components';
import { Shell, type NavGroup } from '@skydrop/ui/app/shell';
import { PrefsControl } from '@/components/prefs-control';
import { ToastProvider } from '@skydrop/ui/app/toast';
import { AssistantWidget } from '@skydrop/ui/app/assistant';
import { RestrictionBanner } from './restriction-banner';
import { TidyCards } from '@/components/easy/tidy-cards';
import '@/components/easy/easy.css';
import { ImpersonationBanner } from './impersonation-banner';
import { NotificationBellContainer } from '@/components/notification-bell-container';
import { canSeePath } from '@/lib/page-access';
import { useStoreRequestCount } from '@/lib/reseller-store-hooks';
import { quickActionsFor } from '@/lib/quick-actions';
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  FileSpreadsheet,
  Building2,
  LayoutDashboard,
  LifeBuoy,
  Inbox,
  KeyRound,
  Package,
  PackageOpen,
  PackageSearch,
  PhoneCall,
  PhoneOff,
  Settings,
  Store,
  Tags,
  Truck,
  Users,
  Wallet,
  Warehouse,
} from 'lucide-react';
import { OrderOmnisearch } from './order-omnisearch';
import { useT } from '@/i18n/client';
import { richMessage } from '@/i18n/rich';

/**
 * The seller shell.
 *
 * The brand `Shell` (apps restyle, Phase 3) with the same props the legacy
 * AppShell took — nav, identity, header slots, status strip — plus the
 * three-way theme switch (System / Light / Dark). Both toast providers are
 * mounted while pages move across: a page still calling the legacy
 * `useToast` and a rebuilt one calling the new one each find theirs. What differs is the nav, the brand
 * line, and which identity fields to surface — a seller sees their
 * company and their own email; staff see their email and role.
 *
 * The nav is grouped rather than the flat 14-item list it was: past
 * about ten entries a flat column stops being scannable, and the
 * mobile drawer makes that worse because the nav becomes the whole
 * screen.
 */
export function AuthedShell({
  identity,
  children,
}: {
  identity: SellerMe;
  children: ReactNode;
}): ReactElement {
  const t = useT();
  const pathname = usePathname();
  const client = useApiClient();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout(): Promise<void> {
    setLoggingOut(true);
    try {
      await client.logout();
    } finally {
      // Hard navigation so SSR re-runs cleanly without stale React
      // state. router.replace('/login') + refresh would also work.
      window.location.assign('/login');
    }
  }

  // 2026-09-16 — how many of this seller's stores are waiting on an
  // answer. Asked ONLY when they hold the permission the endpoint needs:
  // the shell renders on every page, so an unconditional call would fire
  // a 403 on every page view for every seller who does not run stores.
  //
  // BOTH queues, counted by the server. This read the delivery-ask list's
  // length until the address-correction queue landed beside it, so a
  // store asking for a wrong address to be fixed badged nothing and the
  // parcel kept going where the store had already said it should not.
  const canSeeRequests = canSeePath(identity, '/reseller-stores/requests');
  const waiting = useStoreRequestCount({ enabled: canSeeRequests });
  const waitingCount = waiting.data?.total ?? 0;

  const navGroups: NavGroup[] = [
    {
      heading: t('authedShell.selling'),
      // The ordinals are the comps' own, and they survive the permission
      // filter below on purpose: they number the SECTIONS OF THE
      // PRODUCT, not the rows this particular login can see. Renumbering
      // per person would mean two people describing the same screen by
      // different numbers, which is the one thing a fixed label is for.
      index: '01',
      items: [
        {
          href: '/dashboard',
          label: t('authedShell.dashboard'),
          icon: <LayoutDashboard size={15} />,
        },
        { href: '/orders', label: t('authedShell.orders'), icon: <Package size={15} /> },
        {
          href: '/orders/awaiting-confirmation',
          label: t('authedShell.awaitingConfirmation'),
          icon: <PhoneCall size={15} />,
        },
        // 2026-11-15 owner: Tracking hidden from the menu (page still works by URL).
        {
          href: '/needs-attention',
          label: t('authedShell.needsAttention'),
          icon: <AlertTriangle size={15} />,
        },
        // 2026-09-27 — was "Held stock" under Stock, which is not where
        // anybody looks for "the customer did not answer". It is the
        // decision queue for orders the call centre could not confirm,
        // so it sits beside Needs attention (which surfaces the same
        // orders) and is named for the situation. The ROUTE stays
        // /holds — bookmarks, and page-access.ts keys on it.
        {
          href: '/holds',
          label: t('authedShell.unreachableCustomers'),
          icon: <PhoneOff size={15} />,
        },
        // 2026-12-23 owner: one clean list of sales by SKU for GST.
        {
          href: '/orders/sales-by-sku',
          label: t('salesBySku.title'),
          icon: <FileSpreadsheet size={15} />,
        },
        { href: '/customers', label: t('authedShell.customers'), icon: <Users size={15} /> },
        { href: '/tickets', label: t('authedShell.tickets'), icon: <LifeBuoy size={15} /> },
      ],
    },
    {
      heading: t('authedShell.stock'),
      index: '02',
      items: [
        { href: '/products', label: t('authedShell.products'), icon: <Boxes size={15} /> },
        { href: '/inventory', label: t('authedShell.inventory'), icon: <Warehouse size={15} /> },
        { href: '/inbound', label: t('authedShell.addStock'), icon: <PackageOpen size={15} /> },
      ],
    },
    {
      heading: t('authedShell.money'),
      index: '03',
      items: [
        { href: '/wallet', label: t('authedShell.wallet'), icon: <Wallet size={15} /> },
        { href: '/freight', label: t('authedShell.inboundFreight'), icon: <Truck size={15} /> },
      ],
    },
    {
      // RS-1 — separate businesses reselling this seller's stock.
      heading: t('authedShell.reselling'),
      index: '04',
      items: [
        {
          href: '/reseller-stores',
          label: t('authedShell.memberStores'),
          icon: <Store size={15} />,
        },
        // 2026-09-16 — what the stores are waiting on the seller to decide.
        // The COUNT is the point: an approval queue nobody looks at holds
        // a store's customer waiting, and the in-app notice only covers
        // the moment a request arrives, not the next morning.
        {
          href: '/reseller-stores/requests',
          label: t('authedShell.waitingOnYou'),
          icon: <Inbox size={15} />,
          ...(waitingCount > 0
            ? {
                // `accent-fill` + `accent-fg`, a pair the token system
                // actually defines and whose contrast is computed (5.17).
                // It read `bg-accent text-text-inverse`, and
                // `--color-text-inverse` is declared nowhere — so the
                // count was painted in whatever it inherited, on a
                // background chosen for TEXT.
                badge: (
                  <span className="bg-accent-fill text-accent-fg rounded-full px-1.5 py-0.5 font-mono text-[11px] leading-none font-semibold tabular-nums">
                    {waitingCount}
                  </span>
                ),
              }
            : {}),
        },
        // RS-3 — the default price every reseller store pays.
        {
          href: '/reseller-stores/price-list',
          label: t('authedShell.memberStorePriceList'),
          icon: <Tags size={15} />,
        },
        // RS-8 / RS-9 — how the stores are doing, and the stock they sell.
        {
          href: '/reseller-stores/reports',
          label: t('authedShell.memberStoreReports'),
          icon: <BarChart3 size={15} />,
        },
        {
          href: '/reseller-stores/stock-forecast',
          label: t('authedShell.stockForecast'),
          icon: <PackageSearch size={15} />,
        },
      ],
    },
    {
      heading: t('authedShell.account'),
      index: '05',
      items: [
        { href: '/team', label: t('authedShell.team'), icon: <Users size={15} /> },
        { href: '/team/roles', label: t('authedShell.roles'), icon: <KeyRound size={15} /> },
        { href: '/profile', label: t('authedShell.profile'), icon: <Building2 size={15} /> },
        { href: '/settings', label: t('authedShell.settings'), icon: <Settings size={15} /> },
      ],
    },
  ];

  // Cosmetic role filter (FE-2) — a link to a page the role cannot open
  // reads as a broken app. Both this and the RoleBoundary read the same
  // table, so the nav and the routes cannot disagree. The server is
  // still the boundary.
  // Filtered by PERMISSION. A link to a page that answers "not part of
  // your access" reads as broken rather than deliberate, and a group
  // whose every item is hidden goes with them — an empty "Money"
  // heading is a list of what you are not allowed to do.
  const visibleGroups: NavGroup[] = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canSeePath(identity, item.href)),
    }))
    .filter((group) => group.items.length > 0);

  const quickActions = quickActionsFor(identity, t);

  return (
    <Toaster>
      <ToastProvider>
        <Shell
          subtitle={t('authedShell.client')}
          sectionLabel={t('authedShell.clientPortal')}
          searchPlaceholder={t('shell.searchMenu')}
          searchEmpty={t('shell.searchMenuEmpty')}
          navGroups={visibleGroups}
          identityPrimary={identity.companyName}
          identitySecondary={identity.emailDisplay}
          identityLogoUrl={identity.logoUrl ?? null}
          // Reachable from EVERY page: the moment somebody needs an order
          // is rarely the moment they are on the orders list. In its OWN
          // slot so it does not squeeze the identity beside it.
          headerCenter={<OrderOmnisearch />}
          headerActions={
            <MenuButton label={t('authedShell.quickActions')} items={quickActions} Link={Link} />
          }
          // The bell, and ONLY the bell, survives below `lg`: it is the
          // one control that says something needs you, and the inbox has
          // no other route on a phone.
          headerAlways={<NotificationBellContainer />}
          drawerActions={
            <MenuButton
              label={t('authedShell.quickActions')}
              items={quickActions}
              Link={Link}
              placement="above"
            />
          }
          /*
          The bottom strip — STANDING FACTS about the ground this
          console is standing on, and nothing else.

          Every one of these is read from the identity the SSR gate
          already resolved, or from a count the nav is already asking
          for, so the strip costs no request of its own.

          The comps put a corridor status, a courier API latency and a
          customs-clearance line here. None of those exists as a fact a
          SELLER can be told: there is no corridor telemetry, the
          courier gateway's health is not exposed on any seller
          endpoint, and "SAFTA zero-duty cleared" is not something the
          system knows per account. They are LEFT OUT rather than
          filled with a plausible number — a status strip is read as
          instrumentation, and an invented reading there is worse than
          an empty strip.
        */
          statusStrip={
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <StripFact
                label={t('authedShell.account')}
                value={identity.status === 'APPROVED' ? t('authedShell.active') : identity.status}
                tone={identity.status === 'APPROVED' ? 'good' : 'warn'}
              />
              <StripFact label={t('authedShell.figuresIn')} value={identity.displayCurrency} />
              {identity.displayCurrency === 'BDT' && identity.displayFxRate !== null && (
                <StripFact
                  label={t('authedShell.rate')}
                  value={`₹1 = ৳${Number(identity.displayFxRate).toFixed(4)}`}
                />
              )}
              {canSeeRequests && waitingCount > 0 && (
                <StripFact
                  label={t('authedShell.waitingOnYou')}
                  value={t(
                    waitingCount === 1
                      ? 'authedShell.storeRequestOne'
                      : 'authedShell.storeRequestMany',
                    { count: waitingCount },
                  )}
                  tone="warn"
                />
              )}
            </div>
          }
          pathname={pathname}
          Link={Link}
          onSignOut={() => {
            void handleLogout();
          }}
          signingOut={loggingOut}
          themeControl={<PrefsControl />}
        >
          {/* FIRST, above everything, on every page: a staff member
            inside somebody else's account has to be told so before they
            read anything else on the screen. Renders nothing at all for
            the account's own people, who never have a session. */}
          <ImpersonationBanner identity={identity} />
          {/* A hold changes what the whole portal will do, so it is said
            on every page rather than discovered by a refusal. */}
          <RestrictionBanner />
          {/* Said ONCE, not on every figure. When the whole app is in
            taka, marking each amount as converted is noise; what a
            reader needs is to know the ground they are standing on and
            the rate it was worked out at. */}
          {identity.displayCurrency === 'BDT' && identity.displayFxRate !== null && (
            <p className="text-text-muted border-border bg-surface-raised mb-4 rounded-lg border px-3 py-2 text-xs">
              {richMessage(t('authedShell.amountsAreShownIn'), {
                displayFxRate: Number(identity.displayFxRate).toFixed(2),
              })}
            </p>
          )}
          {/* Every page is worked from a phone: finger-sized controls, and a
            table row reads as a card with its head line first and no empty
            lines. `ez-wrap` adds no box of its own. */}
          <div className="ez-wrap ez-phone ez-cards ez-touch">
            <TidyCards />
            {children}
          </div>
        </Shell>
        <AssistantWidget
          console="seller"
          userId={identity.id}
          pathname={pathname}
          transport={client}
          navigate={(href) => router.push(href)}
        />
      </ToastProvider>
    </Toaster>
  );
}

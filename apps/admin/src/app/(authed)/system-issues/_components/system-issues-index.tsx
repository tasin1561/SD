'use client';

import { useState, type ReactElement } from 'react';
import Link from 'next/link';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Info,
  Repeat,
} from 'lucide-react';
import { PageHeader } from '@skydrop/ui/app/page-header';
import { Button } from '@skydrop/ui/app/button';
import { AsyncButton } from '@skydrop/ui/app/async-button';
import { ConfirmDialog, Dialog, DialogFooter } from '@skydrop/ui/app/dialog';
import { TextArea } from '@skydrop/ui/app/text-field';
import { EmptyState, ErrorState } from '@skydrop/ui/app/empty-state';
import { SkeletonRows } from '@skydrop/ui/app/skeleton';
import { useToast } from '@skydrop/ui/app/toast';
import {
  useAcknowledgeIssue,
  useAnnounceUnnotifiedIssues,
  useForceCloseIssue,
  useResolveIssue,
  useSystemIssues,
  type SystemIssueView,
  ISSUE_LIST_PERMISSIONS,
  type IssueAudience,
} from '@/lib/ops-hooks';
import { usePermission } from '@/lib/use-permission';
import { serverVerdict } from '@/lib/server-verdict';
import { AfCard, MetaFact, Notice } from '@/app/(authed)/system/_components/af-parts';
import { InfoButton } from '@/components/easy/info-button';
import './system-issues.css';
import { useT } from '@/i18n/client';
import type { Translate } from '@skydrop/ui/app/i18n';
import type { MessageKey } from '@/i18n/catalog';

/** The order an issue is about, when its metadata names one. */
/** The `source` every `auto-pickup:<courier>:<warehouse>` issue carries
 *  (courier-pickup.service). The list does not return the dedupe key. */
const AUTO_PICKUP_SOURCE = 'courier-pickup.auto';

/** The public tracking site (CON-1: generated links point at .global). */
const TRACK_URL = process.env.NEXT_PUBLIC_TRACK_URL ?? 'https://track.skydrop.global';

function orderIdOf(metadata: unknown): string | null {
  if (metadata === null || typeof metadata !== 'object') return null;
  const v = (metadata as { orderId?: unknown }).orderId;
  return typeof v === 'string' && v !== '' ? v : null;
}

/**
 * The parcel's waybill, when the metadata names one (2026-12-01). A
 * duplicate-scan hold names the parcel but not its order, and the 12 open on
 * 1 Dec sat "being looked at" for 26h with no way from the card to the
 * parcel. The order search matches waybills, and the tracking page shows
 * where the courier says the parcel is — usually the whole answer.
 */
function awbOf(metadata: unknown): string | null {
  if (metadata === null || typeof metadata !== 'object') return null;
  const m = metadata as { awbNumber?: unknown; awb?: unknown };
  const v = m.awbNumber ?? m.awb;
  return typeof v === 'string' && v !== '' ? v : null;
}

/** Severity → the queue card's rule and chip. Colour is never alone: the word is on the chip. */
function severityOf(sev: SystemIssueView['severity']): 'critical' | 'high' | 'medium' | 'low' {
  if (sev === 'CRITICAL') return 'critical';
  if (sev === 'HIGH') return 'high';
  if (sev === 'MEDIUM') return 'medium';
  return 'low';
}

/** The severity as a word in the reader's language. Colour is never the only signal. */
const SEVERITY_WORD: Readonly<Record<ReturnType<typeof severityOf>, MessageKey>> = {
  critical: 'ezIssues.sevCritical',
  high: 'ezIssues.sevHigh',
  medium: 'ezIssues.sevMedium',
  low: 'ezIssues.sevLow',
};

/** Which open issues the list is narrowed to. `all` also shows closed ones when asked for. */
type IssueFilter = 'all' | 'unclaimed' | 'urgent';

function isUrgent(r: SystemIssueView): boolean {
  return r.severity === 'HIGH' || r.severity === 'CRITICAL';
}

/** This many alike become one line; fewer are shown as they are. */
const GROUP_FROM = 3;
/** Rows an opened group shows at a time. */
const GROUP_PAGE = 20;

interface IssueGroup {
  readonly key: string;
  readonly title: string;
  readonly rows: SystemIssueView[];
}

/**
 * The same job on many parcels is ONE line (owner, 2026-12-31: "why still
 * 298 open?" — 241 of them were "receive this return"). Alike means the same
 * raiser and the same words once the order, parcel and figures are taken
 * out. Closed ones are never grouped with open ones. The server's order is
 * kept: a group stands where its first issue stood.
 */
function groupIssues(rows: readonly SystemIssueView[]): IssueGroup[] {
  const out = new Map<string, IssueGroup>();
  for (const r of rows) {
    const title = r.title
      .replace(/^S[DH]-[\d-]+:\s*/, '')
      .replace(/\bS[DH]-[\d-]+/g, '…')
      .replace(/\b[A-Z]{2,4}\d{6,}\b/g, '…')
      .replace(/\b\d{4}-\d{2}-\d{2}\b/g, '…')
      .replace(/₹?\d[\d,.]*/g, '…');
    const key = `${r.resolvedAt === null ? 'open' : 'closed'}:${r.source}:${title}`;
    const g = out.get(key);
    if (g === undefined) {
      out.set(key, { key, title: title.charAt(0).toUpperCase() + title.slice(1), rows: [r] });
    } else g.rows.push(r);
  }
  return [...out.values()];
}

/** Where a whole group is worked, when one screen does it. */
function groupAction(
  r: SystemIssueView | undefined,
): { readonly href: string; readonly label: MessageKey } | null {
  if (r === undefined || r.resolvedAt !== null) return null;
  if (/returned this parcel and nobody has received it/.test(r.title)) {
    return { href: '/warehouse/rto?tab=bench', label: 'ezIssues.receiveReturns' };
  }
  if (/wallet recharge/.test(r.title)) {
    return { href: '/courier-wallet', label: 'ezIssues.openCourierWallets' };
  }
  return null;
}

/** How long it has been going on, said the way a person would. */
function since(t: Translate<MessageKey>, iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 60) return t('systemIssuesSystemIssuesIndex.mAgo', { mins });
  const hours = Math.floor(mins / 60);
  if (hours < 48) return t('systemIssuesSystemIssuesIndex.hAgo', { hours });
  return t('systemIssuesSystemIssuesIndex.daysAgo', { value: Math.floor(hours / 24) });
}

/**
 * Everything the system cannot fix by itself.
 *
 * ── WHY THIS PAGE EXISTS ─────────────────────────────────────────────
 * The failures that matter most are the quiet ones. A courier portal
 * asking for an OTP, a nightly cost sync that stopped logging in, a
 * credential that expired — none of them breaks a screen. The figures
 * just stop moving, and somebody notices weeks later that a margin looks
 * wrong.
 *
 * So anything that needs a person says so HERE, in one list, and stays
 * until a person closes it.
 *
 * ── WHY IT IS CARDS AND NOT A TABLE ──────────────────────────────────
 * Each row is a paragraph somebody has to read and act on — what broke,
 * what it means, what to do. A grid would truncate exactly the part that
 * makes it actionable. There should also never be many of these; a long
 * list is itself the alarm.
 *
 * ── ACKNOWLEDGING IS NOT RESOLVING ───────────────────────────────────
 * Acknowledging says somebody is on it, so two people do not chase the
 * same thing. It does NOT close the issue — the problem is still there.
 * Several of these close themselves the moment the job works again.
 */
/**
 * One of the two issue lists (2026-12-03): `OPERATIONS` is "Needs a
 * person" — returns, holds, escalations, money — and `SYSTEM` is "System
 * issues" — what only code or configuration fixes. Each reads and closes
 * with its own keys; the server decides which list a row is on.
 */
export function SystemIssuesIndex({
  audience,
}: {
  readonly audience: IssueAudience;
}): ReactElement {
  const t = useT();
  const keys = ISSUE_LIST_PERMISSIONS[audience];
  const isOps = audience === 'OPERATIONS';
  const pageTitle = isOps
    ? t('systemIssuesSystemIssuesIndex.needsAPerson')
    : t('systemIssuesSystemIssuesIndex.systemIssues');

  // Each list closes with its OWN key. Both asked by name (not through
  // `keys`) so the page-permission check can read them; the hook order
  // stays fixed whichever list this is.
  const mayResolveOperations = usePermission('issues.operations.resolve');
  const mayResolveSystem = usePermission('issues.system.resolve');
  const mayResolve = isOps ? mayResolveOperations : mayResolveSystem;
  // Telling people about issues nobody was told of still reaches real
  // people across both lists, so it keeps the settings-manage gate the
  // endpoint carries.
  const mayAnnounce = usePermission('system.settings.manage');
  const mayForce = usePermission('issues.force_close');
  const canManagePickups = usePermission('courier.pickups.manage');
  const [includeResolved, setIncludeResolved] = useState(false);
  const list = useSystemIssues(includeResolved, usePermission(keys.view), audience);
  const ack = useAcknowledgeIssue();
  const resolve = useResolveIssue();
  const force = useForceCloseIssue();
  const announce = useAnnounceUnnotifiedIssues();
  const toast = useToast();
  const [resolving, setResolving] = useState<SystemIssueView | null>(null);
  const [forcing, setForcing] = useState<SystemIssueView | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  // Announcing tells people about issues they were never told of, so it
  // asks first. It sends the same request; a second press sends nothing.
  const [confirmAnnounce, setConfirmAnnounce] = useState(false);
  // Pressing a count narrows the list to those issues; pressing it again shows everything.
  const [filter, setFilter] = useState<IssueFilter>('all');

  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(new Set());
  const [groupLimit, setGroupLimit] = useState<Readonly<Record<string, number>>>({});

  const rows = list.data ?? [];
  const open = rows.filter((r) => r.resolvedAt === null);
  const urgent = open.filter(isUrgent).length;
  const unclaimed = open.filter((r) => r.acknowledgedAt === null).length;
  const shown =
    filter === 'urgent'
      ? open.filter(isUrgent)
      : filter === 'unclaimed'
        ? open.filter((r) => r.acknowledgedAt === null)
        : rows;
  const counts: ReadonlyArray<{
    readonly key: IssueFilter;
    readonly label: string;
    readonly value: number;
    readonly tone: 'info' | 'warn' | 'bad' | undefined;
  }> = [
    {
      key: 'all',
      label: t('systemIssuesSystemIssuesIndex.open'),
      value: open.length,
      tone: 'info',
    },
    {
      key: 'unclaimed',
      label: t('systemIssuesSystemIssuesIndex.nobodyOnIt'),
      value: unclaimed,
      tone: unclaimed > 0 ? 'warn' : undefined,
    },
    {
      key: 'urgent',
      label: t('systemIssuesSystemIssuesIndex.urgent'),
      value: urgent,
      tone: urgent > 0 ? 'bad' : undefined,
    },
  ];

  const groups = groupIssues(shown);
  function toggleGroup(key: string): void {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  function renderRow(r: SystemIssueView): ReactElement {
    const severity = severityOf(r.severity);
    const closed = r.resolvedAt !== null;
    const SevIcon = closed
      ? CheckCircle2
      : severity === 'critical'
        ? AlertOctagon
        : severity === 'low'
          ? Info
          : AlertTriangle;
    const orderId = orderIdOf(r.metadata);
    const awb = awbOf(r.metadata);
    return (
      <li key={r.id} className="si-row" data-severity={closed ? 'closed' : severity}>
        <span className="si-row__icon" aria-hidden>
          <SevIcon size={20} />
        </span>

        <div className="si-row__main">
          <div className="si-head">
            <span className="si-title">{r.title}</span>
            <span className="si-sev" data-sev={closed ? 'closed' : severity}>
              {closed ? t('ezIssues.closedLabel') : t(SEVERITY_WORD[severity])}
            </span>
          </div>
          {/* The detail is the point of the row: it says what
                      to DO, written where the failure happened. */}
          <p className="si-detail">{r.detail}</p>
          <div className="si-meta">
            <MetaFact>
              <Clock size={13} aria-hidden />{' '}
              {t('systemIssuesSystemIssuesIndex.firstSeen', {
                value: since(t, r.firstSeenAt),
              })}
            </MetaFact>
            {/* Seen many times is a different problem from seen
                        once: it means it is not a blip. */}
            {r.occurrenceCount > 1 && (
              <MetaFact tone="warn">
                <Repeat size={13} aria-hidden />{' '}
                {t('systemIssuesSystemIssuesIndex.times', {
                  occurrenceCount: r.occurrenceCount,
                })}
              </MetaFact>
            )}
            {/* The technical source and the last sighting are
                        still here — one press away, off the page. */}
            <InfoButton
              title={t('ezIssues.details')}
              facts={[
                { label: t('ezIssues.cameFrom'), value: r.source },
                { label: t('ezIssues.firstSeenLabel'), value: since(t, r.firstSeenAt) },
                { label: t('ezIssues.lastSeenLabel'), value: since(t, r.lastSeenAt) },
                {
                  label: t('ezIssues.timesLabel'),
                  value: t('systemIssuesSystemIssuesIndex.times', {
                    occurrenceCount: r.occurrenceCount,
                  }),
                },
              ]}
            />
          </div>
          {/* An issue about an order says which one; the link
                      saves copying the number into the search box. */}
          {(orderId !== null ||
            awb !== null ||
            (r.source === AUTO_PICKUP_SOURCE && canManagePickups)) && (
            <div className="si-links">
              {orderId !== null && (
                <Link href={`/orders/${orderId}`} className="af-link si-link">
                  {t('systemIssuesSystemIssuesIndex.openTheOrder')}
                </Link>
              )}
              {orderId === null && awb !== null && (
                <Link
                  href={`/orders?search=${encodeURIComponent(awb)}`}
                  className="af-link si-link"
                >
                  {t('systemIssuesSystemIssuesIndex.findTheOrder')}
                </Link>
              )}
              {awb !== null && (
                <a
                  href={`${TRACK_URL}/${encodeURIComponent(awb)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="af-link si-link"
                >
                  {t('systemIssuesSystemIssuesIndex.trackTheParcel')}
                </a>
              )}
              {/* A box that asked for no van (CUR-10 amendment #3).
                          A failed day is not retried by itself — the pickups
                          screen is where it is released and raised again. */}
              {r.source === AUTO_PICKUP_SOURCE && canManagePickups && (
                <Link href="/warehouse/pickups" className="af-link si-link">
                  {t('systemIssuesSystemIssuesIndex.openPickups')}
                </Link>
              )}
            </div>
          )}
        </div>

        <div className="si-row__actions">
          {closed ? (
            <span className="af-faint">
              {t('systemIssuesSystemIssuesIndex.closedAgo', {
                ago: since(t, r.resolvedAt ?? r.lastSeenAt),
              })}
              {r.resolutionNote !== null && ` · ${r.resolutionNote}`}
            </span>
          ) : (
            <>
              {r.acknowledgedAt === null ? (
                <span className="ez-titled">
                  <AsyncButton
                    variant="secondary"
                    size="md"
                    labels={{
                      idle: t('systemIssuesSystemIssuesIndex.iMOnIt'),
                      busy: t('systemIssuesSystemIssuesIndex.noting'),
                      done: t('systemIssuesSystemIssuesIndex.noted'),
                    }}
                    disabled={ack.isPending}
                    onAction={async () => {
                      try {
                        await ack.mutateAsync(r.id);
                        toast.success(t('systemIssuesSystemIssuesIndex.notedAsBeingLookedAt'));
                      } catch (e) {
                        toast.error(serverVerdict(e));
                        throw e;
                      }
                    }}
                  />
                  <InfoButton title={t('ezIssues.onItTitle')} text={t('ezIssues.onItText')} />
                </span>
              ) : (
                <MetaFact tone="accent" dot>
                  {t('systemIssuesSystemIssuesIndex.beingLookedAt', {
                    value: since(t, r.acknowledgedAt),
                  })}
                </MetaFact>
              )}
              {mayResolve && (
                <Button
                  variant="ghost"
                  size="md"
                  onClick={() => {
                    setResolving(r);
                    setNote('');
                    setError(null);
                  }}
                >
                  {t('systemIssuesSystemIssuesIndex.close')}
                </Button>
              )}
              {mayForce && (
                <Button variant="ghost" size="md" onClick={() => askForce(r)}>
                  {t('forceClose.one')}
                </Button>
              )}
            </>
          )}
        </div>
      </li>
    );
  }

  function askForce(issue: SystemIssueView): void {
    setForcing(issue);
    setNote('');
    setError(null);
  }

  async function submitForce(): Promise<void> {
    if (forcing === null) return;
    setError(null);
    try {
      await force.mutateAsync({ id: forcing.id, note: note.trim() });
      toast.success(t('systemIssuesSystemIssuesIndex.closed'));
      setForcing(null);
      setNote('');
    } catch (err) {
      setError(serverVerdict(err));
    }
  }

  async function submitResolve(): Promise<void> {
    if (resolving === null) return;
    setError(null);
    try {
      await resolve.mutateAsync({ id: resolving.id, note: note.trim() });
      toast.success(t('systemIssuesSystemIssuesIndex.closed'));
      setResolving(null);
      setNote('');
    } catch (err) {
      setError(serverVerdict(err));
    }
  }

  return (
    <div className="af-page ez-touch">
      <PageHeader
        breadcrumbs={[
          {
            label: isOps
              ? t('systemIssuesSystemIssuesIndex.operations')
              : t('systemIssuesSystemIssuesIndex.system'),
          },
          { label: pageTitle },
        ]}
        Link={Link}
        title={
          <span className="ez-titled">
            {pageTitle}
            <InfoButton
              title={pageTitle}
              text={
                isOps
                  ? t('systemIssuesSystemIssuesIndex.operationsListAbout')
                  : t('systemIssuesSystemIssuesIndex.systemListAbout')
              }
            />
          </span>
        }
        action={
          <div className="af-row">
            {mayAnnounce && (
              <span className="ez-titled">
                <Button
                  variant="secondary"
                  size="md"
                  loading={announce.isPending}
                  onClick={() => setConfirmAnnounce(true)}
                  title={t('systemIssuesSystemIssuesIndex.onlyAnIssueNobodyHas')}
                >
                  {t('systemIssuesSystemIssuesIndex.notifyUnannounced')}
                </Button>
                <InfoButton
                  title={t('systemIssuesSystemIssuesIndex.notifyUnannounced')}
                  text={t('systemIssuesSystemIssuesIndex.onlyAnIssueNobodyHas')}
                />
              </span>
            )}
            <Button variant="ghost" size="md" onClick={() => setIncludeResolved((v) => !v)}>
              {includeResolved
                ? t('systemIssuesSystemIssuesIndex.openOnly')
                : t('systemIssuesSystemIssuesIndex.showClosedToo')}
            </Button>
          </div>
        }
      />

      {announce.data !== undefined && (
        <Notice tone="good">
          <p>
            {announce.data.announced === 0
              ? t('systemIssuesSystemIssuesIndex.nothingToSendAllOpen', {
                  open: announce.data.open,
                })
              : t('systemIssuesSystemIssuesIndex.toldPeopleAboutOfOpen', {
                  announced: announce.data.announced,
                  open: announce.data.open,
                  alreadyAnnounced: announce.data.alreadyAnnounced,
                })}
          </p>
        </Notice>
      )}

      {announce.isError && (
        <Notice tone="bad" role="alert">
          <p>{serverVerdict(announce.error)}</p>
        </Notice>
      )}

      {open.length > 0 && (
        <div className="si-counts" role="group" aria-label={t('ezIssues.show')}>
          {counts.map((c) => (
            <button
              key={c.key}
              type="button"
              className="si-count"
              data-tone={c.tone}
              aria-pressed={filter === c.key}
              onClick={() => setFilter((f) => (f === c.key ? 'all' : c.key))}
            >
              <span className="si-count__num">{c.value}</span>
              <span className="si-count__label">{c.label}</span>
            </button>
          ))}
          <InfoButton title={t('ezIssues.countsTitle')} text={t('ezIssues.countsText')} />
        </div>
      )}

      {list.isLoading ? (
        <AfCard flush>
          <SkeletonRows
            rows={3}
            cols={3}
            label={t('systemIssuesSystemIssuesIndex.loadingIssues')}
          />
        </AfCard>
      ) : list.isError ? (
        <ErrorState message={serverVerdict(list.error)} retry={() => void list.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          tone="positive"
          title={t('systemIssuesSystemIssuesIndex.nothingNeedsYou')}
          description={t('systemIssuesSystemIssuesIndex.noIntegrationIsStuckAnd')}
        />
      ) : shown.length === 0 ? (
        // A count was pressed and nothing matches it any more (somebody
        // took the last one). Say so and offer the way back.
        <div className="si-none">
          <p>{t('ezIssues.noneInFilter')}</p>
          <Button variant="secondary" size="md" onClick={() => setFilter('all')}>
            {t('ezIssues.showAllOpen')}
          </Button>
        </div>
      ) : (
        <ul className="si-list">
          {groups.map((g) => {
            if (g.rows.length < GROUP_FROM) return g.rows.map(renderRow);
            const isOpen = openGroups.has(g.key);
            const limit = groupLimit[g.key] ?? GROUP_PAGE;
            const act = groupAction(g.rows[0]);
            return (
              <li key={g.key} className="si-group" data-open={isOpen ? '1' : undefined}>
                <div className="si-group__head">
                  <button
                    type="button"
                    className="si-group__toggle"
                    aria-expanded={isOpen}
                    onClick={() => toggleGroup(g.key)}
                  >
                    <span className="si-group__count">{g.rows.length}</span>
                    <span className="si-group__title">{g.title}</span>
                    <ChevronDown size={18} aria-hidden className="si-group__chev" />
                  </button>
                  {act !== null && (
                    <Link href={act.href} className="af-link si-link">
                      {t(act.label)}
                    </Link>
                  )}
                </div>
                {isOpen && (
                  <>
                    <ul className="si-list si-list--in">{g.rows.slice(0, limit).map(renderRow)}</ul>
                    {g.rows.length > limit && (
                      <Button
                        variant="ghost"
                        size="md"
                        onClick={() =>
                          setGroupLimit((m) => ({ ...m, [g.key]: limit + GROUP_PAGE }))
                        }
                      >
                        {t('ezIssues.showMore', { count: g.rows.length - limit })}
                      </Button>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog
        open={resolving !== null}
        onOpenChange={(o) => {
          if (!o) setResolving(null);
        }}
        title={t('systemIssuesSystemIssuesIndex.closeThisIssue')}
        description={t('systemIssuesSystemIssuesIndex.sayWhatWasDoneSeveral')}
        footer={
          <DialogFooter>
            <Button variant="secondary" size="sm" onClick={() => setResolving(null)}>
              {t('systemIssuesSystemIssuesIndex.cancel')}
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={resolve.isPending}
              disabled={note.trim().length < 5 || resolve.isPending}
              onClick={() => void submitResolve()}
            >
              {t('systemIssuesSystemIssuesIndex.close')}
            </Button>
          </DialogFooter>
        }
      >
        <div className="af-form">
          {resolving !== null && <p className="af-title">{resolving.title}</p>}
          <TextArea
            label={t('systemIssuesSystemIssuesIndex.whatWasDone')}
            requiredMark
            hint={t('systemIssuesSystemIssuesIndex.atLeastAFewWords')}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
          />
          {error !== null && (
            <ErrorState title={t('systemIssuesSystemIssuesIndex.notClosed')} message={error} />
          )}
        </div>
      </Dialog>

      <Dialog
        open={forcing !== null}
        onOpenChange={(o) => {
          if (!o) setForcing(null);
        }}
        title={t('forceClose.title')}
        description={t('forceClose.text')}
        footer={
          <DialogFooter>
            <Button variant="secondary" size="sm" onClick={() => setForcing(null)}>
              {t('systemIssuesSystemIssuesIndex.cancel')}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              loading={force.isPending}
              disabled={note.trim().length < 5 || force.isPending}
              onClick={() => void submitForce()}
            >
              {t('forceClose.one')}
            </Button>
          </DialogFooter>
        }
      >
        <div className="af-form">
          {forcing !== null && <p className="af-title">{forcing.title}</p>}
          <TextArea
            label={t('forceClose.why')}
            requiredMark
            hint={t('systemIssuesSystemIssuesIndex.atLeastAFewWords')}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
          />
          {error !== null && (
            <ErrorState title={t('systemIssuesSystemIssuesIndex.notClosed')} message={error} />
          )}
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmAnnounce}
        onOpenChange={setConfirmAnnounce}
        title={t('systemIssuesSystemIssuesIndex.notifyPeopleAboutUnannouncedIssues')}
        entity={t('systemIssuesSystemIssuesIndex.openIssueS', { length: open.length })}
        consequence={t('systemIssuesSystemIssuesIndex.everyoneTheIssueSAudience')}
        confirmLabel={t('systemIssuesSystemIssuesIndex.notifyUnannounced')}
        onConfirm={() => {
          // The same fire-and-report request as before: the result or the
          // server's verdict appears under the header.
          announce.mutate();
        }}
      />
    </div>
  );
}

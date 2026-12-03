import { Injectable, Logger } from '@nestjs/common';
import {
  NotificationCategory,
  NotificationChannel,
  SystemIssueKind,
  SystemIssueSeverity,
} from '@skydrop/db';
import { issueAudience, VIEW_PERMISSION, type IssueAudience } from './issue-audience';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { NotificationDispatchService } from '../../notification-audience/services/notification-dispatch.service';
import { topicForIssue } from '../../notification-audience/services/notification-topic-catalog.service';

/** Seeded in `packages/db/prisma/seed.ts`. Pinned by
 *  `dispatch-templates-exist.spec.ts` — a code with no template behind
 *  it fails only at send time, five retries later. */
const SYSTEM_ALERT_TEMPLATE = 'system.alert.email';

/**
 * Telling a person that something is wrong.
 *
 * ── THE GAP THIS CLOSES ──────────────────────────────────────────────
 * `SystemIssueService.raise()` recorded a problem and told nobody. The
 * sweeps that call it — the AWB retry loop (ATT-1), the stranded-
 * tracking gap (TRK-10), a duplicate parcel scan (SCAN-1) — exist
 * precisely to catch what nobody notices, and their output landed on a
 * page nobody was asked to open. SD-2026-26-000001 cycled on a
 * seven-hour loop for two days making real courier writes; the reason
 * that went unnoticed was not that it was unrecorded, it was that being
 * recorded is not the same as being told.
 *
 * ── ONLY THE FIRST TIME ──────────────────────────────────────────────
 * A nightly job failing for a fortnight is ONE issue seen fourteen
 * times, and `raise()` already models it that way. Notifying on every
 * recurrence would put fourteen identical lines in an inbox, which is
 * how people learn to ignore the bell — so only a NEW issue notifies.
 * The page carries the occurrence count for anyone who wants it.
 *
 * ── ONLY WHEN IT MATTERS ─────────────────────────────────────────────
 * HIGH and CRITICAL only. LOW is "worth knowing" and MEDIUM is "this
 * stopped and will stay stopped" — both belong on the page, neither is
 * worth interrupting somebody for. CRITICAL additionally emails,
 * because "drop what you are doing" has to reach somebody who is not
 * currently looking at the admin app.
 *
 * ── ADDRESSED TO WHOEVER CAN ACT ─────────────────────────────────────
 * `system.settings.view` is what opens `/system-issues`, so it is on
 * every audience: a notification pointing at a page the reader cannot
 * open is a dead end. Where a second group would act faster — a
 * warehouse supervisor on a duplicate scan, courier ops on a portal
 * login — they are added, and `resolveMany` de-duplicates so somebody
 * holding both is told once.
 */
@Injectable()
export class SystemIssueNotifier {
  private readonly logger = new Logger(SystemIssueNotifier.name);

  /**
   * In-flight notifications, so a test can quiesce them.
   *
   * `raise()` is reached from failure paths that are themselves
   * fire-and-forget — a sweep, a listener, a catch block — so the DB
   * writes here outlive whoever triggered them. In production that is
   * exactly right. In the e2e harness it deadlocks the reset: a
   * notification_logs INSERT holds a `RowShareLock` on orders while the
   * TRUNCATE wants an `AccessExclusiveLock`, and Postgres kills one of
   * them with a 40P01 that names neither the test nor the cause. That
   * is not hypothetical — it is how this arrived, on CI, one shard out
   * of four.
   *
   * The pattern is the M11 listener's, and CLAUDE.md states it as the
   * rule for ANY new post-commit fire-and-forget async DB writer:
   * track the promises, expose a drain, await it in teardown.
   */
  private readonly inFlight = new Set<Promise<void>>();

  constructor(
    private readonly dispatch: NotificationDispatchService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Announce every open issue nobody was ever told about.
   *
   * ── WHY THIS IS NOT JUST A BACKFILL ──────────────────────────────
   * It reads as a one-off — the issues that were already open the day
   * notifying was added are permanently silent, because `raise()` only
   * announces a NEW issue. But there is a standing hole of the same
   * shape: `notify()` swallows its own failures on purpose (its callers
   * are inside failure paths), so a dispatch that fails leaves an issue
   * open and unannounced with nothing anywhere to say so. This is what
   * finds those.
   *
   * ── ONCE EACH, BY CONSTRUCTION ───────────────────────────────────
   * "Was this announced?" is answered by asking for a notification_logs
   * row carrying its `system_issue:<id>` event id, and the NOTIF-2
   * partial unique means a re-run cannot double-send even if the query
   * were wrong. Idempotence here is a property of the dedup key, not of
   * remembering to be careful — so this is safe to re-run, and safe to
   * put behind a button.
   *
   * OPERATOR-TRIGGERED. It reaches real people, so a person decides
   * when — the same reasoning as CUR-10.
   */
  async announceUnnotified(): Promise<{
    readonly open: number;
    readonly announced: number;
    readonly alreadyAnnounced: number;
  }> {
    const open = await this.prisma.client.systemIssue.findMany({
      where: {
        resolvedAt: null,
        severity: { in: [SystemIssueSeverity.HIGH, SystemIssueSeverity.CRITICAL] },
      },
      orderBy: { firstSeenAt: 'asc' },
      select: {
        id: true,
        kind: true,
        severity: true,
        title: true,
        detail: true,
        source: true,
        dedupeKey: true,
      },
    });

    const told = await this.prisma.client.notificationLog.findMany({
      where: { eventId: { in: open.map((i) => `system_issue:${i.id}`) } },
      select: { eventId: true },
      distinct: ['eventId'],
    });
    const already = new Set(told.map((t) => t.eventId));

    let announced = 0;
    for (const issue of open) {
      if (already.has(`system_issue:${issue.id}`)) continue;
      // Sequential, not parallel: this is a handful of rows by
      // definition — if it were ever many, the right response is to ask
      // why that many problems are open, not to send them faster.
      await this.notify({
        issueId: issue.id,
        kind: issue.kind,
        severity: issue.severity,
        title: issue.title,
        detail: issue.detail,
        audience: issueAudience(issue.kind, issue.source, issue.dedupeKey),
      });
      announced += 1;
    }
    return { open: open.length, announced, alreadyAnnounced: open.length - announced };
  }

  /** Await everything still going out. Called by the e2e reset. */
  async drainInFlight(): Promise<void> {
    if (this.inFlight.size === 0) return;
    await Promise.allSettled([...this.inFlight]);
  }

  /**
   * Best-effort, and it MUST stay that way: every caller is already
   * inside a failure path, and an alerting layer that throws turns a
   * handled problem into an unhandled one. Same discipline as
   * `SystemIssueService.raise()` itself.
   */
  async notify(input: {
    readonly issueId: string;
    readonly kind: SystemIssueKind;
    readonly severity: SystemIssueSeverity;
    readonly title: string;
    readonly detail: string;
    /** Which list it is on; decides who is told and which page the message names. */
    readonly audience?: IssueAudience;
  }): Promise<void> {
    const p = this.send(input).finally(() => {
      this.inFlight.delete(p);
    });
    this.inFlight.add(p);
    await p;
  }

  private async send(input: {
    readonly issueId: string;
    readonly kind: SystemIssueKind;
    readonly severity: SystemIssueSeverity;
    readonly title: string;
    readonly detail: string;
    /** Which list it is on; decides who is told and which page the message names. */
    readonly audience?: IssueAudience;
  }): Promise<void> {
    if (
      input.severity !== SystemIssueSeverity.HIGH &&
      input.severity !== SystemIssueSeverity.CRITICAL
    ) {
      return;
    }

    const critical = input.severity === SystemIssueSeverity.CRITICAL;
    try {
      await this.dispatch.dispatch({
        // The catalogue's own key function: a topic somebody silenced
        // on their settings page has to be the topic this looks up.
        topic: topicForIssue(input.kind),
        /*
          The EMAIL carrier, stated rather than left to default.

          The dispatcher falls back to `templateCode ?? topic`, which
          for a system issue meant looking up a template called
          `system_issue.money` — and there has never been one, for any
          kind. So every CRITICAL email died on TEMPLATE_NOT_FOUND,
          retried five times and was abandoned: the one channel meant
          to reach somebody who is NOT staring at the admin app failed
          silently in exactly the case it exists for.

          One generic carrier rather than a template per kind: the title
          and body are already composed here, so per-kind templates
          would be a dozen copies of the same two placeholders. The
          TOPIC stays per-kind because that is what a mute is keyed on —
          which is the whole reason the dispatcher takes them
          separately.
        */
        templateCode: SYSTEM_ALERT_TEMPLATE,
        category: NotificationCategory.OPERATIONAL,
        title: critical ? `Critical: ${input.title}` : input.title,
        // The detail says what to DO — it is written at the call site,
        // where the context is — so it is carried through verbatim
        // rather than summarised into something less useful.
        body: `${input.detail}\n\nOpen ${ISSUE_PAGE[input.audience ?? 'SYSTEM']} to act on this.`,
        channels: critical
          ? [NotificationChannel.IN_APP, NotificationChannel.EMAIL]
          : [NotificationChannel.IN_APP],
        audience: permissionsFor(input.kind, input.audience).map((permission) => ({
          kind: 'STAFF_PERMISSION' as const,
          permission,
        })),
        triggerEvent: topicForIssue(input.kind),
        // Keyed on the issue, so a retry of the same raise cannot send
        // twice while a genuinely new issue is unaffected.
        eventId: `system_issue:${input.issueId}`,
      });
    } catch (err) {
      this.logger.error(
        {
          issueId: input.issueId,
          kind: input.kind,
          err: err instanceof Error ? err.message : String(err),
        },
        'Could not notify anybody about a system issue — it is still on /system-issues',
      );
    }
  }
}

/** The admin page each list lives on. */
export const ISSUE_PAGE = {
  OPERATIONS: '/needs-a-person',
  SYSTEM: '/system-issues',
} as const satisfies Record<IssueAudience, string>;

/**
 * Who to tell, per kind.
 *
 * F2-exhaustive on purpose: a new `SystemIssueKind` fails to compile
 * until somebody decides who it is for. The alternative — a default
 * audience — is how a new kind of failure comes to be raised for months
 * with nobody addressed by it, which is the exact hole this file
 * exists to close.
 *
 * The issue's own list's view key (`issues.operations.view` or
 * `issues.system.view`) is on every list because it is what opens the
 * page where the issue is resolved.
 */
export function permissionsFor(
  kind: SystemIssueKind,
  audience: IssueAudience = 'SYSTEM',
): readonly string[] {
  // Since 2026-12-03 the board is two pages, each behind its own key, so
  // "whoever opens the page" is that LIST's view key — the floor is told
  // about a return to receive, not about a courier sign-in.
  const RESOLVER = VIEW_PERMISSION[audience];
  switch (kind) {
    case SystemIssueKind.WAREHOUSE_SCAN:
      // A blocked operator is standing at a bench holding a parcel. The
      // supervisor on the floor will act on this minutes before whoever
      // watches the settings page does.
      return [RESOLVER, 'warehouse.pick.supervise'];
    case SystemIssueKind.COURIER_PORTAL_LOGIN:
    case SystemIssueKind.COURIER_PORTAL_CHALLENGE:
    case SystemIssueKind.COURIER_CREDENTIAL:
      return [RESOLVER, 'courier.accounts.manage'];
    case SystemIssueKind.COURIER_COST_SYNC:
      return [RESOLVER, 'courier.accounts.view'];
    case SystemIssueKind.TRACKING_STALLED:
      // A parcel whose scans stopped matching its order. Whoever works
      // orders sees the consequence first.
      return [RESOLVER, 'orders.view'];
    case SystemIssueKind.COURIER_DECISION:
      // We chose a carrier because nobody did. Whoever works the
      // decision queue is the person who was meant to, and the useful
      // response — "is MANUAL earning its keep for this seller" — is
      // theirs to make.
      return [RESOLVER, 'orders.view'];
    case SystemIssueKind.LIVE_WAYBILL:
      // A cancelled order whose waybill is still open with the courier.
      // The only fix is a courier cancel, so it goes to whoever may make
      // one — the same permission the cancel endpoint carries.
      return [RESOLVER, 'courier.ops.write'];
    case SystemIssueKind.MONEY:
      // A payment that half-happened. Whoever watches the treasury sees
      // the consequence — a request that never closed, an order never
      // billed — long before anybody reading a settings page does.
      return [RESOLVER, 'money.treasury.view'];
    case SystemIssueKind.RESELLER_RISK:
      // A reseller store's orders look wrong (RS-9 fraud flags). Whoever
      // reads reseller stores sees the flags; pausing one needs its own
      // key (`reseller.stores.pause`), held by fewer people.
      return [RESOLVER, 'reseller.stores.view'];
    case SystemIssueKind.API_ERROR:
      // An endpoint of ours is throwing. Nobody's ROLE fixes that — it
      // is a code change — so it goes to whoever opens the board,
      // rather than to a team who would only forward it.
      return [RESOLVER];
    case SystemIssueKind.INTEGRATION:
    case SystemIssueKind.OTHER:
      return [RESOLVER];
    default: {
      const never: never = kind;
      throw new Error(`SystemIssueNotifier: no audience decided for kind ${String(never)}`);
    }
  }
}

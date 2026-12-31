import { Injectable, Logger, NotFoundException, type OnModuleDestroy } from '@nestjs/common';
import { Prisma, SystemIssueKind, SystemIssueSeverity } from '@skydrop/db';
import { issueAudience, type IssueAudience } from './issue-audience';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { SystemIssueNotifier } from './system-issue-notifier.service';
import { classifyJobFailure, shouldReportRecurring } from './job-failure-signal';

/**
 * What a `failed` listener hands us, narrowed to the parts this service
 * reads. Structurally satisfied by BullMQ's `Job`, so every call site
 * passes one unchanged.
 *
 * `opts.repeat` is what says "this job is on a schedule", and
 * `opts.repeat.count` is the iteration number BullMQ stamps on every
 * occurrence — together they are how a failed RUN is told from a failed
 * piece of work.
 */
export interface RecordedJobFailure {
  readonly id?: string;
  readonly name?: string;
  readonly attemptsMade?: number;
  readonly opts?: {
    readonly attempts?: number;
    readonly repeat?: { readonly count?: number };
  };
}

/**
 * How loud each severity is. Ordered so a recurrence can be asked
 * whether it is louder than what is already on the row, which is the
 * one comparison `raise()` needs and the one the enum cannot answer.
 */
const SEVERITY_RANK: Readonly<Record<SystemIssueSeverity, number>> = {
  [SystemIssueSeverity.LOW]: 0,
  [SystemIssueSeverity.MEDIUM]: 1,
  [SystemIssueSeverity.HIGH]: 2,
  [SystemIssueSeverity.CRITICAL]: 3,
};

/** Is `a` louder than `b`? The only comparison this service needs. */
export function isLouderSeverity(a: SystemIssueSeverity, b: SystemIssueSeverity): boolean {
  return SEVERITY_RANK[a] > SEVERITY_RANK[b];
}

/** Severities strictly quieter than `severity` — the CAS predicate for an escalation. */
export function severitiesBelow(severity: SystemIssueSeverity): readonly SystemIssueSeverity[] {
  const floor = SEVERITY_RANK[severity];
  return (Object.keys(SEVERITY_RANK) as SystemIssueSeverity[]).filter(
    (s) => SEVERITY_RANK[s] < floor,
  );
}

/** NOTIF-16: only these interrupt anybody. */
function notifies(severity: SystemIssueSeverity): boolean {
  return severity === SystemIssueSeverity.HIGH || severity === SystemIssueSeverity.CRITICAL;
}

/**
 * A force-closed finding not reported for this long had stopped; the next
 * report is a new occurrence and opens. Two nights, so a nightly check that
 * misses one run does not reopen what a person put away.
 */
const STILL_GOING_ON_MS = 49 * 3_600_000;

function wasForceClosed(metadata: unknown): boolean {
  return (
    metadata !== null &&
    typeof metadata === 'object' &&
    (metadata as { forceClosed?: unknown }).forceClosed === true
  );
}

export interface RaiseIssueInput {
  readonly kind: SystemIssueKind;
  readonly severity: SystemIssueSeverity;
  readonly title: string;
  /** What to DO. Written here, where the context is. */
  readonly detail: string;
  readonly source: string;
  /**
   * What makes this the SAME problem across runs. Include the thing it
   * is about (an account id, a courier code) and NOT the moment — a key
   * carrying a timestamp opens a new row every night.
   */
  readonly dedupeKey: string;
  readonly metadata?: Prisma.InputJsonValue;
  /**
   * This caller means it when it asks for a QUIETER severity than the
   * open row already carries.
   *
   * Off by default, and that default is the point. A recurrence that
   * lowers severity switches off notification — NOTIF-16 tells somebody
   * about HIGH and CRITICAL, and only on a NEW issue — so a silent drop
   * means nobody hears about this key again, ever. That is exactly what
   * happened to `wallet-sync:<account>`: two diagnoses shared one key,
   * the challenge branch raised HIGH on night one, and every later night
   * the generic branch quietly rewrote it to MEDIUM. Six nights, one
   * notification.
   *
   * Set it where a de-escalation is the real answer: an invoice
   * disagreement that is HIGH while it can still be disputed and MEDIUM
   * once it cannot (COST-3), a fraud signal that falls back under twice
   * its threshold (RS-9). Everywhere else a drop is two problems wearing
   * one key, and the right fix is a second key.
   */
  readonly severityMayFall?: boolean;
  /**
   * A person who closed this has ANSWERED it, so the same finding does not
   * come back (owner, 2026-12-31: "mark them as done").
   *
   * For a sweep that re-reads a settled fact every night — an old invoice,
   * a recharge from two months ago. Without it, closing one by hand lasted
   * until the next run. It stays closed only while title and detail are
   * word for word what the person read: a changed figure is a new question
   * and opens again. A close by the system itself never counts.
   */
  readonly staysClosedByHand?: boolean;
  /**
   * Stop this staff member scanning until the issue is resolved.
   *
   * Set by `ScanBlockService` only. Per operator rather than per
   * station: parcels are packed and loaded by several people at once,
   * and one person's duplicate must not halt the others.
   */
  readonly blocksScanForStaffId?: string;
}

export interface SystemIssueView {
  readonly id: string;
  readonly kind: SystemIssueKind;
  readonly severity: SystemIssueSeverity;
  readonly title: string;
  readonly detail: string;
  readonly source: string;
  readonly occurrenceCount: number;
  readonly firstSeenAt: Date;
  readonly lastSeenAt: Date;
  readonly acknowledgedAt: Date | null;
  readonly resolvedAt: Date | null;
  readonly resolutionNote: string | null;
  readonly metadata: unknown;
  /** Which list it is on — see `issueAudience`. */
  readonly audience: IssueAudience;
}

/**
 * The one place the system says "a person is needed here".
 *
 * ── WHY THIS EXISTS ──────────────────────────────────────────────────
 * Everything that fails quietly used to end as a line in a log nobody
 * reads: a courier portal asking for an OTP, a nightly cost sync that
 * could not log in, a credential that stopped working. Each is
 * invisible until somebody notices a number looks wrong weeks later.
 *
 * `audit_logs` records what HAPPENED. This records what is still WRONG
 * — it has a state, and it stays visible until a person closes it.
 *
 * ── RAISING IS IDEMPOTENT AND MUST NEVER THROW ───────────────────────
 * Callers are already in a failure path. An issue-tracker that throws
 * inside a catch block turns a handled problem into an unhandled one,
 * so every failure here is swallowed and logged — the same discipline
 * as AuditLogService.
 */
/** The most open issues one board page lists. */
const BOARD_MAX = 500;

@Injectable()
export class SystemIssueService implements OnModuleDestroy {
  private readonly logger = new Logger(SystemIssueService.name);

  /**
   * Raises still going out.
   *
   * Fifty-odd call sites reach this service as `void this.issues…` —
   * every worker's failure hooks, the exception filter, the sweeps —
   * because raising an issue must never delay or break the failure path
   * that triggered it. That is right in production and is exactly the
   * shape CLAUDE.md's drain rule exists for: work that outlives its
   * caller needs a way to be quiesced, or in the e2e harness it races
   * the reset. Its INSERT holds a RowShareLock on the tables it
   * references while the harness's TRUNCATE wants an
   * AccessExclusiveLock, and Postgres kills one with a 40P01 naming
   * neither the test nor the cause.
   *
   * Tracked HERE rather than at each caller: fifty-three `void`s cannot
   * each be remembered, and the fifty-fourth would reopen the hole. The
   * notifier already had its own drain (NOTIF-19) — this is the layer
   * beneath it, which nothing was awaiting.
   */
  private readonly inFlight = new Set<Promise<unknown>>();

  /**
   * The last failed run of each scheduled job, per `worker::jobName`.
   *
   * In memory on purpose: it is a judgement about the last few minutes
   * of a live process, it is re-derivable from the next few runs, and
   * persisting it would put a write on the failure path of every sweep
   * in the estate. SCALE-1 means exactly one process owns the queues, so
   * there is no second copy to disagree with this one.
   */
  private readonly recurringFailures = new Map<
    string,
    { iteration: number; failedRuns: number; since: Date; reported: boolean }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: SystemIssueNotifier,
  ) {}

  /**
   * Await every raise still in flight. Public for the e2e harness, and
   * awaited in `onModuleDestroy` so a shutdown cannot cut one short.
   */
  async drainInFlight(): Promise<void> {
    await Promise.allSettled([...this.inFlight]);
  }

  async onModuleDestroy(): Promise<void> {
    await this.drainInFlight();
  }

  /**
   * Open an issue, or record that an open one happened again.
   *
   * A nightly job failing for a fortnight is ONE issue seen fourteen
   * times. The partial unique index on `dedupe_key WHERE resolved_at IS
   * NULL` is what enforces that — not a read-then-write, which under
   * READ COMMITTED lets two concurrent raises both insert.
   */
  raise(input: RaiseIssueInput): Promise<{ id: string; isNew: boolean } | null> {
    // Registered before it is returned, so a caller that fires and
    // forgets is still drainable. `finally` rather than `then`: a
    // rejected raise must leave the set too, or the drain waits forever
    // on work that already gave up.
    const p = this.raiseInner(input);
    this.inFlight.add(p);
    void p.finally(() => this.inFlight.delete(p));
    return p;
  }

  private async raiseInner(input: RaiseIssueInput): Promise<{ id: string; isNew: boolean } | null> {
    const now = new Date();
    try {
      /*
        ── A RECURRENCE RESTATES THE WHOLE DIAGNOSIS ──────────────

        The dedupe key is the issue's IDENTITY; everything that describes
        it moves together. This used to refresh `detail` and `severity`
        and leave `kind` and `title` at whatever the first raise said,
        which produces a row that contradicts itself the moment two
        failure modes reach one key: `wallet-sync:<account>` sat on
        /system-issues for six days titled "Delhivery is asking … to
        prove it is human" with a selector timeout for a detail, and
        that title is what a person acts on. The same freeze made
        `backup-watch` able to say "no off-site backup has ever
        completed" after one had.

        Severity is the exception and is handled below: it is not a
        description, it is who gets told.
      */
      const bumped = await this.prisma.client.systemIssue.updateMany({
        where: { dedupeKey: input.dedupeKey, resolvedAt: null },
        data: {
          occurrenceCount: { increment: 1 },
          lastSeenAt: now,
          kind: input.kind,
          title: input.title,
          detail: input.detail,
          // The facts behind the title move with it. Left out until
          // 3 Dec 2026, so the wallet-floor issue read "down to ₹7031.32"
          // over metadata still saying ₹1577.41 from its first raise — and
          // the board's links (order, AWB) are read from here too. A raise
          // that sends none keeps what is there.
          ...(input.metadata === undefined ? {} : { metadata: input.metadata }),
        },
      });
      if (bumped.count > 0) {
        const existing = await this.prisma.client.systemIssue.findFirst({
          where: { dedupeKey: input.dedupeKey, resolvedAt: null },
          select: { id: true, severity: true },
        });
        if (existing === null) return null;
        await this.applySeverityOnRecurrence(input, existing);
        return { id: existing.id, isNew: false };
      }

      // A scan hold is never silenced this way: the next duplicate is a
      // new box in somebody's hand, whatever was decided about the last.
      if (input.kind !== SystemIssueKind.WAREHOUSE_SCAN) {
        const last = await this.prisma.client.systemIssue.findFirst({
          where: { dedupeKey: input.dedupeKey, resolvedAt: { not: null } },
          orderBy: { resolvedAt: 'desc' },
          select: {
            id: true,
            title: true,
            detail: true,
            resolvedByStaffId: true,
            lastSeenAt: true,
            metadata: true,
          },
        });
        if (
          last !== null &&
          last.resolvedByStaffId !== null &&
          (input.staysClosedByHand === true ||
            (wasForceClosed(last.metadata) &&
              now.getTime() - last.lastSeenAt.getTime() <= STILL_GOING_ON_MS)) &&
          last.title === input.title &&
          last.detail === input.detail
        ) {
          // Reported again and left closed: keeps the continuity clock.
          await this.prisma.client.systemIssue.updateMany({
            where: { id: last.id },
            data: { lastSeenAt: now },
          });
          return { id: last.id, isNew: false };
        }
      }

      const created = await this.prisma.client.systemIssue.create({
        data: {
          kind: input.kind,
          severity: input.severity,
          title: input.title,
          detail: input.detail,
          source: input.source,
          dedupeKey: input.dedupeKey,
          firstSeenAt: now,
          lastSeenAt: now,
          ...(input.metadata === undefined ? {} : { metadata: input.metadata }),
          ...(input.blocksScanForStaffId === undefined
            ? {}
            : { blocksScanForStaffId: input.blocksScanForStaffId }),
        },
        select: { id: true },
      });
      this.logger.warn({ ...input, issueId: created.id }, 'System issue raised');
      // Tell somebody. ONLY on a new issue — a recurrence bumps the
      // count above and returns before reaching here, so a job failing
      // nightly for a fortnight interrupts one person once rather than
      // fourteen times. Awaited rather than fired-and-forgotten so a
      // caller that finishes immediately (a sweep, a request handler)
      // cannot exit with the notification still in flight; the notifier
      // swallows its own failures, so this cannot throw.
      await this.notifier.notify({
        issueId: created.id,
        kind: input.kind,
        severity: input.severity,
        title: input.title,
        detail: input.detail,
        audience: issueAudience(input.kind, input.source, input.dedupeKey),
      });
      return { id: created.id, isNew: true };
    } catch (err) {
      // Lost a race to another raise of the same key, or the write
      // failed. Either way the caller is already handling a failure and
      // must not inherit a second one.
      this.logger.error(
        { err: err instanceof Error ? err.message : String(err), dedupeKey: input.dedupeKey },
        'Could not raise a system issue',
      );
      return null;
    }
  }

  /**
   * Move an open row's severity, or refuse to — and never do either
   * quietly.
   *
   * ── WHY THIS IS NOT JUST ANOTHER FIELD ───────────────────────────────
   * Severity decides who is TOLD. NOTIF-16 notifies on HIGH and
   * CRITICAL and only when the issue is NEW, so the two directions are
   * not symmetrical at all:
   *
   *   A DROP silences the key for the rest of its life. Nobody is told
   *   again whatever happens, because the row is already open. That is
   *   how six nights of Delhivery wallet-sync failures produced one
   *   notification: the challenge branch opened it HIGH, and every later
   *   night the generic branch rewrote it to MEDIUM. So a drop needs the
   *   caller to have ASKED for it (`severityMayFall`), and either way it
   *   is logged — an unasked-for drop is almost always two problems
   *   sharing one key, which is a bug in the key.
   *
   *   A RISE is the opposite: the row was MEDIUM, nobody was told, and
   *   it has now become HIGH. Left alone it stays unannounced for ever,
   *   which is the same silence from the other end. So a rise is applied
   *   and, when it crosses into notifying territory, announced — once,
   *   because severity can only cross it once while the row is open and
   *   because `notify()` dedupes on `system_issue:<id>` anyway.
   *
   * The write is a guarded `updateMany` on the severity it READ, not a
   * read-then-write: under READ COMMITTED two concurrent raises would
   * otherwise both decide they were the louder one.
   */
  private async applySeverityOnRecurrence(
    input: RaiseIssueInput,
    existing: { readonly id: string; readonly severity: SystemIssueSeverity },
  ): Promise<void> {
    if (input.severity === existing.severity) return;

    if (!isLouderSeverity(input.severity, existing.severity)) {
      if (input.severityMayFall !== true) {
        this.logger.warn(
          {
            dedupeKey: input.dedupeKey,
            source: input.source,
            was: existing.severity,
            asked: input.severity,
          },
          'A recurrence asked for a quieter severity and was refused — the row keeps the louder ' +
            'one. Two diagnoses are probably sharing one dedupe key; give them one each.',
        );
        return;
      }
      await this.prisma.client.systemIssue.updateMany({
        where: { dedupeKey: input.dedupeKey, resolvedAt: null, severity: existing.severity },
        data: { severity: input.severity },
      });
      this.logger.log(
        { dedupeKey: input.dedupeKey, was: existing.severity, now: input.severity },
        'System issue de-escalated at its own request',
      );
      return;
    }

    // Louder. Guarded on being one of the quieter values, so a
    // concurrent raise that already escalated further is left alone.
    const raised = await this.prisma.client.systemIssue.updateMany({
      where: {
        dedupeKey: input.dedupeKey,
        resolvedAt: null,
        severity: { in: [...severitiesBelow(input.severity)] },
      },
      data: { severity: input.severity },
    });
    if (raised.count === 0) return;
    this.logger.warn(
      { dedupeKey: input.dedupeKey, was: existing.severity, now: input.severity },
      'An open system issue got worse',
    );
    if (notifies(input.severity) && !notifies(existing.severity)) {
      // It was below the notifying line when it opened, so nobody has
      // ever been told about it. `notify()` gates on severity itself and
      // dedupes on the issue id, so this cannot double-send.
      await this.notifier.notify({
        issueId: existing.id,
        kind: input.kind,
        severity: input.severity,
        title: input.title,
        detail: input.detail,
        audience: issueAudience(input.kind, input.source, input.dedupeKey),
      });
    }
  }

  /**
   * Close an issue the system fixed by itself.
   *
   * Called on the SUCCESS path, so a job that starts working again
   * clears its own alarm rather than leaving a stale row for a human to
   * tidy. No-op when nothing is open.
   */
  async resolveByKey(dedupeKey: string, note: string, staffId?: string | null): Promise<number> {
    try {
      const res = await this.prisma.client.systemIssue.updateMany({
        where: { dedupeKey, resolvedAt: null },
        data: {
          resolvedAt: new Date(),
          resolutionNote: note,
          // Optional because the ordinary caller is a sweep noticing the
          // problem has gone, and crediting a person with that would be
          // a false record. A person who answered the issue by acting on
          // it — recording the payment the issue asked for — passes it,
          // so the row says who rather than "it cleared itself".
          ...(staffId == null ? {} : { resolvedByStaffId: staffId }),
        },
      });
      if (res.count > 0) this.logger.log({ dedupeKey }, 'System issue cleared itself');
      return res.count;
    } catch {
      return 0;
    }
  }

  /**
   * The dedupe keys of every OPEN issue whose key starts with `prefix`.
   *
   * For a sweep that has to clear issues about things that are no longer
   * in its candidate set — a voided waybill that got cancelled drops out
   * of the query that found it, so the sweep cannot reach its issue by
   * iterating candidates. Asking for the open keys is bounded by what is
   * actually open, not by history.
   */
  async openDedupeKeys(prefix: string): Promise<readonly string[]> {
    const rows = await this.prisma.client.systemIssue.findMany({
      where: { dedupeKey: { startsWith: prefix }, resolvedAt: null },
      select: { dedupeKey: true },
    });
    return rows.map((r) => r.dedupeKey);
  }

  /**
   * A background worker fell over.
   *
   * Every BullMQ worker has an `on('error')` that logged and stopped
   * there — twenty-two of them. A worker erroring is the definition of a
   * quiet failure: nothing 500s, no screen breaks, the work simply stops
   * happening. Whichever one it is, somebody should be told.
   *
   * Keyed on the WORKER, so one failing every minute for a day is one
   * issue seen many times rather than a wall of rows.
   *
   * MEDIUM by default: BullMQ emits `error` for transient connection
   * blips too, and crying CRITICAL at every Redis hiccup is how a list
   * stops being read. The occurrence count is what tells a blip from a
   * fault, and it is on the card.
   */
  /**
   * A queued job gave up.
   *
   * Distinct from reportWorkerError, and the distinction is the whole
   * point: `error` is usually a Redis blip, whereas an EXHAUSTED job is
   * a piece of work that definitively did not happen — an email nobody
   * got, a CSV row nobody imported, an accrual nobody was paid.
   *
   * Only reported once BullMQ has stopped retrying. A job on attempt 2
   * of 5 is not a failure yet, and raising there would fill the board
   * with things that fixed themselves thirty seconds later — which is
   * how a board stops being read.
   *
   * ── A RECURRING SWEEP IS JUDGED ON RUNS, NOT ON ONE RUN ─────────────
   * The paragraph above was written for a one-off job, where a failure
   * is lost work. It is simply not true of a cron sweep: the next tick
   * does the same idempotent work, so one failed run costs a few minutes
   * of lag and nothing else. Reporting it anyway is how, on 24 September
   * 2026, one brief database failover left three permanently-open alerts
   * — `PackBoxExpiryWorker`, `StoreRequestExpiryWorker` and `PortalQueue`,
   * all at 05:15, all 1x, all still open four days later describing a
   * database that had been healthy the whole time. Alerts like that bury
   * the ones that matter.
   *
   * So a REPEATABLE job is reported only once consecutive RUNS have
   * failed — see `shouldReportRecurring`. A one-off job is reported on
   * its first exhausted failure exactly as before, because nothing else
   * is coming to do that work.
   */
  async reportJobFailure(
    workerName: string,
    job: RecordedJobFailure | undefined,
    err: unknown,
  ): Promise<void> {
    const attempts = job?.opts?.attempts ?? 1;
    const made = job?.attemptsMade ?? 1;
    if (made < attempts) return; // still retrying — not yet a fact

    const message = err instanceof Error ? err.message : String(err);
    const cause = classifyJobFailure(message);
    const streak = job === undefined ? null : await this.recordRecurringFailure(workerName, job);

    if (streak !== null && !streak.report) {
      // A run died and the next one will do the same work. Said in the
      // log, where a person looking at THIS worker will find it, and not
      // on a board everybody reads.
      this.logger.warn(
        { workerName, jobName: job?.name, failedRuns: streak.failedRuns, cause, err: message },
        'A recurring job failed a run; the next run does the same work',
      );
      return;
    }

    const what =
      streak === null
        ? `A job failed ${made} time(s) and will not be retried: ${message}`
        : `${streak.failedRuns} consecutive runs of this scheduled job have failed. The last one said: ${message}`;

    const why =
      cause === 'INFRASTRUCTURE'
        ? 'This reads as the database, Redis or a remote host being unreachable rather than anything ' +
          'wrong with the work itself — check the database and the process logs, not the rows.'
        : 'Check the count — a single occurrence is usually one bad row, while a climbing count means ' +
          'every job this worker takes is failing.';

    const next =
      streak === null
        ? 'That work did not happen and nothing will pick it up by itself.'
        : 'One failed run would have been left alone, because the next run repeats the work; ' +
          'this many in a row means it is not recovering by itself. Resolve this card once the ' +
          'runs are landing again.';

    await this.raise({
      kind: SystemIssueKind.INTEGRATION,
      severity: SystemIssueSeverity.MEDIUM,
      title:
        streak === null
          ? `${workerName} gave up on a job`
          : `${workerName} has failed ${streak.failedRuns} runs in a row`,
      detail: `${what}\n\n${next} ${why}`,
      source: workerName,
      dedupeKey: `job-failed:${workerName}`,
      metadata: {
        workerName,
        jobId: job?.id ?? null,
        jobName: job?.name ?? null,
        attemptsMade: made,
        recurring: streak !== null,
        failedRuns: streak?.failedRuns ?? made,
        cause,
        error: message,
      },
    });
  }

  /**
   * Fold this failure into what we know about that job's recent runs,
   * and say whether it is worth telling anybody yet.
   *
   * Returns null for a job that is NOT on a schedule — a one-off keeps
   * the old behaviour by construction rather than by remembering to.
   *
   * ── HOW "CONSECUTIVE" IS KNOWN WITHOUT WATCHING SUCCESSES ───────────
   * BullMQ stamps every scheduled occurrence with its iteration number
   * (`opts.repeat.count`), so run N+1 failing after run N failed is
   * exactly "the next run also failed" — no clock, no cron parsing, and
   * no need for a success hook in every one of the two dozen workers
   * (one of which this pass may not touch at all).
   *
   * The inverse is the useful half: if this failure is NOT the run after
   * the last failure, then runs happened in between and did not fail —
   * `failed` fires for every exhausted failure — so they SUCCEEDED. That
   * is a real recovery signal derived from failures alone, and it closes
   * the card the earlier streak opened.
   *
   * State is per process. A restart starts the count again, which is
   * honest: we did not see those runs.
   */
  private async recordRecurringFailure(
    workerName: string,
    job: RecordedJobFailure,
  ): Promise<{ readonly failedRuns: number; readonly report: boolean } | null> {
    const repeat = job.opts?.repeat;
    if (repeat === undefined) return null; // not on a schedule
    const iteration = repeat.count;
    if (typeof iteration !== 'number') {
      // Scheduled, but BullMQ did not stamp the occurrence, so one run
      // cannot be told from the next. Fall back to the one-off treatment
      // — reported on the first exhausted failure, worded as a job that
      // gave up — rather than going quieter than the behaviour this
      // replaces on the strength of something we could not establish.
      return null;
    }

    const key = `${workerName}::${job.name ?? ''}`;
    const previous = this.recurringFailures.get(key);
    const consecutive = previous !== undefined && iteration === previous.iteration + 1;

    if (!consecutive && previous?.reported === true) {
      // Runs went by without failing, so they worked. The card the old
      // streak raised is describing a job that recovered. Awaited rather
      // than fired-and-forgotten: an un-awaited write to `system_issues`
      // outlives its caller and races the e2e reset's TRUNCATE (NOTIF-19),
      // and `reportJobFailure` is already async so there is nothing to buy.
      await this.resolveByKey(
        `job-failed:${workerName}`,
        'A later scheduled run of this job succeeded.',
      );
    }

    const failedRuns = consecutive && previous !== undefined ? previous.failedRuns + 1 : 1;
    const since = consecutive && previous !== undefined ? previous.since : new Date();
    const report = shouldReportRecurring(failedRuns, Date.now() - since.getTime());
    this.recurringFailures.set(key, { iteration, failedRuns, since, reported: report });
    return { failedRuns, report };
  }

  async reportWorkerError(workerName: string, err: unknown): Promise<void> {
    const message = err instanceof Error ? err.message : String(err);
    await this.raise({
      kind: SystemIssueKind.INTEGRATION,
      severity: SystemIssueSeverity.MEDIUM,
      title: `${workerName} is erroring`,
      detail:
        `A background worker reported: ${message}\n\n` +
        'Whatever this worker does is not happening while this persists. A handful of ' +
        'occurrences is usually a Redis blip and clears itself; a count that keeps climbing ' +
        'means the work has genuinely stopped — check the process logs for this worker.',
      source: workerName,
      dedupeKey: `worker-error:${workerName}`,
      metadata: { workerName, error: message },
    });
  }

  /**
   * An endpoint threw something nobody anticipated.
   *
   * A 5xx used to reach a log file and stop there: the caller saw
   * "something went wrong", and we found out when somebody rang. This
   * is the other half of the board — the workers report the work that
   * did not happen in the background, and this reports the work that
   * did not happen while a person was waiting for it.
   *
   * MEDIUM, deliberately, not HIGH. "Something has stopped working and
   * will stay stopped" is exactly what an unhandled exception is, and
   * MEDIUM puts it on the page without interrupting anybody (NOTIF-16
   * notifies on HIGH and CRITICAL only). A board that pages on every
   * 500 is a board people mute, and the muting outlasts the incident.
   * The COUNT is what carries urgency here: one occurrence is usually
   * one bad row, and a number climbing through the hundreds is an
   * endpoint that is down.
   *
   * Deduped on `METHOD route + error name`, so the same bug on the same
   * endpoint is one row that gets heavier rather than a thousand rows
   * that get scrolled past. The error NAME and not its message: a
   * message often carries the id it choked on, which would split one
   * bug across every request that hit it.
   */
  async reportRequestFailure(input: {
    method: string;
    route: string;
    exception: unknown;
    requestId: string | null;
  }): Promise<void> {
    const err = input.exception;
    const name = err instanceof Error ? err.name : typeof err;
    const message = err instanceof Error ? err.message : String(err);
    const where = `${input.method} ${input.route}`;
    await this.raise({
      kind: SystemIssueKind.API_ERROR,
      severity: SystemIssueSeverity.MEDIUM,
      title: `${where} is failing`,
      detail:
        `A request failed with an unhandled ${name}: ${message}\n\n` +
        'Whoever made this request was told "something went wrong" and got nothing. ' +
        'Check the count — one occurrence is usually a single bad row, while a climbing ' +
        'count means this endpoint is down for everybody using it. The request id below ' +
        'finds the full stack trace in the process logs.',
      source: where,
      dedupeKey: `api-error:${where}:${name}`,
      metadata: {
        method: input.method,
        route: input.route,
        errorName: name,
        error: message,
        requestId: input.requestId,
      },
    });
  }

  /**
   * Open issues — or the history — worst first. With an `audience`, only
   * that list's: the board is two pages since 2026-12-03, each behind its
   * own permission, and the rows a caller may not see are never sent.
   *
   * The list is decided per row by `issueAudience`, not stored, so the
   * filter runs here over a wider read.
   *
   * 500 a page (was 200, owner 2026-12-30): 197 returns waiting to be
   * received re-raise every sweep, and at 200 they pushed every other open
   * issue — money mismatches, cancelled-waybill holds — off the bottom of
   * the board, where nobody could see them.
   */
  async list(
    opts: { includeResolved?: boolean; audience?: IssueAudience } = {},
  ): Promise<readonly SystemIssueView[]> {
    const rows = await this.prisma.client.systemIssue.findMany({
      where: opts.includeResolved === true ? {} : { resolvedAt: null },
      // Worst first, then most recently seen — the order somebody would
      // work them in.
      orderBy: [{ severity: 'desc' }, { lastSeenAt: 'desc' }],
      take: opts.audience === undefined ? BOARD_MAX : BOARD_MAX * 5,
      select: {
        id: true,
        kind: true,
        severity: true,
        title: true,
        detail: true,
        source: true,
        dedupeKey: true,
        occurrenceCount: true,
        firstSeenAt: true,
        lastSeenAt: true,
        acknowledgedAt: true,
        resolvedAt: true,
        resolutionNote: true,
        metadata: true,
      },
    });
    const views: SystemIssueView[] = [];
    for (const { dedupeKey, ...row } of rows) {
      const audience = issueAudience(row.kind, row.source, dedupeKey);
      if (opts.audience !== undefined && audience !== opts.audience) continue;
      views.push({ ...row, audience });
      if (views.length === BOARD_MAX) break;
    }
    return views;
  }

  /** Which list one issue is on; null when there is no such issue. */
  async audienceOf(id: string): Promise<IssueAudience | null> {
    const row = await this.prisma.client.systemIssue.findUnique({
      where: { id },
      select: { kind: true, source: true, dedupeKey: true },
    });
    return row === null ? null : issueAudience(row.kind, row.source, row.dedupeKey);
  }

  /** Somebody is on it. Does NOT close it. */
  async acknowledge(id: string, staffId: string): Promise<{ acknowledgedAt: Date }> {
    const now = new Date();
    const res = await this.prisma.client.systemIssue.updateMany({
      where: { id, resolvedAt: null },
      data: { acknowledgedAt: now, acknowledgedByStaffId: staffId },
    });
    if (res.count === 0) {
      throw new NotFoundException({
        code: 'ISSUE_NOT_OPEN',
        message: 'That issue is not open — it may have cleared itself already.',
      });
    }
    return { acknowledgedAt: now };
  }

  /** A person says it is dealt with. */
  /**
   * Force close (owner, 2026-12-31: super admin only, "just that particular
   * issue"): put ONE issue away without solving it. The row is marked, and
   * `raise` leaves that same finding closed while it is still being
   * reported. Any other issue, a changed figure, or the same problem
   * starting again later opens normally.
   */
  async forceClose(id: string, staffId: string, note: string): Promise<{ title: string }> {
    const row = await this.prisma.client.systemIssue.findUnique({
      where: { id },
      select: { title: true, metadata: true },
    });
    const meta =
      row !== null &&
      row.metadata !== null &&
      typeof row.metadata === 'object' &&
      !Array.isArray(row.metadata)
        ? row.metadata
        : {};
    const now = new Date();
    const res = await this.prisma.client.systemIssue.updateMany({
      where: { id, resolvedAt: null },
      data: {
        resolvedAt: now,
        // The continuity clock `raise` reads: still being reported or not.
        lastSeenAt: now,
        resolvedByStaffId: staffId,
        resolutionNote: note,
        metadata: { ...meta, forceClosed: true },
      },
    });
    if (row === null || res.count === 0) {
      throw new NotFoundException({
        code: 'ISSUE_NOT_OPEN',
        message: 'That issue is not open — somebody may have closed it already.',
      });
    }
    return { title: row.title };
  }

  async resolve(id: string, staffId: string, note: string): Promise<{ resolvedAt: Date }> {
    const now = new Date();
    const res = await this.prisma.client.systemIssue.updateMany({
      where: { id, resolvedAt: null },
      data: { resolvedAt: now, resolvedByStaffId: staffId, resolutionNote: note },
    });
    if (res.count === 0) {
      throw new NotFoundException({
        code: 'ISSUE_NOT_OPEN',
        message: 'That issue is not open — somebody may have closed it already.',
      });
    }
    return { resolvedAt: now };
  }
}

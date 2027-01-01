import { Injectable, Logger } from '@nestjs/common';
import {
  ActorType,
  CredentialEnvironment,
  NotificationRecipientType,
  SystemIssueKind,
  SystemIssueSeverity,
} from '@skydrop/db';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Browser, BrowserContext, Locator, Page } from 'playwright';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../../auth-common/services/audit-log.service';
import {
  CourierCredentialService,
  courierActor,
} from '../../courier-shared/services/courier-credential.service';
import { EmailQueue } from '../../email/queue/email.queue';
import { CourierChannelSettingsService } from '../../courier-escalation/services/courier-channel-settings.service';
import { SystemIssueService } from '../../system-issues/services/system-issue.service';
import {
  looksLikeCompanyName,
  makeCredentialRedactor,
  redactCredentialsInError,
} from '../../../common/crypto/credential-redaction';
import { gotoPortal } from '../pages/navigate';
import {
  loginRejectedKeyFor,
  PortalLoginRejectedError,
  portalLoginSavedAt,
  saysSignInLocked,
  signInHolds,
} from './portal-login-state';

const JOB = 'courier-portal';
const PORTAL_ORIGIN = 'https://one.delhivery.com';
/** Where the logged-in session is kept between runs. */
const STATE_DIR = process.env['PORTAL_STATE_DIR'] ?? '/home/skydrop/portal-state';
/**
 * One stored session PER ACCOUNT.
 *
 * There is one Delhivery and several Delhivery accounts — each a
 * different company on their panel, each with its own login and its own
 * wallet. Sharing one state file would mean the second account's run
 * silently reused the first's session and read the wrong company's
 * money (CACC-1: the credential follows the account).
 */
function stateFileFor(courierAccountId: string | null): string {
  return courierAccountId === null
    ? 'delhivery-storage-state.json'
    : `delhivery-storage-state-${courierAccountId}.json`;
}

/**
 * The credential fields the portal login needs.
 *
 * Named here so the failure can say WHICH fields are missing and what the
 * row actually carries. The production row currently has `["apiToken"]`
 * only — the REST token — so until someone adds these, every portal run
 * stops on a sentence that names the fix.
 *
 * CUR-1, not env: this authenticates US to a courier, which is exactly
 * what `courier_credentials` is for. There is no second secret path.
 */
export const PORTAL_CREDENTIAL_FIELDS = [
  'portalUsername',
  'portalPassword',
  // The company to sign in AS. Delhivery ONE asks for it between the
  // email and the password, because one login can reach several
  // companies — and each has its OWN wallet. Picking the wrong one
  // would import another company's costs against our parcels, so it is
  // a required credential field rather than a default.
  'portalCompany',
] as const;

/** Thrown when the credential exists but has no portal fields. */
export class PortalCredentialsMissingError extends Error {
  constructor(present: readonly string[]) {
    super(
      `Portal login is not provisioned. The delhivery PRODUCTION credential carries ` +
        `[${present.join(', ') || 'nothing'}] but the portal needs ` +
        `[${PORTAL_CREDENTIAL_FIELDS.join(', ')}]. Add them to courier_credentials ` +
        `(CUR-1 — encrypted, key in env); do NOT put them in the environment.`,
    );
    this.name = 'PortalCredentialsMissingError';
  }
}

/** Thrown when the npm package is present but the browser binary is not. */
export class PortalBrowserMissingError extends Error {
  constructor(cause: string) {
    super(
      `Chromium is not installed for Playwright. The npm package does NOT ship the ` +
        `browser — run: pnpm --filter @skydrop/api exec playwright install chromium ` +
        `on the host running the portal worker. (Original: ${cause})`,
    );
    this.name = 'PortalBrowserMissingError';
  }
}

/**
 * The company dropdown had no entry matching `portalCompany`.
 *
 * Says the FIELD and what the page offered, NEVER the configured value
 * — see `chooseCompany`. The shape hint is the half that would have
 * caught the 29 September 2026 leak on night one: a password typed into
 * `portalCompany` does not look like a company name, and nothing was
 * asking.
 */
export class PortalCompanyNotOfferedError extends Error {
  constructor(
    public readonly offered: readonly string[],
    looksLikeAName: boolean,
  ) {
    super(
      'No company matching the configured `portalCompany` was offered on the Delhivery login. ' +
        (offered.length === 0
          ? 'The dropdown showed nothing this could read — their login page may have changed.'
          : `The dropdown showed: ${offered.join(', ')}.`) +
        (looksLikeAName
          ? ''
          : ' The configured value does not read like a company name at all, which is what a ' +
            'password typed into the portalCompany field looks like.') +
        " Check the portalCompany field on this account's credential and set it to one of the " +
        'names above. The configured value is deliberately not printed here.',
    );
    this.name = 'PortalCompanyNotOfferedError';
  }
}

/**
 * A challenge we must not try to solve. Distinct type so callers can
 * freeze the queue rather than treat it as a retryable failure.
 */
export class PortalChallengeError extends Error {
  constructor(public readonly challenge: 'OTP' | 'CAPTCHA' | 'UNKNOWN') {
    super(`Portal presented a ${challenge} challenge — a human must complete it`);
    this.name = 'PortalChallengeError';
  }
}

/**
 * Owns the logged-in browser session, and the rules about not being
 * clever with it.
 *
 * ── WHAT IT DELIBERATELY DOES NOT DO ─────────────────────────────────
 * No user-agent spoofing, no fingerprint patching, no stealth plugin, no
 * attempt at a captcha or an OTP. Real Chromium, its own real UA, and a
 * persisted `storageState` so we log in as rarely as a person would.
 *
 * That is not only an ethics position, it is the engineering one: an
 * automation that hides is an automation whose failures are
 * indistinguishable from being detected, and a channel we cannot debug is
 * worse than a channel we do not have. If Delhivery objects to this
 * traffic, the right response is to ask them, not to disguise it.
 *
 * ── A CHALLENGE FREEZES THE QUEUE, IT DOES NOT RETRY ─────────────────
 * On OTP or captcha the session throws `PortalChallengeError`, the
 * channel is PAUSED (health, never the operator's mode), a human is
 * alerted through the M11 ledger, and nothing is attempted again. A loop
 * here would be the single most damaging thing this worker could do: it
 * would look exactly like an attack and would cost the account.
 *
 * ── CREDENTIALS COME FROM CUR-1, NOT ENV ─────────────────────────────
 * The portal login lives in `courier_credentials`, decrypted through
 * `CourierCredentialService` with `courierActor.runner()`, so the audit
 * row names the job that did it. There is no second secret path: env
 * holds only the storage-state DIRECTORY, which is a location and not a
 * secret.
 */
@Injectable()
export class PortalSessionService {
  private readonly logger = new Logger(PortalSessionService.name);
  private browser: Browser | null = null;
  /** One per account — see `stateFileFor`. Keyed by account id, or
   *  '' for the legacy single-account path. */
  private readonly contexts = new Map<string, BrowserContext>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly credentials: CourierCredentialService,
    private readonly settings: CourierChannelSettingsService,
    private readonly email: EmailQueue,
    private readonly audit: AuditLogService,
    private readonly issues: SystemIssueService,
  ) {}

  private statePath(courierAccountId: string | null): string {
    return join(STATE_DIR, stateFileFor(courierAccountId));
  }

  /**
   * A page with a live session, logging in only if the stored state has
   * expired.
   */
  async page(courierAccountId: string | null = null): Promise<Page> {
    const savedAt = await portalLoginSavedAt(this.prisma, courierAccountId);
    await this.dropSessionOfAnOlderLogin(courierAccountId, savedAt);
    const ctx = await this.ensureContext(courierAccountId);
    const page = await ctx.newPage();
    // Probe a page that REQUIRES a session.
    //
    // This used to land on `/support`, which is PUBLIC — Delhivery serve
    // the ticket form to anyone. So `looksLikeLogin` saw no password
    // field, concluded we were already signed in, and the login never
    // ran. Every later navigation then bounced to /v2/login, and the
    // symptom was a missing button on the Finances page rather than
    // anything that said "not logged in". Verified against production on
    // 2026-09-01: /support stayed, /home and /finances both redirected.
    await gotoPortal(page, `${PORTAL_ORIGIN}/home`);
    // Their redirect to the login page is CLIENT-SIDE: `goto` returns as
    // soon as the document loads, and the app bounces a moment later. So
    // the probe ran while the URL was still /home with no password field
    // on it, concluded we were signed in, and skipped the login
    // entirely — leaving every later navigation to bounce. The symptom
    // was a missing button on the Finances page, three steps away.
    await page.waitForTimeout(3_000);

    if (await this.looksLikeLogin(page)) {
      // Stored state expired. Re-auth once — never in a loop.
      await this.loginUnlessRefused(page, courierAccountId, savedAt);
      await ctx.storageState({ path: this.statePath(courierAccountId) });
      await writeFile(this.loginMarkPath(courierAccountId), savedAt?.toISOString() ?? '');
    }
    // Only with nothing being asked on the page we landed on: "not a
    // login page" alone would also be true of a challenge page.
    if ((await this.detectChallenge(page)) === null) await this.clearAnsweredChallenge();
    return page;
  }

  private loginMarkPath(courierAccountId: string | null): string {
    return `${this.statePath(courierAccountId)}.login`;
  }

  /**
   * A login saved since this session was opened makes the session wrong,
   * not merely old: its cookies still say who we WERE, so after a change of
   * company every job would go on reading the previous company's wallet.
   *
   * Marked by WHICH login opened it rather than by the file's own time:
   * shutdown re-saves the state file, so every deploy would make a stale
   * session look newer than the login that replaced it.
   */
  private async dropSessionOfAnOlderLogin(
    courierAccountId: string | null,
    savedAt: Date | null,
  ): Promise<void> {
    const openedWith = await readFile(this.loginMarkPath(courierAccountId), 'utf8').catch(() => '');
    if (openedWith === (savedAt?.toISOString() ?? '')) return;
    this.logger.log({ courierAccountId }, 'The portal login was changed; starting a new session');
    await this.recycleContext(courierAccountId);
    await rm(this.statePath(courierAccountId), { force: true });
    // This process may still hold the old password, decrypted minutes ago.
    this.credentials.clearCache();
  }

  /**
   * Sign in, but never send a login Delhivery has already refused. Eight
   * jobs share this one sign-in, so without a shared stop a changed
   * password is sent eight times over and THEY lock the account. One try a
   * day, or at once when somebody saves a new login.
   */
  private async loginUnlessRefused(
    page: Page,
    courierAccountId: string | null,
    savedAt: Date | null,
  ): Promise<void> {
    const key = loginRejectedKeyFor(courierAccountId);
    const refused = await this.prisma.client.systemIssue.findFirst({
      where: { dedupeKey: key, resolvedAt: null },
      select: { lastSeenAt: true },
    });
    if (refused !== null && signInHolds(refused.lastSeenAt, savedAt, new Date())) {
      await page.close().catch(() => undefined);
      throw new PortalLoginRejectedError('WAITING');
    }
    try {
      await this.login(page, courierAccountId);
    } catch (err) {
      if (err instanceof PortalLoginRejectedError) {
        await this.issues.raise({
          kind: SystemIssueKind.COURIER_PORTAL_CHALLENGE,
          severity: SystemIssueSeverity.HIGH,
          title:
            err.reason === 'LOCKED'
              ? 'Delhivery locked our sign-in: the saved password is wrong'
              : 'Delhivery did not accept our saved sign-in',
          detail:
            `${err.message}\n\n` +
            'If it is locked, first sign in at one.delhivery.com yourself to unlock it. Saving the ' +
            'login here lets the next run try at once; until then it is tried once a day, so ' +
            'courier costs and invoices are not being read. Booking and tracking use a separate ' +
            'key and are not affected by this.',
          source: 'PortalSessionService',
          dedupeKey: key,
          metadata: { courierAccountId, reason: err.reason },
        });
      }
      throw err;
    }
    await this.issues.resolveByKey(key, 'Signed in to the Delhivery portal with the saved login.');
  }

  /** Whether this process has already closed the challenge row since it last froze. */
  private challengeCleared = false;

  /**
   * We are on the portal and signed in, so whatever challenge was asked
   * is not being asked any more: close the row that says so.
   *
   * Nothing used to. The row waited for a person, and the jobs that
   * skip while it is open waited with it — five weeks from 28 October
   * 2026, while this same session signed in daily for the WhatsApp/NDR
   * reader without being asked a thing (see `challenge-hold.ts`). Once
   * per process: every `page()` would otherwise be a write. A failure
   * here must never cost the caller its page, so it is logged and left.
   */
  private async clearAnsweredChallenge(): Promise<void> {
    if (this.challengeCleared) return;
    try {
      await this.issues.resolveByKey(
        'portal:challenge',
        'Signed in to the Delhivery portal again without being asked anything — the challenge has passed.',
      );
      this.challengeCleared = true;
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Could not close the answered portal challenge; will try on the next page',
      );
    }
  }

  /**
   * A fresh tab in the ALREADY signed-in context, with no sign-in of its
   * own. For parallel readers: several tabs of one context share its
   * cookies, and the caller treats a login page as "logged out" and stops
   * rather than logging in from several tabs at once.
   */
  async readerPage(courierAccountId: string | null = null): Promise<Page> {
    const ctx = await this.ensureContext(courierAccountId);
    return ctx.newPage();
  }

  /**
   * Throw away this account's browser context (cookies stay in the saved
   * state file) so a long-lived reader does not grow without bound. The
   * next tab opens a fresh one; the browser process is kept.
   */
  async recycleContext(courierAccountId: string | null = null): Promise<void> {
    const ctx = this.contexts.get(courierAccountId ?? '');
    this.contexts.delete(courierAccountId ?? '');
    await ctx?.close().catch(() => undefined);
  }

  private async ensureContext(courierAccountId: string | null): Promise<BrowserContext> {
    // Cached PER ACCOUNT: a context carries the cookies that say which
    // company you are signed in as, so sharing one across accounts would
    // read the wrong company's wallet.
    const cached = this.contexts.get(courierAccountId ?? '');
    if (cached !== undefined) return cached;

    // Imported lazily so this file can be compiled and unit-tested
    // anywhere; Chromium is only required in the process that actually
    // drives a browser, which is never the API.
    const { chromium } = await import('playwright');
    await mkdir(STATE_DIR, { recursive: true });

    try {
      this.browser = await chromium.launch({ headless: true });
    } catch (err) {
      // Playwright's own message for a missing binary is a wall of text
      // about executables and download commands, and it is the FIRST
      // thing anyone starting this worker will hit. Translate it once.
      const message = err instanceof Error ? err.message : String(err);
      if (
        /executable doesn't exist|Please run the following command|browserType\.launch/i.test(
          message,
        )
      ) {
        throw new PortalBrowserMissingError(message.split('\n')[0] ?? message);
      }
      throw err;
    }
    let storageState: string | undefined;
    try {
      const { access } = await import('node:fs/promises');
      await access(this.statePath(courierAccountId));
      storageState = this.statePath(courierAccountId);
    } catch {
      storageState = undefined; // first run
    }

    const context = await this.browser.newContext({
      // No UA override on purpose — see the class doc.
      ...(storageState === undefined ? {} : { storageState }),
      locale: 'en-IN',
      timezoneId: 'Asia/Kolkata',
    });
    context.setDefaultTimeout(30_000);
    this.contexts.set(courierAccountId ?? '', context);
    return context;
  }

  /**
   * Is this the login page? Checked by URL and by a password field
   * rather than by a copy string, because copy changes and a missed
   * login page means every subsequent selector fails confusingly.
   */
  /**
   * Are we looking at a login surface?
   *
   * ── THE URL IS THE ANSWER, AND IT IS ENOUGH ──────────────────────────
   * Both of their login surfaces say so in the address: `/v2/login` on
   * the app, and `ucp-auth.delhivery.com` for the password. Nothing else
   * is needed, and everything else that WAS here caused a bug.
   *
   * It used to also return true for any "Continue" button on the page.
   * That was reasoning about the login page's own first step — email,
   * then Continue, no password field — but it is a fact about a BUTTON,
   * and their signed-in dashboard has one too. So a perfectly good
   * session read as logged-out, `login()` ran, `/v2/login` bounced
   * straight back to `/home` because we were already authenticated, and
   * the flow then waited thirty seconds for a password step that could
   * never come.
   *
   * That failed six times over seven hours before the error message was
   * good enough to say where it had ended — on `/home`, which is the
   * whole diagnosis in one word.
   *
   * The password check stays: it costs nothing and catches an auth page
   * served from a URL we do not recognise.
   */
  /**
   * The password never appeared. Is that a failure?
   *
   * Named and separated because it is a DECISION with three answers,
   * and it used to be one implicit answer: throw. That was wrong in the
   * commonest case — see the long note at the call site — and the shape
   * of the mistake was asserting that a STEP happened rather than
   * asking whether the OUTCOME had been reached.
   *
   * Its own method so it can be tested against a URL and three element
   * counts, rather than by faking enough of Playwright to walk the
   * whole login script. That fake is a losing game: every branch of the
   * flow needs another method stubbed, and the test ends up pinning the
   * mock rather than the logic.
   */
  private async verdictOnMissingPassword(
    page: Page,
  ): Promise<'SIGNED_IN' | 'OTP' | 'CAPTCHA' | 'NOT_SIGNED_IN'> {
    // A challenge FIRST: a captcha page carries no password field and no
    // login form either, so asking "are we signed in" of it would answer
    // yes and walk on into a session that does not exist.
    const challenge = await this.detectChallenge(page);
    if (challenge !== null) return challenge;
    // Being anywhere on the portal that is not a login or auth surface
    // IS signed in — the same test that decided to come here at all.
    return (await this.looksLikeLogin(page)) ? 'NOT_SIGNED_IN' : 'SIGNED_IN';
  }

  private async looksLikeLogin(page: Page): Promise<boolean> {
    if (/login|signin|ucp-auth/i.test(page.url())) return true;
    return (await page.locator('input[type="password"]').count()) > 0;
  }

  private async login(page: Page, courierAccountId: string | null): Promise<void> {
    // The ACCOUNT'S OWN login. Several Delhivery accounts means several
    // companies on their panel, each with its own credential and its own
    // wallet (CACC-1). `resolveCredential` falls back to the default
    // account when no id is supplied, which is what a single-account
    // deployment has been doing implicitly all along.
    const creds = await this.credentials.resolveCredential(
      'delhivery',
      CredentialEnvironment.PRODUCTION,
      courierAccountId,
      // CUR-1 + the attribution work: the audit row names the job.
      courierActor.runner(JOB, 'portal-login'),
    );
    const username = creds['portalUsername'] ?? '';
    const password = creds['portalPassword'] ?? '';
    if (username === '' || password === '') {
      // Names what is there and what is needed, because "not provisioned"
      // on its own sends someone looking in the environment — which is
      // the one place these must never be.
      throw new PortalCredentialsMissingError(Object.keys(creds));
    }

    const company = creds['portalCompany'] ?? '';

    /*
      ── NOTHING PAST HERE MAY CARRY A CREDENTIAL VALUE OUT ────────

      Every failure below travels: the wallet sync, the invoice check,
      the billing probe, the canary and the dispatcher all turn it into
      `err.message` and put that into a `system_issues` row, an
      `audit_logs` row and the /cost-sync page. `audit_logs` is
      append-only (MUST NOT #3), so a value that reaches it cannot be
      erased — the credential has to be rotated instead, which is what
      the `portalCompany` leak of 29 September 2026 cost.

      Scrubbed HERE, at the one place that holds the plaintext, rather
      than at the forty-odd places that read `err.message`. Those cannot
      each be remembered, and the forty-first would reopen the hole. The
      error OBJECT is handed back, so `instanceof PortalChallengeError`
      still decides whether the queue freezes.
    */
    const redact = makeCredentialRedactor(creds);
    try {
      await this.signIn(page, { username, password, company });
    } catch (err) {
      throw redactCredentialsInError(err, redact);
    }
  }

  /**
   * The sign-in itself, with the decrypted values in hand.
   *
   * Its own method so `login` can be nothing but the credential
   * boundary: a `return` or a `throw` added anywhere in here is inside
   * the redaction by construction, which is not true of a flow that
   * scrubs at each of its own exits.
   */
  private async signIn(
    page: Page,
    creds: { readonly username: string; readonly password: string; readonly company: string },
  ): Promise<void> {
    const { username, password, company } = creds;

    // ── THE REAL FLOW, VERIFIED AGAINST THE LIVE PAGE ────────────────
    // Every step below was checked on production on 2026-09-01; none of
    // it is inferred from their docs, which do not describe this at all.
    //
    //   1. /v2/login — EMAIL, then Continue
    //   2. a "Hang on - one more step!" modal appears (this account has
    //      never reset its password, and they nag every time). It is
    //      DISMISSED, never actioned: its button mails a reset link and
    //      would invalidate the password we hold.
    //   3. the SAME page then grows a Company control — and the email
    //      input is DISABLED with the address already in it, so it must
    //      NOT be re-filled. Trying to cost an hour: fill() times out on
    //      a disabled input and reads like a missing field.
    //   4. Company is a custom clickable DIV, not a <select>. It
    //      defaults to the FIRST company on the login, which here is
    //      "M S ENTERPRISE" — the wrong one. Choosing wrong reads
    //      another company's wallet, so this is a required credential.
    //   5. Continue hands off to ucp-auth.delhivery.com, a different
    //      origin, for the PASSWORD.
    await gotoPortal(page, `${PORTAL_ORIGIN}/v2/login`);
    /*
      Their login page bounces a signed-in session straight to the app.
      Belt to the braces above: if we are already authenticated there is
      nothing to log in to, and pressing on would wait out the password
      timeout for no reason.

      WAITING ON THE URL, not on a flat sleep. The bounce is client-side
      and its timing is theirs, so a fixed 2.5s is a bet: too short and
      we start typing into a page that is about to be replaced — which
      is precisely the failure this comment used to sit above. The wait
      RETURNS EARLY on the redirect, so the common case is faster than
      the sleep it replaces and the slow case is still caught.
    */
    await page
      .waitForURL((u) => !/\/v2\/login/.test(u.href), { timeout: 8_000 })
      .catch(() => undefined);
    if (!/\/v2\/login/.test(page.url())) {
      this.logger.log('Already signed in — the login page redirected us to the app');
      return;
    }

    const emailBox = page
      .locator('input[type="email"], input[name="username"], input[name="email"]')
      .first();
    await emailBox.waitFor({ state: 'visible', timeout: 30_000 });
    await this.submitEmailStep(page, emailBox, username);
    /*
      THEIR FLOW GOT SHORTER, AND THE OLD ONE STILL WORKS.

      Verified on 2026-09-06: email → Continue now lands DIRECTLY on
      ucp-auth.delhivery.com with the password field. There is no company
      step and no reset-password nag any more — the account has since
      been reduced to one company, and both of those were conditional on
      having more than one.

      So the middle steps are attempted only while we are still on their
      app origin. Running a company probe against the AUTH page is how a
      stray click lands somewhere with no password on it, and the symptom
      is a thirty-second wait for a field that was never coming.

      Waiting on the URL rather than on a fixed sleep, for the same
      reason: the old 4.5s was tuned to a flow with an extra hop in it.
    */
    await page.waitForURL(/ucp-auth\.delhivery\.com/, { timeout: 20_000 }).catch(() => undefined);

    if (!/ucp-auth\.delhivery\.com/.test(page.url())) {
      // Still on their app: the longer flow. Dismiss the nag, choose the
      // company, and Continue again.
      await page.waitForTimeout(2_500);
      await this.dismissResetPasswordModal(page);

      const chose = await this.chooseCompany(page, company);
      if (chose) {
        await page
          .getByRole('button', { name: /^continue$/i })
          .first()
          .click();
      }
      // THIS one IS a navigation — to the auth origin — and it is the
      // slowest step in the flow.
      await page.waitForURL(/ucp-auth\.delhivery\.com/, { timeout: 60_000 }).catch(() => undefined);
    }
    await page.waitForTimeout(2_000);

    // The password lives on the auth origin the Continue redirects to.
    //
    // `:visible` is load-bearing. That page carries TWO password inputs
    // and the first in DOM order is HIDDEN — a decoy, or an autofill
    // trap. Taking `.first()` grabs it and `fill()` times out against
    // something nobody can type into, which reads like a page that never
    // loaded.
    const passwordBox = page.locator('input[type="password"]:visible').first();
    try {
      await passwordBox.waitFor({ state: 'visible', timeout: 30_000 });
    } catch {
      /*
        SAY WHERE WE WERE.

        The bare timeout reads "waiting for input[type=password] to be
        visible" and nothing else, which is true and useless: the field
        is missing on the login page, on a Google OAuth screen, on a
        challenge page and on a blank one, and those need four different
        answers. Finding out which cost a probe against the live portal.
        The URL and the first line of the page make the next one
        self-diagnosing.
      */
      const where = page.url();

      /*
        ── ASK WHETHER WE ARE IN, NOT WHETHER THE STEPS HAPPENED ───────

        A missing password field is only a failure if we are still shut
        out. Their session re-establishes itself mid-flow: /home bounces
        to /v2/login (so the probe correctly decides to log in), and then
        somewhere around the email step the app recognises the stored
        session after all and lands us on /home — signed in, with no
        password ever asked for.

        This threw on that, fifteen nights running, saying their login
        flow had moved. It had not. The wallet sync kept working the
        whole time, which is the fact that gave it away: both jobs share
        one persisted `storageState`, so whichever runs first does the
        real login and the second arrives to a warm session — the exact
        condition this mishandled. A sweep that fails only when it is
        second in line is not a broken login.

        The lesson is the ATT-1 one, in a different subsystem: when a
        step does not happen, re-read the thing that would still be
        broken. Here that is "are we authenticated", and the URL answers
        it — being anywhere on the portal that is not a login or auth
        page IS the definition of signed in, and it is the same test
        `looksLikeLogin` uses to decide to come here at all.
      */
      const verdict = await this.verdictOnMissingPassword(page);
      if (verdict === 'SIGNED_IN') {
        this.logger.log(
          { url: where },
          'No password was asked for because the session was already live — signed in',
        );
        return;
      }
      if (verdict !== 'NOT_SIGNED_IN') {
        // A challenge INSTEAD of the password. Reported as the challenge
        // it is rather than as a missing field: the two need completely
        // different responses, and only one of them is a person going to
        // the portal to answer something.
        await this.freezeOnChallenge(verdict, page);
        throw new PortalChallengeError(verdict);
      }

      const body = (
        await page
          .locator('body')
          .innerText()
          .catch(() => '')
      )
        .replace(/\s+/g, ' ')
        .trim();
      // Their lock page sits on the login URL with no password box, so it
      // arrives here looking like a page that moved.
      if (saysSignInLocked(body)) throw new PortalLoginRejectedError('LOCKED');
      const seen = body.slice(0, 200);
      // What the FORM held, not just what it said. On 29 October 2026 the
      // page text alone ("Log in with Google or Email Continue") could not
      // tell an email the page never registered from a Continue it
      // ignored, and the next fix depends on which.
      const form = formatLoginForm(await readLoginForm(page));
      throw new Error(
        `The password step never appeared, and we are still not signed in. Ended on ${where} — ` +
          `page reads: "${seen}". Form: ${form}. Their login flow has moved, or this landed on ` +
          'a challenge rather than the password.',
      );
    }
    await passwordBox.fill(password);
    await page
      .getByRole('button', { name: /^log ?in$/i })
      .first()
      .click();
    // Back across the OIDC redirect to the app. Landing anywhere on
    // one.delhivery.com that is not the login page is success.
    await page
      .waitForURL((u) => /one\.delhivery\.com/.test(u.href) && !/\/v2\/login/.test(u.href), {
        timeout: 60_000,
      })
      .catch(() => undefined);
    await page.waitForTimeout(3_000);

    // A challenge AFTER credentials is the case that matters: it means
    // the password was right and something else is being asked.
    const challenge = await this.detectChallenge(page);
    if (challenge !== null) {
      await this.freezeOnChallenge(challenge, page);
      throw new PortalChallengeError(challenge);
    }

    if (await this.looksLikeLogin(page)) {
      // Still on login with no challenge: the credentials are wrong.
      // NOT retried — a second attempt with the same wrong password is
      // how an account gets locked.
      const text = await page
        .locator('body')
        .innerText()
        .catch(() => '');
      throw new PortalLoginRejectedError(saysSignInLocked(text) ? 'LOCKED' : 'WRONG_PASSWORD');
    }
  }

  /**
   * Email, then Continue — and make sure the page actually TOOK it.
   *
   * ── WHY ──────────────────────────────────────────────────────────────
   * On 29 October 2026 the run ended where it started: still on
   * /v2/login, now headed "Log in with Google or Email", with no password
   * step, no company step and no challenge. The click had landed and the
   * page did nothing with it, and the old flow could not notice — it
   * clicked once and then spent ninety seconds waiting for pages that
   * were never coming.
   *
   * So this checks for PROGRESS after the click and, if there is none,
   * submits once more the way a person would: the address typed key by
   * key (a framework input can ignore a programmatic `fill`), then
   * Enter. One retry, never a loop — and the email step is the only one
   * this applies to; nothing here re-submits a password, which is how an
   * account gets locked.
   *
   * NEVER while the reset-password prompt is up: that dialog's only
   * button mails a reset link and invalidates the password we hold, so
   * its appearance counts as progress and ends the retry.
   */
  private async submitEmailStep(page: Page, emailBox: Locator, username: string): Promise<void> {
    await emailBox.fill(username);
    if ((await emailBox.inputValue().catch(() => '')) !== username) {
      await emailBox.fill('');
      await emailBox.pressSequentially(username, { delay: 40 });
    }
    const proceed = page.getByRole('button', { name: /^continue$/i }).first();
    if (await proceed.isVisible().catch(() => false)) {
      await proceed.click();
    } else {
      await emailBox.press('Enter');
    }
    if (await this.emailStepAdvanced(page, emailBox, 20_000)) return;

    this.logger.warn('The email step did not move on after Continue; typing it once more');
    await emailBox.click().catch(() => undefined);
    await emailBox.fill('');
    await emailBox.pressSequentially(username, { delay: 60 });
    await emailBox.press('Enter');
    await this.emailStepAdvanced(page, emailBox, 20_000);
  }

  /**
   * Has the page moved past the email step? Any of: left /v2/login (the
   * auth origin or the app), a password field, the reset-password
   * prompt, or the email box going disabled — which is how the company
   * step begins (see `signIn`, step 3).
   */
  private async emailStepAdvanced(
    page: Page,
    emailBox: Locator,
    timeoutMs: number,
  ): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      if (!/\/v2\/login/.test(page.url())) return true;
      if ((await page.locator('input[type="password"]:visible').count()) > 0) return true;
      if (
        await page
          .getByText(/one more step/i)
          .first()
          .isVisible()
          .catch(() => false)
      ) {
        return true;
      }
      if (await emailBox.isDisabled().catch(() => true)) return true;
      if (Date.now() >= deadline) return false;
      await page.waitForTimeout(500);
    }
  }

  /**
   * "Hang on - one more step!" — Delhivery's nag to reset a password
   * that already works.
   *
   * CLOSED, never actioned. The button in it sends a reset link, and
   * following that would invalidate the credential we are holding: an
   * automation that reset its own password every night would lock
   * itself out on the second run. Absent on most logins, so its absence
   * is not an error.
   */
  private async dismissResetPasswordModal(page: Page): Promise<boolean> {
    const modal = page.getByText(/one more step/i).first();
    const present = await modal
      .waitFor({ state: 'visible', timeout: 6_000 })
      .then(() => true)
      .catch(() => false);
    if (!present) return false;

    this.logger.log('Portal showed the reset-password prompt; closing it without actioning');

    // ── HOW THIS HAS TO BE CLOSED ────────────────────────────────────
    // Verified against the live page on 2026-09-01. The X is a BARE
    // <svg>: no wrapping button, no aria-label, no role. So
    // getByRole('button', {name: /close/i}), [aria-label="Close"] and
    // Escape all find nothing, and the only <button> in the dialog is
    // "Reset Password" — the one control that must never be clicked,
    // because it mails a reset link and invalidates the password we are
    // holding.
    //
    // A synthetic dispatchEvent on the svg or its parent does NOT close
    // it either. A REAL Playwright click on the svg does. So the svg is
    // marked from the page and clicked properly.
    // The body below runs in the BROWSER. This package compiles without
    // the DOM lib, so it is passed as source rather than pulling `dom`
    // into the API's global types for one call.
    await page.evaluate(`(() => {
      var all = Array.prototype.slice.call(document.querySelectorAll('*'));
      var candidates = all.filter(function (n) {
        return (n.textContent || '').trim().indexOf('Hang on') === 0 && n.children.length === 0;
      });
      var heading = candidates[candidates.length - 1];
      if (!heading) return;
      var container = heading;
      for (var i = 0; i < 8 && container.parentElement; i++) {
        container = container.parentElement;
        if (container.querySelector('svg')) break;
      }
      var svg = container.querySelector('svg');
      if (svg) svg.setAttribute('data-sd-portal-close', '1');
    })()`);

    const closer = page.locator('[data-sd-portal-close]').first();
    if ((await closer.count()) > 0) {
      await closer.click({ force: true, timeout: 10_000 }).catch(() => undefined);
    }
    await modal.waitFor({ state: 'hidden', timeout: 10_000 }).catch(() => undefined);
    // The Company control is rendered after the modal goes; it is not
    // there the instant the overlay disappears.
    await page.waitForTimeout(3_500);
    return true;
  }

  /**
   * Pick the company, on the control they actually render.
   *
   * Not a <select> — a clickable DIV that sits after a "Company" label
   * and opens a list. So it is found by that relationship rather than by
   * a class name, because their classes are hashed (`css-mgm1g3`) and
   * change with every build.
   *
   * Returns false when there is no company step, which is a normal
   * single-company login and not an error.
   *
   * ── THE CONFIGURED VALUE IS NEVER PUT IN A MESSAGE ───────────────────
   * It used to be, by accident. `getByText(company)` is a locator built
   * out of a credential field, and Playwright's locator-timeout message
   * QUOTES the text it waited for — so on 29 September 2026, when the
   * owner typed their new portal password into `portalCompany` instead
   * of `portalPassword`, six nights of timeouts wrote that password into
   * `audit_logs` (append-only), into `system_issues.detail` and onto the
   * /cost-sync page, and the credential had to be rotated.
   *
   * The click still has to be built from the value — there is no other
   * way to pick an option — so the failure is CAUGHT and replaced. What
   * comes out names the FIELD and lists what the dropdown actually
   * offered, which is the fact a person can act on; the bare timeout
   * pointed at our automation instead of at the data and cost six days.
   */
  private async chooseCompany(page: Page, company: string): Promise<boolean> {
    // Marked from the page: the first pointer-cursor DIV under the
    // "Company" label's container.
    await page.evaluate(`(() => {
      var all = Array.prototype.slice.call(document.querySelectorAll('*'));
      var lbl = all.filter(function (n) {
        return (n.textContent || '').trim() === 'Company' && n.children.length === 0;
      })[0];
      if (!lbl) return;
      var p = lbl.parentElement;
      for (var i = 0; i < 4 && p; i++) {
        var cand = Array.prototype.slice.call(p.querySelectorAll('div')).filter(function (d) {
          var r = d.getBoundingClientRect();
          return getComputedStyle(d).cursor === 'pointer' && r.width > 150;
        })[0];
        if (cand) { cand.setAttribute('data-sd-company', '1'); return; }
        p = p.parentElement;
      }
    })()`);

    const control = page.locator('[data-sd-company]').first();
    if ((await control.count()) === 0) return false;

    if (company === '') {
      // A multi-company login with no company recorded would sign in as
      // whichever they default to — a different company's wallet.
      throw new Error(
        'This Delhivery login reaches more than one company, but no portalCompany is recorded. ' +
          'Add it on the account so the right wallet is read.',
      );
    }

    await control.click({ force: true });
    await page.waitForTimeout(1_500);
    if (await this.clickCompanyOption(page, company)) {
      await page.waitForTimeout(1_000);
      return true;
    }
    throw new PortalCompanyNotOfferedError(
      await this.companiesOffered(page),
      looksLikeCompanyName(company),
    );
  }

  /**
   * Click the open dropdown's entry for `company`, or report that there
   * was not one.
   *
   * Exact first: "MS EXPORTS" and "M S ENTERPRISE" both contain "MS".
   *
   * Every Playwright failure in here is swallowed into `false`, and that
   * is the point — its message quotes the locator, and the locator is
   * built from a credential field. The caller turns `false` into a
   * sentence that carries the field's NAME and the page's own options.
   */
  private async clickCompanyOption(page: Page, company: string): Promise<boolean> {
    for (const exact of [true, false]) {
      try {
        await page.getByText(company, { exact }).first().click({ timeout: 8_000 });
        return true;
      } catch {
        // Not offered under this matching, or not clickable. Nothing
        // from the thrown error is kept: see the method doc.
      }
    }
    return false;
  }

  /**
   * What the dropdown actually showed.
   *
   * The whole diagnosis, and it was missing: a bare selector timeout
   * says a locator did not resolve, which reads as our automation being
   * broken. "The dropdown showed: M S ENTERPRISE, MS EXPORTS" says, in
   * one line, that the page is fine and the credential is wrong.
   *
   * Their list is a stack of pointer-cursor DIVs with no role, no
   * `<option>` and hashed classes (the same reason `chooseCompany`
   * hunts for the control by its label), so the options are collected
   * by SHAPE: visible leaf nodes with short text that sit inside
   * something clickable. Over-collecting is fine — a person reading the
   * issue can tell a company name from a stray "Continue" — while
   * returning nothing would put us back where this started.
   *
   * These are the courier's own company names off their page, not
   * anything we hold, so they are safe to print.
   */
  private async companiesOffered(page: Page): Promise<readonly string[]> {
    const raw: unknown = await page
      .evaluate(
        `(() => {
      var out = [];
      var all = Array.prototype.slice.call(document.querySelectorAll('*'));
      for (var i = 0; i < all.length && out.length < 25; i++) {
        var n = all[i];
        if (n.children.length !== 0) continue;
        var t = (n.textContent || '').replace(/\\s+/g, ' ').trim();
        if (t === '' || t.length > 80) continue;
        var r = n.getBoundingClientRect();
        if (r.width < 40 || r.height < 8) continue;
        var clickable = false;
        var p = n;
        for (var d = 0; d < 4 && p; d++) {
          if (getComputedStyle(p).cursor === 'pointer') { clickable = true; break; }
          p = p.parentElement;
        }
        if (!clickable) continue;
        if (out.indexOf(t) === -1) out.push(t);
      }
      return out;
    })()`,
      )
      .catch(() => [] as unknown);

    if (!Array.isArray(raw)) return [];
    // The control's own label and the button next to it are not options.
    const noise = /^(company|continue|log ?in|sign ?in|select)$/i;
    return raw
      .filter((v): v is string => typeof v === 'string')
      .filter((v) => !noise.test(v))
      .slice(0, 10);
  }

  /**
   * Look for an OTP or captcha. Detection is deliberately broad: a false
   * positive freezes the queue and asks a human, which is cheap. A false
   * negative means we keep hammering a challenge, which is not.
   */
  private async detectChallenge(page: Page): Promise<'OTP' | 'CAPTCHA' | null> {
    const captcha = await page
      .locator('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], .g-recaptcha, [data-sitekey]')
      .count();
    if (captcha > 0) return 'CAPTCHA';

    const otp = await page
      .locator('input[autocomplete="one-time-code"], input[name*="otp" i], input[id*="otp" i]')
      .count();
    if (otp > 0) return 'OTP';

    return null;
  }

  /**
   * Pause the channel and tell a human. Nothing is retried.
   *
   * The pause is `pausedUntil`, NOT `writeMode` — health must never
   * overwrite the operator's intent, so resuming restores whatever they
   * had chosen rather than a mode this code guessed.
   */
  private async freezeOnChallenge(
    challenge: 'OTP' | 'CAPTCHA' | 'UNKNOWN',
    page: Page,
  ): Promise<void> {
    // A new challenge: the next good sign-in must close THIS row too.
    this.challengeCleared = false;
    let artifactPath: string | null = null;
    try {
      artifactPath = join(STATE_DIR, `challenge-${challenge}-${Date.now()}.png`);
      await page.screenshot({ path: artifactPath });
    } catch {
      artifactPath = null; // a screenshot failing must not mask the freeze
    }

    // Long enough that nobody has to remember to stop it; a human
    // resumes deliberately once they have logged in by hand.
    await this.settings.pause({
      until: new Date(Date.now() + 24 * 3_600_000),
      reason: `Portal presented a ${challenge} challenge — a human must sign in`,
    });

    await this.prisma.client.courierPortalRun.create({
      data: {
        kind: 'login',
        mode: (await this.settings.get()).portalMode,
        outcome: 'CHALLENGE',
        detail: `${challenge} challenge at ${page.url()}`,
        artifactPath,
      },
    });

    await this.audit.log({
      actorType: ActorType.SYSTEM,
      action: 'courier.portal.challenge_frozen',
      entityType: 'courier',
      entityId: null,
      severity: 'CRITICAL',
      metadata: { courierCode: 'delhivery', challenge, url: page.url(), artifactPath },
    });

    // The email below goes to one address somebody may not be watching.
    // This is the same fact on the board every admin already looks at,
    // and it is the one failure here that CANNOT clear itself: the
    // portal is paused for 24 hours until a person signs in by hand.
    await this.issues.raise({
      kind: SystemIssueKind.COURIER_PORTAL_CHALLENGE,
      severity: SystemIssueSeverity.HIGH,
      title: `Delhivery portal is asking for a ${challenge} — sign in by hand`,
      detail:
        `The portal presented a ${challenge} challenge at ${page.url()}, which a browser ` +
        'cannot answer. Automatic sign-in is PAUSED for 24 hours.\n\n' +
        'While paused, courier costs stop being imported, so the P&L keeps reporting ' +
        'delivered orders as uncosted. Sign in to the Delhivery portal manually to clear the ' +
        'challenge, then resume the portal from the Delhivery page.' +
        (artifactPath === null ? '' : `\n\nScreenshot: ${artifactPath}`),
      source: 'PortalSessionService',
      dedupeKey: 'portal:challenge',
      metadata: { challenge, url: page.url(), artifactPath },
    });

    const to = await this.settings.alertEmailForPortal();
    if (to !== '') {
      try {
        await this.email.enqueue({
          templateCode: 'ops.courier_portal_challenge.email',
          recipient: { type: NotificationRecipientType.STAFF, email: to },
          triggerEvent: 'courier.portal.challenge_frozen',
          variables: { challenge, url: page.url() },
        });
      } catch (err) {
        this.logger.error(
          { err: err instanceof Error ? err.message : String(err) },
          'Could not send the portal challenge alert; the CRITICAL audit row stands',
        );
      }
    }

    this.logger.error(
      { challenge, url: page.url() },
      'Portal challenge — queue frozen, human required, nothing will be retried',
    );
  }

  /** Release the browser. Called on shutdown. */
  async close(): Promise<void> {
    try {
      // Every account's context, each saved to its OWN state file.
      for (const [key, ctx] of this.contexts) {
        await ctx.storageState({ path: this.statePath(key === '' ? null : key) });
        await ctx.close();
      }
      this.contexts.clear();
      if (this.browser !== null) await this.browser.close();
    } finally {
      this.contexts.clear();
      this.browser = null;
    }
  }
}

/** One control on the login form, as `readLoginForm` saw it. NEVER a value. */
export interface LoginFormControl {
  readonly kind: 'input' | 'button' | 'frame';
  readonly label: string;
  readonly filled?: boolean;
  readonly disabled?: boolean;
}

/**
 * What the login form holds: its visible inputs and buttons, and the
 * hosts of any frames (a captcha or a Google sign-in renders in one).
 *
 * An input is reported as filled or empty, never by its value — the
 * email box holds the portal username, and anything in this string ends
 * up in `audit_logs`, which is append-only (see `login`). The redactor
 * there is the second line, not the first.
 *
 * Runs in the BROWSER, passed as source for the same reason as the
 * reset-password closer: this package compiles without the DOM lib.
 */
export async function readLoginForm(page: Page): Promise<readonly LoginFormControl[]> {
  const raw = await page
    .evaluate(
      `(() => {
        function shown(n) { return !!(n.offsetWidth || n.offsetHeight || n.getClientRects().length); }
        var out = [];
        Array.prototype.slice.call(document.querySelectorAll('input')).filter(shown).forEach(function (i) {
          if (i.type === 'hidden') return;
          out.push({ kind: 'input', label: (i.type || 'text') + (i.name ? ' name=' + i.name : '') +
            (i.placeholder ? ' "' + i.placeholder.slice(0, 40) + '"' : ''),
            filled: (i.value || '').length > 0, disabled: !!i.disabled });
        });
        Array.prototype.slice.call(document.querySelectorAll('button, [role="button"]')).filter(shown).forEach(function (b) {
          var t = (b.innerText || b.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim().slice(0, 40);
          if (t) out.push({ kind: 'button', label: t, disabled: !!b.disabled || b.getAttribute('aria-disabled') === 'true' });
        });
        Array.prototype.slice.call(document.querySelectorAll('iframe')).forEach(function (f) {
          try { out.push({ kind: 'frame', label: new URL(f.src).host }); } catch (e) {}
        });
        return out;
      })()`,
    )
    .catch(() => []);
  return Array.isArray(raw) ? (raw as LoginFormControl[]) : [];
}

/** The form in one line for an error message. Pure, so it is tested without a browser. */
export function formatLoginForm(controls: readonly LoginFormControl[]): string {
  if (controls.length === 0) return 'nothing readable';
  return controls
    .slice(0, 12)
    .map((c) => {
      const state = [
        c.filled === undefined ? null : c.filled ? 'filled' : 'empty',
        c.disabled === true ? 'disabled' : null,
      ].filter((s) => s !== null);
      return `${c.kind} ${c.label}${state.length > 0 ? ` (${state.join(', ')})` : ''}`;
    })
    .join('; ');
}

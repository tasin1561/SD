import { Injectable, NotFoundException } from '@nestjs/common';
import {
  ActorType,
  Currency,
  Prisma,
  TopupRequestStatus,
  WalletEntryDirection,
  WithdrawalRequestStatus,
} from '@skydrop/db';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { SettingsResolverService } from '../../settings/services/settings-resolver.service';
import { AuditLogService } from '../../auth-common/services/audit-log.service';
import { WalletService } from '../../seller-wallet/services/wallet.service';

const ZERO = new Prisma.Decimal(0);
const MIN_BALANCE_KEY = 'wallet.minimum_balance_inr';

/**
 * The wallet settings that decide how this seller's money behaves.
 *
 * Shown on their wallet page RESOLVED — the value actually in force,
 * whether it came from their own override or the system default (SET-1)
 * — because an operator asking "why was that refused" needs the number
 * being applied, not the two places it might have come from.
 *
 * Read-only here. They are edited where they are owned: globally at
 * /settings, per seller on the seller's own detail page.
 */
const WALLET_SETTINGS = [
  [
    'wallet.minimum_balance_inr',
    'Minimum balance',
    'Must stay in the wallet — our only security against an unpaid delivery fee.',
  ],
  [
    'wallet.withdrawal_min_threshold_inr',
    'Smallest withdrawal',
    'A request below this is refused.',
  ],
  ['wallet.withdrawal_max_per_day', 'Withdrawals per day', 'How OFTEN, never how much.'],
  ['wallet.withdrawal_max_per_month', 'Withdrawals per month', 'Rolling 30 days.'],
  [
    'wallet.withdrawal_sla_hours',
    'Withdrawal SLA (hours)',
    'What we promise once a request is raised.',
  ],
  ['wallet.auto_withdraw_enabled', 'Auto withdrawal', 'Raises a request for them on a schedule.'],
  [
    'wallet.auto_withdraw_hour_local',
    'Auto withdrawal hour',
    "In the SELLER's timezone, not ours.",
  ],
  [
    'wallet.auto_reject_unpayable_withdrawals',
    'Auto-reject unpayable withdrawals',
    'A pending request the balance no longer covers is rejected for them.',
  ],
  ['wallet.accrual_timing_tier', 'COD credit timing', 'INSTANT, or T+N days after delivery.'],
  ['wallet.accrual_delay_days', 'Credit delay (days)', 'The N in T+N.'],
  [
    'wallet.cod_credit_mode',
    'COD credited on',
    'SETTLEMENT when the courier pays us, or INSTANT_PAY at delivery.',
  ],
  [
    'wallet.instant_pay_fee_percent',
    'Instant-pay fee %',
    'On the post-GST amount, only on Instant Pay credits — on top of the COD fee.',
  ],
  [
    'wallet.cod_gst_percent',
    'GST withheld on COD %',
    'Extracted from a tax-inclusive price, never added on top.',
  ],
  [
    'wallet.cod_collection_fee_percent',
    'COD collection fee %',
    'On the post-GST amount of every COD credit, either mode. 0 = off.',
  ],
  ['wallet.courier_fee_deduction_timing', 'Courier fee charged', 'AT_AWB or AT_DELIVERY.'],
  [
    'wallet.inbound_freight_mode',
    'Inbound freight terms',
    'PAY_NOW, or PAY_LATER amortised as stock sells.',
  ],
  ['wallet.inbound_freight_service_charge_percent', 'Pay-later service charge %', ''],
] as const;

export interface SellerWalletRow {
  readonly sellerId: string;
  readonly companyName: string;
  readonly email: string;
  readonly status: string;
  readonly balanceInr: string;
  /** Asked for and not yet paid. Already inside `balanceInr`. */
  readonly pendingWithdrawalInr: string;
  /** Claimed and not yet verified. NOT inside `balanceInr`. */
  readonly pendingTopupInr: string;
  readonly updatedAt: Date | null;
  /**
   * WHAT last moved this wallet, not only when.
   *
   * A date says a wallet changed; the direction says whether they were
   * credited for a delivery or charged for a return, which is read very
   * differently by anyone chasing a balance. Null when nothing has ever
   * moved — which is not the same as a movement we failed to read.
   */
  readonly lastMovementDirection: string | null;
  readonly lastMovementAt: Date | null;
}

export interface SellerWalletTotals {
  /**
   * What we owe, and what is owed to us — kept apart on purpose.
   *
   * Netting them produces one number that is true of nobody: a seller
   * ₹50,000 in credit and another ₹50,000 in debt are not a business
   * with nothing outstanding. One is money we must be able to pay on
   * demand; the other is money we may never see.
   */
  readonly owedToSellersInr: string;
  readonly owedBySellersInr: string;
  readonly netInr: string;
  /** Of what we owe, how much has already been asked for. */
  readonly pendingWithdrawalInr: string;
  /** Claimed but unverified — not in any balance yet. */
  readonly pendingTopupInr: string;
  readonly sellersInCredit: number;
  readonly sellersInDebt: number;
}

/**
 * Every seller's wallet, from our side of it.
 *
 * Read-only by construction: this module has no writer, and money moves
 * only through the paths that already own it (WAL-1). A page that both
 * reports balances and adjusts them is one where a mis-click looks like
 * a report.
 */
@Injectable()
export class AdminSellerWalletService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsResolverService,
    private readonly wallet: WalletService,
    private readonly audit: AuditLogService,
  ) {}

  async overview(): Promise<{ totals: SellerWalletTotals; rows: SellerWalletRow[] }> {
    // Driven from SELLERS, not from balance rows.
    //
    // A balance row is only written once money has moved, so listing
    // balances hid every seller who has not transacted yet — which, on a
    // young system, is all of them. The page then said "No seller
    // wallets yet" while three approved sellers existed, and an admin
    // looking for one of them reasonably concludes the wallet is broken
    // or the seller is missing.
    //
    // A seller with no movement does not have "no wallet". They have an
    // empty one, and that is a different sentence.
    const sellers = await this.prisma.client.seller.findMany({
      // Test clients are left off the list (2026-12-30); reconcile below
      // still checks every wallet.
      where: { deletedAt: null, isTest: false },
      select: {
        id: true,
        companyName: true,
        email: true,
        status: true,
        createdAt: true,
        // The cached balance rather than a balance call per seller: one
        // query for the whole estate instead of N, and it is the same
        // number the seller is shown (WAL-7 keeps it in step).
        walletBalances: {
          where: { currency: Currency.INR },
          select: { balance: true, updatedAt: true },
          take: 1,
        },
      },
    });

    // The cached balance, which `applyEntry` now writes inside the same
    // transaction as the entry — so it cannot lag, and there is no
    // caller left who could forget to refresh it.
    //
    // The previous attempt here derived the balance with
    // `groupBy({ _max: { id: true } })`, which Postgres refuses outright:
    // there is no max() aggregate for uuid. Prisma's types allow it, the
    // unit tests mock Prisma, and no e2e covers this page — so nothing
    // could catch it before the page 500'd. A mocked client has no
    // database to refuse a query.
    //
    // A seller with no row at all still falls back, because rows written
    // before this change do not exist and a missing row must never
    // render as a real ₹0.00.
    const cached = await this.prisma.client.sellerWalletBalance.findMany({
      where: { currency: Currency.INR, sellerId: { in: sellers.map((x) => x.id) } },
      select: { sellerId: true, balance: true, updatedAt: true },
    });
    const cachedBy = new Map(cached.map((c) => [c.sellerId, c]));

    const missing = sellers.filter((x) => !cachedBy.has(x.id));
    const legacy = new Map<string, { balance: Prisma.Decimal; updatedAt: Date }>();
    for (const x of missing) {
      const last = await this.prisma.client.sellerWalletEntry.findFirst({
        where: { sellerId: x.id, currency: Currency.INR },
        // uuidv7 ids are monotonic and, unlike createdAt, distinct
        // within one transaction (WAL-7).
        orderBy: { id: 'desc' },
        select: { runningBalanceAfter: true, createdAt: true },
      });
      if (last) legacy.set(x.id, { balance: last.runningBalanceAfter, updatedAt: last.createdAt });
    }

    const balances = sellers.map((x) => {
      const held = cachedBy.get(x.id) ?? legacy.get(x.id);
      return {
        sellerId: x.id,
        // Nothing has moved, which is a balance of zero — not an absence.
        balance: held?.balance ?? ZERO,
        // Falls back to when the seller was created, so the column reads
        // as "nothing since then" rather than as a blank.
        updatedAt: held?.updatedAt ?? x.createdAt,
        seller: { companyName: x.companyName, email: x.email, status: x.status },
      };
    });

    /*
      The LAST thing that happened to each wallet, in one query.

      A date on its own says a wallet moved and not what moved it, which
      is the difference between "they were credited for a delivery" and
      "we took a return fee off them" — read very differently by anyone
      chasing a balance. DISTINCT ON is the one-query form: the
      alternative is a lookup per seller, which is fine at three sellers
      and is the query that quietly gets slower every month.

      Raw because Prisma has no DISTINCT ON. The ORDER BY must lead with
      the same column as DISTINCT ON or Postgres refuses; `id DESC`
      breaks the tie because ids are uuidv7 and therefore monotonic,
      while `created_at` is fixed per transaction and shared by entries
      written together (WAL-7).
    */
    const lastMovements = await this.prisma.client.$queryRaw<
      Array<{ seller_id: string; direction: string; created_at: Date }>
    >`
      SELECT DISTINCT ON (seller_id) seller_id, direction::text AS direction, created_at
      FROM seller_wallet_entries
      WHERE currency = 'inr'
      ORDER BY seller_id, id DESC
    `;
    /*
      Back to the ENUM value, not the column value.

      `direction::text` yields what Postgres stores — `order_charges` —
      while every consumer switches on the Prisma name, `ORDER_CHARGES`.
      Those switches are exhaustive and THROW on an unrecognised value
      (F2 discipline), so handing over the raw column took the whole
      seller-wallets page down with "Unhandled WalletEntryDirection".

      Checked against the enum rather than merely upper-cased: the
      @map convention makes the transform right today, and a future
      value that breaks it should arrive as an unlabelled row instead of
      a blank page.
    */
    const known = new Set<string>(Object.values(WalletEntryDirection));
    const lastByseller = new Map(
      lastMovements.map((m) => {
        const asEnum = m.direction.toUpperCase();
        return [
          m.seller_id,
          { direction: known.has(asEnum) ? asEnum : null, at: m.created_at },
        ] as const;
      }),
    );

    const [withdrawals, topups] = await Promise.all([
      this.prisma.client.withdrawalRequest.groupBy({
        by: ['sellerId'],
        where: { status: WithdrawalRequestStatus.PENDING },
        _sum: { amountRequested: true },
      }),
      this.prisma.client.walletTopupRequest.groupBy({
        by: ['sellerId'],
        where: { status: TopupRequestStatus.PENDING },
        _sum: { amount: true },
      }),
    ]);
    const pendingOut = new Map(
      withdrawals.map((w) => [w.sellerId, w._sum.amountRequested ?? ZERO]),
    );
    const pendingIn = new Map(topups.map((t) => [t.sellerId, t._sum.amount ?? ZERO]));

    let owedTo = ZERO;
    let owedBy = ZERO;
    let inCredit = 0;
    let inDebt = 0;
    const rows: SellerWalletRow[] = balances.map((b) => {
      if (b.balance.gt(0)) {
        owedTo = owedTo.add(b.balance);
        inCredit += 1;
      } else if (b.balance.lt(0)) {
        // Held as a POSITIVE figure: "they owe us 3,000" reads better
        // than "minus 3,000 of what we owe".
        owedBy = owedBy.add(b.balance.abs());
        inDebt += 1;
      }
      return {
        sellerId: b.sellerId,
        companyName: b.seller.companyName,
        email: b.seller.email,
        status: b.seller.status,
        balanceInr: b.balance.toFixed(2),
        pendingWithdrawalInr: (pendingOut.get(b.sellerId) ?? ZERO).toFixed(2),
        pendingTopupInr: (pendingIn.get(b.sellerId) ?? ZERO).toFixed(2),
        updatedAt: b.updatedAt,
        // Null for a wallet nothing has ever touched — which is not the
        // same as one whose last movement we failed to read.
        lastMovementDirection: lastByseller.get(b.sellerId)?.direction ?? null,
        lastMovementAt: lastByseller.get(b.sellerId)?.at ?? null,
      };
    });
    rows.sort((a, b) => Number(a.balanceInr) - Number(b.balanceInr));

    const totalOut = withdrawals.reduce((s, w) => s.add(w._sum.amountRequested ?? ZERO), ZERO);
    const totalIn = topups.reduce((s, t) => s.add(t._sum.amount ?? ZERO), ZERO);

    return {
      totals: {
        owedToSellersInr: owedTo.toFixed(2),
        owedBySellersInr: owedBy.toFixed(2),
        netInr: owedTo.sub(owedBy).toFixed(2),
        pendingWithdrawalInr: totalOut.toFixed(2),
        pendingTopupInr: totalIn.toFixed(2),
        sellersInCredit: inCredit,
        sellersInDebt: inDebt,
      },
      rows,
    };
  }

  /**
   * One seller's wallet in full — the same view they have, minus the
   * two buttons that move money.
   */
  async detail(sellerId: string): Promise<{
    seller: { id: string; companyName: string; email: string; status: string };
    balanceInr: string;
    /** Balance minus the floor this account must leave behind. */
    withdrawableInr: string;
    minimumBalanceInr: string;
    pendingWithdrawalInr: string;
    pendingTopupInr: string;
    settings: Array<{
      key: string;
      label: string;
      hint: string;
      value: string;
      /** SELLER_OVERRIDE or SYSTEM_DEFAULT — which one is in force. */
      source: string;
    }>;
  }> {
    const seller = await this.prisma.client.seller.findFirst({
      where: { id: sellerId, deletedAt: null },
      select: { id: true, companyName: true, email: true, status: true },
    });
    if (seller === null) {
      throw new NotFoundException({ code: 'SELLER_NOT_FOUND', message: 'Client not found' });
    }

    // Same reasoning as the list: the ledger is authoritative, the cache
    // table is only as fresh as whichever path last remembered to
    // refresh it.
    const last = await this.prisma.client.sellerWalletEntry.findFirst({
      where: { sellerId, currency: Currency.INR },
      // uuidv7 ids are monotonic and, unlike createdAt, distinct within
      // one transaction — so this is the last entry, not merely one of
      // the last (WAL-7).
      orderBy: { id: 'desc' },
      select: { runningBalanceAfter: true },
    });
    const balance = last?.runningBalanceAfter ?? ZERO;

    const floor = await this.settings.resolve(sellerId, MIN_BALANCE_KEY);
    const min = new Prisma.Decimal(String(floor.value ?? 0));
    const available = balance.minus(min);

    const [out, incoming] = await Promise.all([
      this.prisma.client.withdrawalRequest.aggregate({
        where: { sellerId, status: WithdrawalRequestStatus.PENDING },
        _sum: { amountRequested: true },
      }),
      this.prisma.client.walletTopupRequest.aggregate({
        where: { sellerId, status: TopupRequestStatus.PENDING },
        _sum: { amount: true },
      }),
    ]);

    const settings = await Promise.all(
      WALLET_SETTINGS.map(async ([key, label, hint]) => {
        try {
          const r = await this.settings.resolve(sellerId, key);
          return { key, label, hint, value: String(r.value ?? ''), source: String(r.source) };
        } catch {
          // A key that cannot be resolved is reported as unknown rather
          // than defaulted: showing a number we did not read is how an
          // operator ends up explaining the wrong rule to a seller.
          return { key, label, hint, value: '—', source: 'UNRESOLVED' };
        }
      }),
    );

    return {
      seller,
      settings,
      balanceInr: balance.toFixed(2),
      withdrawableInr: (available.isNegative() ? ZERO : available).toFixed(2),
      minimumBalanceInr: min.toFixed(2),
      pendingWithdrawalInr: (out._sum.amountRequested ?? ZERO).toFixed(2),
      pendingTopupInr: (incoming._sum.amount ?? ZERO).toFixed(2),
    };
  }

  /**
   * Re-check every wallet against its own ledger, and repair the cache.
   *
   * Worth being precise about what this is FOR, because "refresh the
   * cache" is no longer the interesting question: `applyEntry` writes
   * the cached balance inside the same transaction as the entry, so it
   * cannot drift going forward. A button that only refreshed it would
   * do nothing on a healthy system and, worse, would imply the cache is
   * something an operator has to keep an eye on.
   *
   * What it actually answers is DOES THE LEDGER STILL ADD UP: it
   * compares the O(1) running balance every read relies on against the
   * full sum of the entries it was built from. Those can only disagree
   * if something wrote history it should not have, which is the failure
   * nobody would otherwise notice.
   *
   * The repair half still earns its place — rows written before the
   * cache became transactional do not exist, and this is what fills
   * them.
   *
   * Read-and-repair only. It never writes a wallet ENTRY, so it cannot
   * move money: a mismatch is REPORTED, never silently corrected. The
   * ledger is append-only, and quietly rewriting a cached number to
   * match a total we do not trust would destroy the evidence that
   * something is wrong.
   */
  async reconcile(): Promise<{
    checked: number;
    repaired: number;
    drifted: Array<{
      sellerId: string;
      companyName: string;
      currency: string;
      running: string;
      summed: string;
    }>;
  }> {
    const sellers = await this.prisma.client.seller.findMany({
      where: { deletedAt: null },
      select: { id: true, companyName: true },
    });

    let checked = 0;
    let repaired = 0;
    const drifted: Array<{
      sellerId: string;
      companyName: string;
      currency: string;
      running: string;
      summed: string;
    }> = [];

    for (const seller of sellers) {
      for (const currency of [Currency.INR, Currency.BDT]) {
        const last = await this.prisma.client.sellerWalletEntry.findFirst({
          where: { sellerId: seller.id, currency },
          orderBy: { id: 'desc' },
          select: { id: true, runningBalanceAfter: true },
        });
        // No entries: nothing to verify and nothing to cache.
        if (!last) continue;
        checked += 1;

        const verdict = await this.wallet.verifyBalance(seller.id, currency);
        if (!verdict.agrees) {
          drifted.push({
            sellerId: seller.id,
            companyName: seller.companyName,
            currency,
            running: verdict.running.toFixed(2),
            summed: verdict.summed.toFixed(2),
          });
        }

        const cached = await this.prisma.client.sellerWalletBalance.findUnique({
          where: { sellerId_currency: { sellerId: seller.id, currency } },
          select: { lastEntryId: true, balance: true },
        });
        const stale =
          !cached ||
          cached.lastEntryId !== last.id ||
          !cached.balance.equals(last.runningBalanceAfter);
        if (stale) {
          await this.prisma.client.sellerWalletBalance.upsert({
            where: { sellerId_currency: { sellerId: seller.id, currency } },
            create: {
              sellerId: seller.id,
              currency,
              balance: last.runningBalanceAfter,
              lastEntryId: last.id,
            },
            update: { balance: last.runningBalanceAfter, lastEntryId: last.id },
          });
          repaired += 1;
        }
      }
    }

    await this.audit.log({
      actorType: ActorType.STAFF,
      actorId: null,
      action: 'staff.seller_wallets.reconciled',
      entityType: 'seller_wallet',
      entityId: null,
      // A ledger that does not add up is the most serious thing this
      // system can discover about itself.
      severity: drifted.length > 0 ? 'CRITICAL' : 'LOW',
      metadata: { checked, repaired, driftedCount: drifted.length, drifted },
    });

    return { checked, repaired, drifted };
  }
}

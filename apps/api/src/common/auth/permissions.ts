/**
 * The permission catalogue — the closed set of things a staff member can
 * be allowed to do.
 *
 * ── WHY THIS IS CODE AND ROLES ARE DATA ──────────────────────────────
 * A permission is referenced by a line of code: an endpoint either
 * declares `orders.override` or it does not, and no runtime edit can
 * change that. So the list of permissions lives here, in the repo,
 * reviewed like any other code.
 *
 * A ROLE is nothing but a named bundle of these keys, and that is
 * data — `staff_roles` + `staff_role_permissions`, created, edited and
 * deleted by an admin with no deploy. That split is what makes "invent
 * a Manager role and tick what it may do" possible WITHOUT making the
 * codebase's guarantees unverifiable.
 *
 * The alternative — code checking role NAMES that an admin can create
 * and delete — was rejected deliberately. Twelve invariants in
 * CLAUDE.md name a specific role (WMS-6 manifest close, CUR-4 dispatch
 * handoff, CUR-8 manual placement, BIN-4 collapse, TRK-9 manual scan).
 * If those roles were rows, deleting one would silently turn its
 * invariant into a check against a name nothing holds. Expressed as
 * permissions, the guarantee survives any amount of role editing.
 *
 * ── GRANULARITY: PER CAPABILITY ──────────────────────────────────────
 * Not per page (too coarse to express "may see orders, may not cancel
 * one") and not per endpoint (188 of them — precise and unusable by the
 * human ticking boxes). The rule of thumb: a permission must be
 * nameable in plain words on a settings screen. If you cannot write its
 * label without saying "and", it is two permissions.
 *
 * ── ADDING ONE ───────────────────────────────────────────────────────
 * Add it here, give it a `label` and a `description` that make sense to
 * whoever is deciding, then declare it on the handler(s) it guards.
 * `staff-permission-surface.spec.ts` fails if a handler declares a
 * permission this file does not define, or if a handler declares none
 * at all — the fail-closed rule, enforced structurally rather than
 * remembered.
 *
 * ── DANGEROUS ────────────────────────────────────────────────────────
 * `dangerous: true` marks the permissions that move money, touch the
 * physical world, or bypass an invariant. It changes nothing about
 * enforcement — every permission is enforced identically — but the
 * management UI puts them behind a separate confirmation, because the
 * difference between "may view settlements" and "may cancel a moving
 * parcel" should not be two adjacent unremarkable checkboxes.
 */

export interface PermissionDef {
  /** Stable machine key. NEVER renamed — it is stored in the database. */
  readonly key: string;
  /** What the person ticking the box reads. */
  readonly label: string;
  /** Why they might or might not tick it. */
  readonly description: string;
  /** Section heading in the management UI. */
  readonly group: PermissionGroup;
  /** Moves money, reaches the physical world, or bypasses an invariant. */
  readonly dangerous?: true;
  /**
   * Declared ahead of the endpoint that will check it (RS-2 registers
   * `reseller.credit_after_confirmation.enable` for phase 3). No endpoint
   * may declare a reserved key — `staff-permission-surface.spec.ts` fails
   * if one does, which is the prompt to drop this flag. Its description
   * says plainly that granting it changes nothing yet.
   */
  readonly reserved?: true;
}

export const PERMISSION_GROUPS = [
  'Orders',
  'Call centre',
  'Warehouse',
  'Inventory',
  'Couriers',
  'Clients',
  'Money',
  'Pricing',
  'Support',
  'System',
] as const;

export type PermissionGroup = (typeof PERMISSION_GROUPS)[number];

export const PERMISSIONS = [
  // ── Orders ─────────────────────────────────────────────────────────
  {
    key: 'orders.view',
    label: 'View orders',
    description: 'The order list, an order’s detail, and its lifecycle timeline.',
    group: 'Orders',
  },
  {
    key: 'orders.cancel',
    label: 'Cancel an order',
    description:
      'The ordinary cancel, which the lifecycle state machine still has to allow. Releases stock.',
    group: 'Orders',
  },
  {
    key: 'orders.override',
    label: 'God-mode override',
    description:
      'Force an order into any status and edit its fields, bypassing the state machine. Leaves a permanent mark on the order and a CRITICAL audit row. Also covers releasing reservations by hand.',
    group: 'Orders',
    dangerous: true,
  },
  {
    key: 'orders.charges.view',
    label: 'View order charges',
    description: 'The per-order cost breakdown.',
    group: 'Orders',
  },
  {
    key: 'orders.charges.compute',
    label: 'Compute order charges',
    description: 'Price an order and persist the result. Charges are never recomputed after this.',
    group: 'Orders',
  },
  {
    key: 'orders.courier_choice',
    label: 'Choose a parcel’s courier',
    description:
      'Pick which carrier ships a parcel that is waiting on a decision. Only ever offers carriers the aggregator actually quoted, and only before a waybill exists.',
    group: 'Orders',
  },
  {
    key: 'orders.tracking.run_poll',
    label: 'Run the tracking poll now',
    description:
      'Force a tracking cycle instead of waiting for the next scheduled one. Safe to press repeatedly — a cycle only applies scans newer than what each parcel already has.',
    group: 'Orders',
  },
  {
    key: 'orders.tracking.manual_scan',
    label: 'Record a tracking scan by hand',
    description:
      'Enter a courier scan the webhook never delivered. Drives the same order transitions a real scan would.',
    group: 'Orders',
    dangerous: true,
  },

  // ── Call centre ────────────────────────────────────────────────────
  {
    key: 'callcenter.work',
    label: 'Work the call queue',
    description:
      'Pull the next order to call, log an attempt, and set your own availability. This is the agent’s own station.',
    group: 'Call centre',
  },
  {
    key: 'callcenter.queue.view',
    label: 'View the call queue',
    description: 'Who is waiting to be called and how long they have waited.',
    group: 'Call centre',
  },
  {
    key: 'callcenter.queue.manage',
    label: 'Manage the call queue',
    description: 'Re-queue an order, or expire an assignment that an agent is sitting on.',
    group: 'Call centre',
  },
  {
    key: 'callcenter.agents.manage',
    label: 'Manage call agents',
    description: 'Another agent’s availability and per-agent settings.',
    group: 'Call centre',
  },

  // ── Warehouse ──────────────────────────────────────────────────────
  {
    key: 'warehouse.view',
    label: 'View warehouses',
    description: 'Warehouses, zones, bins and what is standing in them.',
    group: 'Warehouse',
  },
  {
    key: 'warehouse.manage',
    label: 'Manage warehouses and bins',
    description: 'Create and edit warehouses, zones and bins, and set bin tracking.',
    group: 'Warehouse',
  },
  {
    key: 'warehouse.bins.collapse',
    label: 'Collapse a warehouse’s bins',
    description:
      'Merge every bin into FLOOR. Destructive and only partly reversible — stock sells while a restore runs.',
    group: 'Warehouse',
    dangerous: true,
  },
  {
    key: 'warehouse.pick',
    label: 'Pick',
    description: 'The picker’s station: claim a parcel, scan items, finish the pick.',
    group: 'Warehouse',
  },
  {
    key: 'warehouse.pack',
    label: 'Pack',
    description: 'The packer’s station: open a box, scan items in, close it.',
    group: 'Warehouse',
  },
  {
    key: 'warehouse.pick.supervise',
    label: 'Supervise picking',
    description: 'Force-expire a pick somebody else claimed and left.',
    group: 'Warehouse',
  },
  {
    key: 'notifications.broadcast',
    label: 'Send a broadcast',
    description:
      'Send a message to an audience — every client, a role, everyone holding a permission. It cannot be recalled, so this is separate from reading your own inbox.',
    group: 'System',
  },
  {
    key: 'warehouse.labels.reprint',
    label: 'Reprint unit labels',
    description:
      'Print a serial label a second time. A serial names ONE physical unit, so a second sticker is how two boxes come to claim the same one — this is the escape hatch for a label that was damaged or lost, not a way to reprint a sheet.',
    group: 'Warehouse',
  },
  {
    key: 'warehouse.manifest.close',
    label: 'Close a manifest',
    description:
      'Seal the day’s parcels for a courier. Triggers AWB generation and cannot be reopened.',
    group: 'Warehouse',
    dangerous: true,
  },
  {
    key: 'warehouse.rto.receive',
    label: 'Receive a return',
    description: 'Book a returned parcel in at the warehouse. Charges the client the RTO fee.',
    group: 'Warehouse',
  },
  {
    key: 'warehouse.rto.inspect',
    label: 'Inspect a return',
    description:
      'Record the condition of each returned item, raising a ticket where it is damaged.',
    group: 'Warehouse',
  },
  {
    key: 'warehouse.rto.finalize',
    label: 'Finalise a return',
    description:
      'Decide restock or write-off per item. Write-off permanently removes stock and cannot be undone.',
    group: 'Warehouse',
    dangerous: true,
  },
  {
    key: 'warehouse.rto.bulk',
    label: 'Receive returns in bulk',
    description:
      'Receive many returns at once from the "At our door" list, and optionally mark them all good and put them back in stock. Super admin only by default.',
    group: 'Warehouse',
    dangerous: true,
  },
  {
    key: 'sellers.mark_test',
    label: 'Mark a client as a test account',
    description:
      'Turn the test-client switch on a client page. A test client is hidden from every client list and picker on the admin side; nothing is deleted and it can still sign in. Super admin only by default.',
    group: 'Clients',
    dangerous: true,
  },
  {
    key: 'orders.courier_catch_up',
    label: 'Catch orders up from courier scans',
    description:
      'See and run the catch-up for orders the courier is ahead of — parcels collected before their pack or handover scan, or whose road scans were missed. Moves stock off the shelf and bills delivered orders. Super admin only by default.',
    group: 'Warehouse',
    dangerous: true,
  },
  {
    key: 'warehouse.rto.putaway',
    label: 'Put returned stock away',
    description: 'Move a received return out of the hold bin and onto a shelf, making it sellable.',
    group: 'Warehouse',
  },

  // ── Inventory ──────────────────────────────────────────────────────
  {
    key: 'inventory.view',
    label: 'View stock',
    description: 'Levels, the movement ledger, transfers, and per-unit serials.',
    group: 'Inventory',
  },
  {
    key: 'inventory.adjustments.create',
    label: 'Raise a stock adjustment',
    description:
      'Correct a quantity. Below the value threshold this applies immediately; above it, it waits for approval.',
    group: 'Inventory',
  },
  {
    key: 'inventory.adjustments.approve',
    label: 'Approve a stock adjustment',
    description:
      'Release an above-threshold correction. The point of the threshold is that this is somebody else.',
    group: 'Inventory',
    dangerous: true,
  },
  {
    key: 'inventory.cycle_counts.manage',
    label: 'Run cycle counts',
    description: 'Open a count, record what was on the shelf, and post the variance.',
    group: 'Inventory',
  },
  {
    key: 'inventory.goods_receipts.manage',
    label: 'Receive inbound goods',
    description: 'Book a client’s consignment into the warehouse and record its freight bill.',
    group: 'Inventory',
  },
  {
    key: 'inventory.goods_receipts.amend_count',
    label: 'Amend a received count',
    description:
      'Overwrite the quantity counted on a consignment leg that is still being received. Rewrites what the client is told arrived, so a reason is recorded and the leg’s ticket is updated.',
    group: 'Inventory',
    dangerous: true,
  },
  {
    key: 'inventory.transfers.manage',
    label: 'Transfer stock',
    description: 'Move stock between bins or warehouses.',
    group: 'Inventory',
  },

  // ── Couriers ───────────────────────────────────────────────────────
  {
    key: 'courier.dispatch.handoff',
    label: 'Hand parcels to the courier',
    description:
      'Confirm a manifest was collected. Dispatches every parcel on it and is when stock leaves for good.',
    group: 'Couriers',
    dangerous: true,
  },
  {
    key: 'courier.manual_placement',
    label: 'Place a parcel manually',
    description:
      'Record an AWB arranged outside the API for a parcel the courier refused, and dispatch it.',
    group: 'Couriers',
    dangerous: true,
  },
  {
    key: 'courier.accounts.view',
    label: 'View courier accounts',
    description:
      'Which accounts exist and which clients route to them. Credentials are never shown.',
    group: 'Couriers',
  },
  {
    key: 'courier.accounts.manage',
    label: 'Manage courier accounts',
    description: 'Add an account, replace its credentials, and set how clients are distributed.',
    group: 'Couriers',
    dangerous: true,
  },
  {
    key: 'courier.ops.view',
    label: 'Look up courier detail',
    description:
      'Expected transit time, real cost, proof of delivery, e-waybill status. Each of these spends a live API call.',
    group: 'Couriers',
  },
  {
    key: 'courier.ops.write',
    label: 'Act on a parcel at the courier',
    description:
      'Cancel it, edit its address, raise an e-waybill, or ask for another delivery attempt. These reach the physical world — a cancel turns a moving parcel into a return, and an NDR action sends a van.',
    group: 'Couriers',
    dangerous: true,
  },
  {
    key: 'courier.pickups.manage',
    label: 'Book courier pickups',
    description:
      'Request a van for a warehouse on a date. One open request per location per day, and a failed one keeps the slot.',
    group: 'Couriers',
  },
  {
    key: 'courier.margin.view',
    label: 'View lane margin',
    description: 'What we billed against what the courier actually charged.',
    group: 'Couriers',
  },
  {
    key: 'courier.waybills.manage',
    label: 'Manage the waybill pool',
    description:
      'See how many waybills are left and top the pool up. A refill spends the account’s real allocation.',
    group: 'Couriers',
  },

  // ── Sellers ────────────────────────────────────────────────────────
  {
    key: 'sellers.view',
    label: 'View clients',
    description: 'The client list and each client’s profile, team and settings.',
    group: 'Clients',
  },
  {
    key: 'sellers.approve',
    label: 'Approve or reject a client',
    description: 'Let a registered client into the platform, or turn them away.',
    group: 'Clients',
  },
  {
    key: 'sellers.suspend',
    label: 'Suspend or reinstate a client',
    description: 'Cut off a trading client’s access, and give it back.',
    group: 'Clients',
    dangerous: true,
  },
  {
    key: 'sellers.invite',
    label: 'Invite a client',
    description: 'Issue and revoke invitations to the closed beta.',
    group: 'Clients',
  },
  {
    key: 'sellers.settings.manage',
    label: 'Override a client’s settings',
    description:
      'Give one client different behaviour from the global default — call attempts, fees, accrual timing.',
    group: 'Clients',
  },
  {
    key: 'sellers.courier_links.manage',
    label: 'Route a client to courier accounts',
    description: 'Which courier accounts carry this client’s parcels, and in what proportion.',
    group: 'Clients',
  },
  {
    key: 'sellers.notes.manage',
    label: 'Keep notes on a client',
    description: 'Internal notes on a client’s record. Never shown to the client.',
    group: 'Clients',
  },
  {
    key: 'sellers.bank_account.reveal',
    label: 'Reveal a client’s bank details',
    description:
      'Show the account we pay them into. Needed to send a remittance; every reveal is audited.',
    group: 'Clients',
    dangerous: true,
  },
  {
    key: 'sellers.bank_change.approve',
    label: 'Approve a change of bank account',
    description:
      'Decide whether a client may move where their money is sent. Approving redirects their withdrawals; rejecting requires a reason the client reads.',
    group: 'Clients',
    dangerous: true,
  },
  // ── Reseller stores (RS-2, docs/reseller-stores.md) ───────────────
  {
    key: 'reseller.stores.view',
    label: 'View member stores',
    description: 'Every client’s member stores, their status history and their teams.',
    group: 'Clients',
  },
  {
    key: 'reseller.stores.manage',
    label: 'Open a member store for a client',
    description:
      'Create a member store on a client’s account. It waits for the client to approve or reject it; nothing about it is live until they do.',
    group: 'Clients',
  },
  {
    // RS-9 — the one thing staff DO to a store's lifecycle: stop its new
    // orders when its fraud signals say so. Resuming stays the seller's.
    // Its own key because reading the flags (`reseller.stores.view`) is
    // not the same trust as acting on them.
    key: 'reseller.stores.pause',
    label: 'Pause a member store',
    description:
      'Stop a member store placing new orders — for example on a fraud signal. Orders already placed carry on; only the client can resume it.',
    group: 'Clients',
    dangerous: true,
  },
  {
    key: 'reseller.credit_after_confirmation.enable',
    label: 'Allow credit after confirmation for a client',
    description:
      'Switch on, for one client, member-store terms that credit a party N days after the order is confirmed — money fronted before the customer pays. Switching it off flags stores whose terms still use it.',
    group: 'Clients',
    dangerous: true,
  },
  {
    key: 'leads.view',
    label: 'View invite requests',
    description: 'People who asked to be let in from the landing page.',
    group: 'Clients',
  },
  {
    key: 'leads.manage',
    label: 'Work invite requests',
    description: 'Move a request through the queue and keep notes against it.',
    group: 'Clients',
  },

  // ── Money ──────────────────────────────────────────────────────────
  {
    key: 'money.view',
    label: 'View the money surfaces',
    description:
      'Wallets, top-up claims, withdrawal requests, remittances, settlements and freight bills — read only.',
    group: 'Money',
  },
  {
    key: 'money.wallets.reconcile',
    label: 'Reconcile client wallets',
    description:
      'Re-check every wallet against its own ledger and repair the cached balance. Reads and repairs only — it never changes a balance, so it cannot move money.',
    group: 'Money',
  },
  {
    key: 'money.wallets.bill_unbilled',
    label: 'Bill orders that were never charged',
    description:
      'Charge delivered or returned orders whose carriage was never taken — a real debit against a real client balance. Deliberately NOT money.wallets.reconcile, which says in its own description that it cannot move money.',
    group: 'Money',
    dangerous: true,
  },
  {
    key: 'money.topups.review',
    label: 'Accept or reject a top-up',
    description:
      'Confirm a client’s bank transfer actually arrived. Accepting credits their wallet immediately.',
    group: 'Money',
    dangerous: true,
  },
  {
    key: 'money.withdrawals.review',
    label: 'Resolve a withdrawal request',
    description: 'Approve a client’s withdrawal request by linking the remittance that paid it.',
    group: 'Money',
    dangerous: true,
  },
  {
    key: 'money.remittances.manage',
    label: 'Record a remittance',
    description: 'Log money actually sent to a client. This is the only thing that pays anyone.',
    group: 'Money',
    dangerous: true,
  },
  {
    key: 'money.settlements.record',
    label: 'Record a courier settlement',
    description:
      'Log what a courier paid us and which orders it covered. Short payments become a permanent record.',
    group: 'Money',
    dangerous: true,
  },
  {
    key: 'money.freight.manage',
    label: 'Settle inbound freight',
    description: 'Charge or waive a client’s cross-border freight bill.',
    group: 'Money',
    dangerous: true,
  },
  {
    key: 'money.treasury.view',
    label: 'See the treasury',
    description:
      'Bank balances, whose money is in which account, transfers, expenses and investments — read only.',
    group: 'Money',
  },
  {
    key: 'money.treasury.manage',
    label: 'Record treasury movements',
    description:
      'Transfers between our accounts, expenses, investments, and correcting a balance against a statement. It never moves money at a bank — it records money that moved.',
    group: 'Money',
    dangerous: true,
  },
  {
    key: 'money.pnl.close',
    label: 'Close a P&L month',
    description:
      'Freeze a finished month’s profit and loss for good. A closed month is never reopened — anything that changes it later is carried into the month then open. Also closes the months that existed before carry-forward did.',
    group: 'Money',
    dangerous: true,
  },
  {
    key: 'money.pnl.god_mode',
    label: 'Re-lock a finished P&L month (god mode)',
    description:
      'Replace a permanently locked month’s figures with what the ledgers say today, less everything already carried into later months. Every earlier version is kept. For correcting a month that must be restated, not for routine late costs.',
    group: 'Money',
    dangerous: true,
  },
  {
    key: 'money.wallet.transfer',
    label: "Debit or credit a seller's wallet",
    description:
      "Take money out of a seller's wallet into our bank, or put ours into theirs, with a reason the seller reads on their ledger. It moves real money between the seller and us — not a correction.",
    group: 'Money',
    dangerous: true,
  },
  {
    key: 'money.bank_accounts.manage',
    label: 'Manage our bank accounts',
    description: 'The accounts clients are told to transfer their top-ups into.',
    group: 'Money',
    dangerous: true,
  },

  // ── Pricing ────────────────────────────────────────────────────────
  {
    key: 'pricing.preview',
    label: 'Preview pricing',
    description: 'Work out what an order would be charged, without charging anything.',
    group: 'Pricing',
  },
  {
    key: 'fx.view',
    label: 'View exchange rates',
    description: 'Current rates and their history.',
    group: 'Pricing',
  },
  {
    key: 'fx.manage',
    label: 'Set an exchange rate',
    description:
      'Override the INR/BDT rate by hand. Every figure shown to a Bangladeshi client is converted through it.',
    group: 'Pricing',
    dangerous: true,
  },

  // ── Support ────────────────────────────────────────────────────────
  {
    key: 'tickets.view',
    label: 'View tickets',
    description: 'Damage and scrap tickets, and issues clients have raised.',
    group: 'Support',
  },
  {
    key: 'tickets.resolve',
    label: 'Resolve a ticket',
    description: 'Close a ticket, including by refunding the client from the wallet.',
    group: 'Support',
    dangerous: true,
  },
  {
    key: 'holds.manage',
    label: 'Resolve stock holds',
    description:
      'Decide what happens to stock held for an order the call centre could not confirm — release it or keep trying.',
    group: 'Support',
  },

  // ── System ─────────────────────────────────────────────────────────
  {
    key: 'reports.view',
    label: 'View reports',
    description: 'Operational reporting.',
    group: 'System',
  },
  {
    key: 'webhooks.view',
    label: 'View webhook deliveries',
    description: 'What we sent a client’s endpoint and what came back.',
    group: 'System',
  },
  {
    key: 'webhooks.retry',
    label: 'Retry a webhook delivery',
    description: 'Send a client’s endpoint a payload again after it failed.',
    group: 'System',
  },
  {
    key: 'support.impersonate',
    label: 'Sign in as a client or a store',
    description:
      'Open a support session inside a client’s or a member store’s account and see exactly what they see. Read-only on its own, and every session is recorded with who, as whom, for how long and why.',
    group: 'System',
    dangerous: true,
  },
  {
    key: 'support.impersonate.write',
    /**
     * RESERVED: no endpoint declares it, and that is the design.
     *
     * `@RequirePermissions(a, b)` means a OR b, so "always
     * `support.impersonate`, and ALSO this one when the request asks for
     * write" cannot be said in metadata at all. It is checked when the
     * session is opened, and from then on it lives on the session row as
     * `mayWrite`, which the impersonation guard reads on every request.
     *
     * A route gate would also be the wrong shape: the permission does
     * not open one endpoint, it decides whether a hundred ordinary
     * seller endpoints answer for the length of one session.
     */
    reserved: true,
    label: 'Act inside a client’s or store’s account',
    description:
      'Not just look — DO, inside their account, under their name. Refused for anything that creates lasting access or moves money: passwords, email, bank details, withdrawals, API keys, invitations, roles and accepting terms stay impossible. Held alongside the permission to open the session, never instead of it.',
    group: 'System',
    dangerous: true,
  },
  {
    key: 'support.impersonate.review',
    label: 'Review support sessions',
    description:
      'Read every impersonation session anybody has opened, and end one that is still running. The oversight half: somebody has to be able to see this who is not the person using it.',
    group: 'System',
    dangerous: true,
  },
  /*
    The issue board, split by WHO ACTS (2026-12-03, owner's call). It was
    one page behind `system.settings.view`, so the floor and finance saw
    courier sign-in failures and API errors beside the returns they had
    to receive, and giving someone the returns meant giving them the
    settings page too. Now two lists, each with its own pair of keys, so
    either can be granted without the other. Which list an issue is on
    is decided in ONE place, `issueAudience`.
  */
  {
    key: 'issues.operations.view',
    label: 'See Needs a person',
    description:
      'The operations list: returns to receive, handover holds, courier escalations, pickups, money that does not reconcile. Includes marking an issue as being looked at.',
    group: 'Support',
  },
  {
    key: 'issues.operations.resolve',
    label: 'Close Needs a person issues',
    description:
      'Close an operations issue with a note saying what was done. Closing a handover hold lets that packer scan again.',
    group: 'Support',
  },
  {
    key: 'issues.force_close',
    label: 'Force close an issue',
    description:
      'Close one issue on either list without solving it. Only that issue: others like it, a changed figure or a later recurrence still open. Super admin only by default.',
    group: 'Support',
    dangerous: true,
  },
  {
    key: 'issues.system.view',
    label: 'See System issues',
    description:
      'The system list: courier sign-in and site changes, failed nightly jobs, API errors, email and tracking outages, backups — what only a code or configuration change fixes.',
    group: 'System',
  },
  {
    key: 'issues.system.resolve',
    label: 'Close System issues',
    description: 'Close a system issue with a note saying what was done.',
    group: 'System',
  },
  {
    key: 'system.settings.view',
    label: 'View system settings',
    description: 'The runtime configuration every module reads.',
    group: 'System',
  },
  {
    key: 'system.settings.manage',
    label: 'Change system settings',
    description:
      'Edit that configuration. A single value here changes behaviour for every client at once.',
    group: 'System',
    dangerous: true,
  },
  {
    key: 'system.capacity.view',
    label: 'View system limits',
    description: 'Database connections, disk, and how close each is to its ceiling.',
    group: 'System',
  },
  {
    key: 'assistant.admin',
    label: 'Run the AI assistant panel',
    description:
      'The AI billing, dashboard and controls: what the assistant costs month by month and day by day, how it is used, and the switches and limits that govern it (including the kill switch). Super Admin only by default.',
    group: 'System',
  },
  {
    key: 'assistant.conversations.read',
    label: 'Read AI assistant conversations',
    description:
      'Open what people asked the assistant and what it answered, including tool results and attached files. Every conversation opened is recorded in the audit log, and phone numbers stay masked until a reveal is clicked (which is also recorded). Super Admin only by default.',
    group: 'System',
    dangerous: true,
  },
  {
    key: 'staff.view',
    label: 'View staff',
    description: 'Who has an account and what they can do.',
    group: 'System',
  },
  {
    key: 'staff.manage',
    label: 'Manage staff',
    description:
      'Invite a colleague, change someone’s role, or deactivate an account. Roles can only ' +
      'be handed out up to what the person granting them already holds — nobody can create an ' +
      'account more powerful than their own.',
    group: 'System',
    dangerous: true,
  },
  {
    key: 'rbac.manage',
    label: 'Manage roles and permissions',
    description:
      'Create roles and decide what each may do — including this permission. Anyone holding it can grant themselves anything.',
    group: 'System',
    dangerous: true,
  },
] as const satisfies readonly PermissionDef[];

export type PermissionKey = (typeof PERMISSIONS)[number]['key'];

/** Every key, for validation and for the "super admin holds everything" case. */
export const ALL_PERMISSION_KEYS: readonly PermissionKey[] = PERMISSIONS.map((p) => p.key);

/** Keys declared for a later phase; no endpoint checks them yet. */
export const RESERVED_PERMISSION_KEYS: readonly string[] = PERMISSIONS.filter(
  (p) => 'reserved' in p && p.reserved === true,
).map((p) => p.key);

const KEY_SET = new Set<string>(ALL_PERMISSION_KEYS);

export function isPermissionKey(value: string): value is PermissionKey {
  return KEY_SET.has(value);
}

export function permissionDef(key: PermissionKey): PermissionDef {
  const found = PERMISSIONS.find((p) => p.key === key);
  // Unreachable for a PermissionKey; the throw is for a raw string that
  // slipped past the type at a boundary.
  if (found === undefined) throw new Error(`Unknown permission: ${key}`);
  return found;
}

import { defineMessages } from '../define';

export const rest = defineMessages({
  'authedShell.delhivery': ['Delhivery', 'Delhivery'],
  'authedShell.shiprocket': ['Shiprocket', 'Shiprocket'],
  'accountSessionRevocationCard.endsEverySessionForYour': [
    'Ends every session for your account at once — a lost laptop, a shared machine, a browser you cannot get back to. {span} you will be returned to the sign-in page and will need your password again.',
    'আপনার অ্যাকাউন্টের প্রতিটি সেশন একসাথে শেষ করে — হারানো ল্যাপটপ, শেয়ার করা মেশিন, বা যে ব্রাউজারে আর ঢোকা যায় না। {span} আপনাকে সাইন-ইন পেজে ফেরত পাঠানো হবে এবং আবার পাসওয়ার্ড লাগবে।',
  ],
  'bankAccountsHistoryBankAccountHistoryIndex.added': ['Added', 'যোগ করা'],
  'bankAccountsHistoryBankAccountHistoryIndex.edited': ['Edited', 'সম্পাদিত'],
  'bankAccountsHistoryBankAccountHistoryIndex.retired': ['Retired', 'অবসরপ্রাপ্ত'],
  'callCenterCallCenterStation.assignment': ['Assignment {span}', 'বরাদ্দ {span}'],
  'callCenterCallCenterStation.orderPull': [
    'Order {span} · pull #{span2}',
    'অর্ডার {span} · পুল #{span2}',
  ],
  'callCenterCallCenterStation.orderedFrom': [
    'Ordered from {strong}',
    'অর্ডার করা হয়েছে {strong}-এ',
  ],
  'callCenterCallCenterStation.sayYouAreCallingAbout': [
    'Say you are calling about their order from {strong}. Do not mention the client behind the store.',
    '{strong}-এর অর্ডার সম্পর্কে ফোন করছেন বলুন। স্টোরের পেছনের ক্লায়েন্টের কথা উল্লেখ করবেন না।',
  ],
  'callCenterCallCenterStation.on': ['on {span}', '{span}-এ'],
  'callCenterCallCenterStation.whatThisCustomerWasTold': [
    'What this customer was told before{span}',
    'এই গ্রাহককে আগে যা বলা হয়েছিল{span}',
  ],
  'callCenterPage.callCentre': ['Call centre', 'কল সেন্টার'],
  'callCenterPage.pullACallTalkTo': [
    'Pull a call, talk to the customer, record the outcome. The order moves automatically.',
    'একটি কল টানুন, গ্রাহকের সাথে কথা বলুন, ফলাফল রেকর্ড করুন। অর্ডার স্বয়ংক্রিয়ভাবে এগোয়।',
  ],
  'costSyncCostSyncIndex.failed': ['Failed', 'ব্যর্থ'],
  'costSyncCostSyncIndex.switchedOff': ['Switched off', 'বন্ধ'],
  'costSyncCostSyncIndex.noAccounts': ['No accounts', 'কোনো অ্যাকাউন্ট নেই'],
  'costSyncCostSyncIndex.partlyFailed': ['Partly failed', 'আংশিক ব্যর্থ'],
  'costSyncCostSyncIndex.worked': ['Worked', 'কাজ করেছে'],
  'costSyncCostSyncIndex.workedDryRun': ['Worked (dry run)', 'কাজ করেছে (ড্রাই রান)'],
  'costSyncCostSyncIndex.skippedSignInChallenge': [
    'Skipped — sign-in check open',
    'বাদ পড়েছে — সাইন-ইন যাচাই খোলা',
  ],
  'costSyncCostSyncIndex.notOpenedChallengeOpen': [
    'Not opened: a Delhivery sign-in check was still open on Needs a person, so nothing was read this night.',
    'খোলা হয়নি: "Needs a person"-এ Delhivery সাইন-ইন যাচাই তখনও খোলা ছিল, তাই এই রাতে কিছুই পড়া হয়নি।',
  ],
  'costSyncShiprocketCostSection.freightNotInvoicedYetOrder': [
    '· Freight not invoiced yet: {value} order(s), {money} — normal until a parcel’s charges finalise',
    '· ফ্রেইট এখনও ইনভয়েস হয়নি: {value}টি অর্ডার, {money} — পার্সেলের চার্জ চূড়ান্ত না হওয়া পর্যন্ত স্বাভাবিক',
  ],
  'costSyncShiprocketCostSection.vasChargedButNeverInvoiced': [
    'VAS charged but never invoiced:',
    'VAS চার্জ হয়েছে কিন্তু কখনো ইনভয়েস হয়নি:',
  ],
  'costSyncShiprocketCostSection.wrote': ['wrote', 'লিখেছে'],
  'costSyncShiprocketCostSection.movementsReadBalancesAddUp': [
    '{value} movements read, balances add up · {value2} new, {value3} already held · {value4} {written} parcel cost(s)',
    '{value}টি মুভমেন্ট পড়া হয়েছে, ব্যালান্স মেলে · {value2}টি নতুন, {value3}টি আগেই ধরা · {value4} {written}টি পার্সেল খরচ',
  ],
  'costSyncShiprocketCostSection.accountAdjustmentSNet': [
    '· {adjustments} account adjustment(s), net',
    '· {adjustments}টি অ্যাকাউন্ট সমন্বয়, নিট',
  ],
  'costSyncShiprocketCostSection.rechargesOfMatchedToOur': [
    'Recharges: {matched} of {seen} matched to our bank book',
    'রিচার্জ: {seen}-এর মধ্যে {matched}টি আমাদের ব্যাংকের বইয়ে মিলেছে',
  ],
  'costSyncShiprocketCostSection.ledgerOfCreditsFoundIn': [
    'Ledger: {value} of {checked} credits found in the passbook{value2} · {documents} invoice(s), already counted through the passbook',
    'লেজার: {checked}-এর মধ্যে {value}টি ক্রেডিট পাসবুকে পাওয়া গেছে{value2} · {documents}টি ইনভয়েস, পাসবুকের মাধ্যমে ইতিমধ্যে গোনা',
  ],
  'costSyncShiprocketCostSection.everyNightAt0350': [
    'Every night at 03:50 IST · their Passbook, Recharge History and Ledger, read from app.shiprocket.in through Bangalore. Each movement is stored once and each parcel’s cost netted from them, the way Delhivery’s are.{value}',
    'প্রতি রাত 03:50 IST-এ · তাদের পাসবুক, রিচার্জ ইতিহাস ও লেজার, ব্যাঙ্গালোর দিয়ে app.shiprocket.in থেকে পড়া। প্রতিটি মুভমেন্ট একবার সংরক্ষিত হয় এবং প্রতিটি পার্সেলের খরচ তা থেকে নিট করা হয়, Delhivery-র মতোই।{value}',
  ],
  'costSyncShiprocketCostSection.noRouteIsSetSo': [
    'No route is set, so the website reads are stopped.',
    'কোনো রুট সেট করা নেই, তাই ওয়েবসাইট রিড বন্ধ।',
  ],
  'costSyncShiprocketCostSection.goesOutThrough': [
    'Goes out through {proxy}.',
    '{proxy} দিয়ে বেরোয়।',
  ],
  'costSyncShiprocketCostSection.whereItComesOutIs': [
    '{route} Where it comes out is not checked.',
    '{route} কোথা থেকে বেরোয় তা যাচাই করা হয় না।',
  ],
  'costSyncShiprocketCostSection.runsAreRefusedItComes': [
    '{route} Runs are refused: it comes out at {where}, and it should be in {value}.',
    '{route} রান প্রত্যাখ্যাত: এটি {where}-এ বেরোয়, অথচ থাকা উচিত {value}-এ।',
  ],
  'costSyncShiprocketCostSection.comesOutAt': [
    '{route} Comes out at {where}.',
    '{route} {where}-এ বেরোয়।',
  ],
  'costSyncShiprocketCostSection.failed': ['Failed', 'ব্যর্থ'],
  'costSyncShiprocketCostSection.skippedShiprocketIsInStub': [
    'Skipped — Shiprocket is in stub mode',
    'বাদ — Shiprocket স্টাব মোডে',
  ],
  'costSyncShiprocketCostSection.noShiprocketAccountWithA': [
    'No Shiprocket account with a login',
    'লগইনসহ কোনো Shiprocket অ্যাকাউন্ট নেই',
  ],
  'costSyncShiprocketCostSection.partlyFailed': ['Partly failed', 'আংশিক ব্যর্থ'],
  'costSyncShiprocketCostSection.worked': ['Worked', 'কাজ করেছে'],
  'costSyncShiprocketCostSection.noShiprocketAccount': [
    'No Shiprocket account',
    'কোনো Shiprocket অ্যাকাউন্ট নেই',
  ],
  'costSyncShiprocketCostSection.workedNotRecording': [
    'Worked (not recording)',
    'কাজ করেছে (রেকর্ড করছে না)',
  ],
  'costSyncShiprocketCostSection.everyInvoiceMatchesTheWallet': [
    'every invoice matches the wallet',
    'প্রতিটি ইনভয়েস ওয়ালেটের সাথে মেলে',
  ],
  'costSyncShiprocketCostSection.invoiceSDisagree': [
    '{differing} invoice(s) disagree',
    '{differing}টি ইনভয়েস মেলে না',
  ],
  'costSyncShiprocketCostSection.notRunningShiprocketIsIn': [
    'not running, Shiprocket is in stub mode',
    'চলছে না, Shiprocket স্টাব মোডে',
  ],
  'courierEscalationCourierEscalationIndex.theBrowserChannelCanIt': [
    'The browser channel can. It drives their own “Raise a ticket” form, and it is what actually sends these. It ships withholding every click: {link} is where it is turned on, and off. Until it is LIVE, every message here needs a person.',
    'ব্রাউজার চ্যানেল পারে। এটি তাদের নিজস্ব “Raise a ticket” ফর্ম চালায়, এবং এগুলো আসলে এটিই পাঠায়। এটি প্রতিটি ক্লিক আটকে রেখে পাঠানো হয়: {link} যেখানে এটি চালু ও বন্ধ করা হয়। LIVE না হওয়া পর্যন্ত এখানকার প্রতিটি বার্তার জন্য একজন মানুষ লাগে।',
  ],
  'courierEscalationPortalPortalIndex.liveItClicks': ['LIVE — it clicks', 'LIVE — ক্লিক করে'],
  'courierEscalationPortalPortalIndex.offNothingRunsAtAll': [
    'OFF — nothing runs at all',
    'OFF — কিছুই চলে না',
  ],
  'courierEscalationPortalPortalIndex.shadowItWithholdsEveryClick': [
    'SHADOW — it withholds every click',
    'SHADOW — প্রতিটি ক্লিক আটকে রাখে',
  ],
  'deliveryActionsDeliveryActionsIndex.reAttemptDelivery': [
    'Re-attempt delivery',
    'ডেলিভারি আবার চেষ্টা',
  ],
  'deliveryActionsDeliveryActionsIndex.callTheCustomer': ['Call the customer', 'গ্রাহককে ফোন করুন'],
  'deliveryActionsDeliveryActionsIndex.returnToUs': ['Return to us', 'আমাদের কাছে ফেরত'],
  'expensesExpenseModal.ourCostNotYetRecorded': [
    ' · our cost not yet recorded',
    ' · আমাদের খরচ এখনও রেকর্ড হয়নি',
  ],
  'expensesExpenseModal.noCostRecorded': [' · no cost recorded', ' · কোনো খরচ রেকর্ড নেই'],
  'expensesExpenseModal.cost': [' · cost {ourCostInr}', ' · খরচ {ourCostInr}'],
  'expensesExpensesIndex.inThisCategory': [' in this category', ' এই ক্যাটাগরিতে'],
  'expensesExpensesIndex.noCostRecorded': [' · no cost recorded', ' · কোনো খরচ রেকর্ড নেই'],
  'expensesExpensesIndex.cost': [' · cost {ourCostInr}', ' · খরচ {ourCostInr}'],
  'freightFreightActions.forgivesNoWalletMovementAnd': [
    'Forgives {money} — no wallet movement, and the bill stays countable as a waiver rather than disappearing. Audited at HIGH severity.',
    '{money} মাফ করে — কোনো ওয়ালেট মুভমেন্ট নেই, এবং বিলটি উধাও না হয়ে মওকুফ হিসেবে গোনা থাকে। HIGH মাত্রায় অডিট হয়।',
  ],
  'freightFreightActions.forABillThatWas': [
    "For a bill that was WRONG — a mistyped rate, a recount. It is withdrawn and whatever it charged ({money}) goes back to the client's wallet. Raise the corrected bill for this stop afterwards; until you do, this arrival has no freight against it. Audited at HIGH severity. Not the same as a waiver: waive is for a bill that was right and we chose to forgive.",
    'যে বিল ভুল ছিল তার জন্য — ভুল রেট টাইপ, পুনর্গণনা। এটি প্রত্যাহার হয় এবং যা চার্জ করেছিল ({money}) ক্লায়েন্টের ওয়ালেটে ফেরত যায়। পরে এই ধাপের জন্য সংশোধিত বিল তুলুন; না তোলা পর্যন্ত এই আগমনের বিপরীতে কোনো ফ্রেইট নেই। HIGH মাত্রায় অডিট হয়। মওকুফের মতো নয়: মওকুফ সেই বিলের জন্য যা সঠিক ছিল কিন্তু আমরা মাফ করার সিদ্ধান্ত নিয়েছি।',
  ],
  'freightFreightIndex.theLinesComeToBut': [
    'The lines come to {money} but the bill is {money2}. Part of this bill is attached to no line, so it will never be recovered as those units sell.',
    'লাইনগুলো মিলে হয় {money} কিন্তু বিল {money2}। এই বিলের একটি অংশ কোনো লাইনে যুক্ত নয়, তাই ইউনিটগুলো বিক্রি হলেও এটি কখনো উদ্ধার হবে না।',
  ],
  'freightFreightIndex.ourCostIsNotedAs': [
    'Our cost is noted as {money}, but no payment sits behind it.',
    'আমাদের খরচ {money} হিসেবে নোট করা, কিন্তু এর পেছনে কোনো পেমেন্ট নেই।',
  ],
  'freightRecordFreightModal.whatTheForwarderCharged': [
    'What the forwarder charged{span}',
    'ফরোয়ার্ডার যা চার্জ করেছে{span}',
  ],
  'freightRecordFreightModal.alreadyBilled': [' (already billed)', ' (ইতিমধ্যে বিল করা)'],
  'freightRecordFreightModal.convertedToRupeesAtThe': [
    ' — converted to rupees at the rate in force when this is recorded',
    ' — রেকর্ড করার সময় কার্যকর হারে রুপিতে রূপান্তরিত',
  ],
  'impersonationImpersonationReview.runningEndsIn': [
    'running {value} — ends in {value2}',
    'চলছে {value} — শেষ হবে {value2}-এ',
  ],
  'impersonationImpersonationReview.lastedThenEnded': [
    'lasted {value}, then ended',
    '{value} চলেছে, তারপর শেষ হয়েছে',
  ],
  'impersonationImpersonationReview.neverStarted': ['never started', 'কখনো শুরু হয়নি'],
  'impersonationImpersonationReview.ranItsFullAndExpired': [
    'ran its full {value} and expired',
    'পুরো {value} চলেছে এবং মেয়াদ শেষ হয়েছে',
  ],
  'inventoryUnitsUnitTracePanel.serial': ['Serial {span}', 'সিরিয়াল {span}'],
  'inventoryUnitsUnitTriageIndex.thresholdsArePerClientAnd': [
    "Thresholds are per client and overridable, so “stuck” means past {em} client's SLA. Retired units — written off or lost — are deliberately excluded from the totals: they are settled facts rather than work, and counting them would mean the queue never reaches zero.",
    'সীমা প্রতি ক্লায়েন্টে এবং ওভাররাইডযোগ্য, তাই “আটকে” মানে {em} ক্লায়েন্টের SLA পেরোনো। অবসরপ্রাপ্ত ইউনিট — অবলোপিত বা হারানো — ইচ্ছা করেই মোট থেকে বাদ: এগুলো কাজ নয়, নিষ্পত্তি হওয়া ঘটনা, আর এগুলো গুনলে কিউ কখনো শূন্যে পৌঁছাত না।',
  ],
  'liabilitiesLiabilitiesIndex.deliveryFees': ['Delivery fees', 'ডেলিভারি ফি'],
  'liabilitiesLiabilitiesIndex.returnFees': ['Return fees', 'রিটার্ন ফি'],
  'liabilitiesLiabilitiesIndex.inboundFreight': ['Inbound freight', 'ইনবাউন্ড ফ্রেইট'],
  'liabilitiesLiabilitiesIndex.instantPayFees': ['Instant-pay fees', 'ইনস্ট্যান্ট-পে ফি'],
  'liabilitiesLiabilitiesIndex.codCollection': ['COD collection', 'COD সংগ্রহ'],
  'liabilitiesLiabilitiesIndex.manualAdjustment': ['Manual adjustment', 'ম্যানুয়াল সমন্বয়'],
  'liabilitiesLiabilitiesIndex.debitedBySkydrop': ['Debited by Skydrop', 'Skydrop দ্বারা ডেবিট'],
  'liabilitiesLiabilitiesIndex.clientsOweMoreThanTheir': [
    '{length} clients owe more than their stock is worth',
    '{length}টি ক্লায়েন্ট তাদের স্টকের মূল্যের চেয়ে বেশি ধারে',
  ],
  'manualPlacementManualPlacementIndex.addressNotServed': [
    'Address not served',
    'ঠিকানায় সেবা নেই',
  ],
  'manualPlacementManualPlacementIndex.courierRefusedIt': [
    'Courier refused it',
    'কুরিয়ার প্রত্যাখ্যান করেছে',
  ],
  'manualPlacementManualPlacementIndex.courierUnreachable': [
    'Courier unreachable',
    'কুরিয়ারকে পাওয়া যায়নি',
  ],
  'manualPlacementManualPlacementIndex.replacedByHand': ['Replaced by hand', 'হাতে প্রতিস্থাপিত'],
  'manualPlacementManualPlacementIndex.sentByHand': ['Sent here by hand', 'হাতে এখানে পাঠানো'],
  'manualPlacementManualPlacementIndex.reasonNotRecorded': [
    'Reason not recorded',
    'কারণ রেকর্ড নেই',
  ],
  'ordersAdminRequestReturnDialog.bringBack': ['Bring {span} back?', '{span} ফেরত আনবেন?'],
  'ordersAdminRequestReturnDialog.theCourierCollectsItFrom': [
    'The courier collects it from the customer and returns it to the warehouse. It travels the same distance again, so {span} — a second delivery, on top of the one they already paid. Charged when the parcel arrives, not now.',
    'কুরিয়ার এটি গ্রাহকের কাছ থেকে সংগ্রহ করে ওয়্যারহাউসে ফেরত আনে। এটি আবার একই দূরত্ব পাড়ি দেয়, তাই {span} — তারা ইতিমধ্যে যা দিয়েছেন তার ওপর দ্বিতীয় ডেলিভারি। পার্সেল পৌঁছালে চার্জ হয়, এখন নয়।',
  ],
  'ordersConsigneePanel.fixedTheParcelIsAlready': [
    '{city} · {stateProvince} · {span} — fixed. The parcel is already sorted and routed on this pincode, so it cannot be sent somewhere else; only the street address can be corrected.',
    '{city} · {stateProvince} · {span} — স্থির। পার্সেল এই পিনকোডে আগে থেকেই সর্ট ও রুট করা, তাই অন্য কোথাও পাঠানো যায় না; শুধু রাস্তার ঠিকানা সংশোধন করা যায়।',
  ],
  'ordersCourierOpsPanel.afterFailedAttempt': [
    'after {span} failed attempt{value}',
    '{span}টি ব্যর্থ চেষ্টার পর{value}',
  ],
  'ordersCourierOpsPanel.voidedWithItsOrderWaybill': [
    'Voided with its order. Waybill cancelled with the courier on {span} UTC.',
    'অর্ডারের সাথে বাতিল হয়েছে। ওয়েবিল কুরিয়ারের কাছে {span} UTC-তে বাতিল হয়েছে।',
  ],
  'ordersCourierOpsPanel.voidedWithItsOrderBut': [
    'Voided with its order, but waybill {ident} is still live with the courier. Cancel it so the booking charge is credited back.',
    'অর্ডারের সাথে বাতিল হয়েছে, কিন্তু ওয়েবিল {ident} এখনও কুরিয়ারের কাছে সক্রিয়। বুকিং চার্জ ফেরত পেতে এটি বাতিল করুন।',
  ],
  'ordersForceMutationDialog.bypassesTheStateMachineMatrix': [
    'Bypasses the state-machine matrix. Currently: {span}',
    'স্টেট-মেশিন ম্যাট্রিক্স এড়িয়ে যায়। বর্তমানে: {span}',
  ],
  'ordersForceMutationDialog.iAcknowledgeTheDataIntegrity': [
    "I acknowledge the data-integrity risk: this bypass opts OUT of the saga's compensation guarantee. Stock side-effects on {span} are attempted but not enforced; transitioning away from {span2} leaves reservations intact (cleanup is the separate {span3} action). The order will carry {span4} permanently.",
    'আমি ডেটা-অখণ্ডতার ঝুঁকি স্বীকার করছি: এই বাইপাস স্যাগার ক্ষতিপূরণের গ্যারান্টি থেকে বেরিয়ে যায়। {span}-এর স্টক পার্শ্বপ্রভাব চেষ্টা করা হয় কিন্তু কার্যকর করা হয় না; {span2} থেকে সরে গেলে রিজার্ভেশন অক্ষত থাকে (পরিষ্কার করা আলাদা {span3} অ্যাকশন)। অর্ডার স্থায়ীভাবে {span4} বহন করবে।',
  ],
  'ordersForceMutationDialog.theOrderSStateMachine': [
    "{strong} The order's state machine, edit rules, and saga compensation are all opted out of. Use it only when normal flows can't reach the required state — and document why. A forced status has the same consequences as any other change except stock: customer and client emails, client webhooks, invoices and delivery-time billing fire for the status it lands on; it joins or leaves the call queue; a forced CONFIRMED gets a shipment (so it can be picked and booked); and a cancel voids an unpicked shipment and returns the delivery fee if the parcel never left with a courier. A waybill already issued is NOT cancelled with the courier.",
    '{strong} অর্ডারের স্টেট মেশিন, এডিট নিয়ম ও স্যাগা ক্ষতিপূরণ সবকিছু থেকে বেরিয়ে যায়। শুধু তখনই ব্যবহার করুন যখন স্বাভাবিক ফ্লো প্রয়োজনীয় অবস্থায় পৌঁছাতে পারে না — এবং কেন তা লিখে রাখুন। জোর করে বদলানো স্ট্যাটাসের পরিণতি স্টক ছাড়া অন্য যেকোনো পরিবর্তনের মতোই: যে স্ট্যাটাসে নামে তার জন্য গ্রাহক ও ক্লায়েন্টের ইমেইল, ক্লায়েন্টের ওয়েবহুক, ইনভয়েস ও ডেলিভারির সময়কার বিলিং চালু হয়; এটি কল কিউতে যোগ দেয় বা ছাড়ে; জোর করে CONFIRMED করলে একটি শিপমেন্ট পায় (যাতে পিক ও বুক করা যায়); এবং বাতিল করলে অ-পিক শিপমেন্ট বাতিল হয় এবং পার্সেল কুরিয়ারের সাথে না গিয়ে থাকলে ডেলিভারি ফি ফেরত যায়। ইতিমধ্যে ইস্যু করা ওয়েবিল কুরিয়ারের কাছে বাতিল হয় না।',
  ],
  'ordersManualPlacementPanel.recordAManualAwb': [
    'Record a manual AWB — {span}',
    'একটি ম্যানুয়াল AWB রেকর্ড করুন — {span}',
  ],
  'ordersManualPlacementPanel.cancelAsUnfulfillable': [
    'Cancel as unfulfillable — {span}',
    'পূরণ অসম্ভব হিসেবে বাতিল করুন — {span}',
  ],
  'ordersOrderActionsPanel.bypassTheStateMachineAnd': [
    'Bypass the state machine and edit rules. Audited {span}. The order will be marked with {span2} permanently — a flag that is set once and never cleared.',
    'স্টেট মেশিন ও এডিট নিয়ম এড়িয়ে যান। {span} হিসেবে অডিট হয়। অর্ডারে স্থায়ীভাবে {span2} চিহ্ন বসবে — একটি ফ্ল্যাগ যা একবারই বসে এবং কখনো সরানো হয় না।',
  ],
  'ordersOrderActionsPanel.releasedReservationS': [
    'Released {span} reservation(s).',
    '{span}টি রিজার্ভেশন ছাড়া হয়েছে।',
  ],
  'ordersOrderActionsPanel.qty': ['{span} · qty {span2}', '{span} · পরিমাণ {span2}'],
  'ordersOrderActionsPanel.customerRequested': ['Customer requested', 'গ্রাহক চেয়েছেন'],
  'ordersOrderActionsPanel.customerUnreachable': ['Customer unreachable', 'গ্রাহককে পাওয়া যায়নি'],
  'ordersOrderActionsPanel.wrongAddress': ['Wrong address', 'ভুল ঠিকানা'],
  'ordersOrderActionsPanel.outOfStock': ['Out of stock', 'স্টক নেই'],
  'ordersOrderActionsPanel.fakeOrder': ['Fake order', 'ভুয়া অর্ডার'],
  'ordersOrderActionsPanel.highRiskCustomer': ['High-risk customer', 'উচ্চ ঝুঁকির গ্রাহক'],
  'ordersOrderActionsPanel.duplicateOrder': ['Duplicate order', 'ডুপ্লিকেট অর্ডার'],
  'ordersOrderActionsPanel.noCourierAvailable': [
    'No courier available',
    'কোনো কুরিয়ার পাওয়া যায়নি',
  ],
  'ordersOrderActionsPanel.clientRequested': ['Client requested', 'ক্লায়েন্ট চেয়েছেন'],
  'ordersOrderActionsPanel.other': ['Other', 'অন্যান্য'],
  'ordersOrderShipmentsSection.awb': ['AWB {span}', 'AWB {span}'],
  'ordersResellerMoneyPanel.deliveryFee': ['Delivery fee', 'ডেলিভারি ফি'],
  'ordersResellerMoneyPanel.returnFee': ['Return fee', 'রিটার্ন ফি'],
  'ordersResellerMoneyPanel.customerReturnFee': ['Customer return fee', 'গ্রাহকের রিটার্ন ফি'],
  'ordersResellerMoneyPanel.takenBack': ['Taken back {value}', 'ফেরত নেওয়া {value}'],
  'ordersResellerMoneyPanel.credited': ['Credited {value}', 'ক্রেডিট দেওয়া {value}'],
  'ordersResellerMoneyPanel.due': ['Due {value}', 'বকেয়া {value}'],
  'ordersResellerOrderPanel.deliveryFee': ['Delivery fee', 'ডেলিভারি ফি'],
  'ordersResellerOrderPanel.returnFee': ['Return fee', 'রিটার্ন ফি'],
  'ordersResellerOrderPanel.customerReturnFee': ['Customer return fee', 'গ্রাহকের রিটার্ন ফি'],
  'ordersResellerOrderPanel.codFee': ['COD fee', 'COD ফি'],
  'ordersResellerOrderPanel.codTax': ['COD tax', 'COD কর'],
  'ordersResellerOrderPanel.instantPayFee': ['Instant Pay fee', 'Instant Pay ফি'],
  'ordersResellerOrderPanel.days': ['{label} (+{days} days)', '{label} (+{days} দিন)'],
  'pnlPnlIndex.entries': ['entries', 'এন্ট্রি'],
  'pnlPnlIndex.entry': ['entry', 'এন্ট্রি'],
  'pnlPnlIndex.ofLegCostsAcrossSit': [
    '{strong} of leg costs across {count} {value} sit in operating expenses with nothing to attribute them to. {note}',
    '{strong} লেগ খরচ {count}টি {value} জুড়ে এমনভাবে অপারেটিং খরচে আছে যে সেগুলোর কিছুর সাথে যুক্ত নেই। {note}',
  ],
  'pnlCarryForwardCarryForwardIndex.netChange': [
    'Net {delta} · {count} change{value}',
    'নিট {delta} · {count}টি পরিবর্তন{value}',
  ],
  'pnlCarryForwardCarryForwardIndex.notClosedYet': ['not closed yet', 'এখনও বন্ধ হয়নি'],
  'pnlCarryForwardCarryForwardIndex.withTheMonthsThatExisted': [
    ', with the months that existed before carry-forward',
    ', ক্যারি-ফরওয়ার্ডের আগে থাকা মাসগুলোসহ',
  ],
  'pnlCarryForwardCarryForwardIndex.scheduledClose': ['Scheduled close', 'নির্ধারিত ক্লোজ'],
  'pnlCarryForwardCarryForwardIndex.scheduledCloseProvisional': [
    'Scheduled close (provisional)',
    'নির্ধারিত ক্লোজ (অস্থায়ী)',
  ],
  'pnlCarryForwardCarryForwardIndex.backfill': ['Backfill', 'ব্যাকফিল'],
  'pnlCarryForwardCarryForwardIndex.closedByHand': ['Closed by hand', 'হাতে বন্ধ করা'],
  'pnlCarryForwardCarryForwardIndex.aNightlyJob': ['A nightly job', 'একটি রাতের কাজ'],
  'pricingChargesBackfillCard.order': [
    '{value} {span} order{value2}',
    '{value}টি {span} অর্ডার{value2}',
  ],
  'pricingChargesBackfillCard.thePreviewFoundOrderTo': [
    'The preview found {span} order{value} to bill, totalling {money}.',
    'প্রিভিউ বিল করার জন্য {span}টি অর্ডার{value} পেয়েছে, মোট {money}।',
  ],
  'pricingChargesBackfillCard.billedHadNothingToBill': [
    '— {billed} billed ({money}), {skipped} had nothing to bill, {failed} failed',
    '— {billed}টি বিল হয়েছে ({money}), {skipped}টির বিল করার কিছু ছিল না, {failed}টি ব্যর্থ',
  ],
  'reattemptRequestsReattemptRequestsIndex.extra': [
    '{span} {span2} extra {value}',
    '{span} {span2}টি অতিরিক্ত {value}',
  ],
  'remittancesPayoutInstructionPanel.noSingleAccountHoldsOn': [
    'No single {currency} account holds {money} on its own. Move money between our accounts on Treasury first — a payout leaves ONE account, so the total across all of them is not the test.',
    'কোনো একটি {currency} অ্যাকাউন্টে একাই {money} নেই। আগে ট্রেজারিতে আমাদের অ্যাকাউন্টগুলোর মধ্যে অর্থ সরান — একটি পেআউট একটি অ্যাকাউন্ট থেকেই যায়, তাই সবগুলোর মোট পরীক্ষা নয়।',
  ],
  'remittancesRemittanceFormModal.leavesOurAccountInAll': [
    'Leaves our account in all: {money} — the payout plus the fee.',
    'সব মিলিয়ে আমাদের অ্যাকাউন্ট ছাড়ে: {money} — পেআউট ও ফি।',
  ],
  'remittancesRemittanceFormModal.theWalletHoldsSoIs': [
    'The wallet holds {money}, so {money2} is more than we owe this client. The server will refuse it (INSUFFICIENT_WALLET_BALANCE). Note this is capped by the WALLET, not by what we hold for them in the paying account — paying beyond that draws on our own capital, which is normal.',
    'ওয়ালেটে আছে {money}, তাই {money2} এই ক্লায়েন্টকে আমরা যা ধারি তার চেয়ে বেশি। সার্ভার তা প্রত্যাখ্যান করবে (INSUFFICIENT_WALLET_BALANCE)। লক্ষ্য করুন এটি ওয়ালেট দ্বারা সীমিত, পরিশোধকারী অ্যাকাউন্টে তাদের জন্য আমরা যা ধরে রেখেছি তা দ্বারা নয় — এর বেশি পরিশোধ আমাদের নিজস্ব মূলধন থেকে নেয়, যা স্বাভাবিক।',
  ],
  'remittancesRemittanceFormModal.thisRequestAskedForPaying': [
    'This request asked for {money}. Paying {money2} will {span} — it stays in the queue for whoever settles the rest.',
    'এই অনুরোধে {money} চাওয়া হয়েছিল। {money2} পরিশোধ করলে {span} — বাকিটা যিনি নিষ্পত্তি করবেন তাঁর জন্য কিউতে থাকে।',
  ],
  'resellerStoresStoreIdStoreWalletPanel.clientSetOurCap': [
    'Client set {money}; our cap {money2}.',
    'ক্লায়েন্ট ঠিক করেছেন {money}; আমাদের সীমা {money2}।',
  ],
  'resellerStoresStoreIdPage.versionPublished': [
    'Version {span}, published {value} —',
    'সংস্করণ {span}, প্রকাশিত {value} —',
  ],
  'resellerStoresAnalysisPage.ownGroup': [
    'own {money} · group {money2}',
    'নিজস্ব {money} · গ্রুপ {money2}',
  ],
  'resellerStoresAnalysisPage.orders': ['{span} orders', '{span}টি অর্ডার'],
  'rolesRoleEditor.ofPermissions': [
    '{span} of {span2} permissions',
    '{span2}টি অনুমতির মধ্যে {span}টি',
  ],
  'sellerWalletsIdSellerWalletDetail.thisAccountMustLeaveIn': [
    'This account must leave {money} in the wallet — it is the only security we hold against an unpaid delivery fee.',
    'এই অ্যাকাউন্টকে ওয়ালেটে {money} রাখতে হবে — অপরিশোধিত ডেলিভারি ফি-র বিরুদ্ধে এটিই আমাদের একমাত্র জামানত।',
  ],
  'sellersRestrictionPanel.balanceLiftsAtStillNeeded': [
    'Balance {money} · lifts at {money2} · still needed {money3}',
    'ব্যালান্স {money} · {money2}-এ উঠে যাবে · এখনও দরকার {money3}',
  ],
  'sellersSellerSettingsSection.currently': [
    'Currently {strong} ({value}). {code}',
    'বর্তমানে {strong} ({value})। {code}',
  ],
  'settingsSettingsIndex.other': ['Other — {value}', 'অন্যান্য — {value}'],
  'settlementsRecordSettlementModal.theFileSaysUtrCollected': [
    'The file says: UTR {span} · collected {money} · kept back {money2} · remitted {money3}',
    'ফাইলে বলা আছে: UTR {span} · সংগৃহীত {money} · আটকে রাখা {money2} · পাঠানো {money3}',
  ],
  'settlementsRecordSettlementModal.allocatedOfReceived': [
    'Allocated {money} of {money2} received',
    '{money2} প্রাপ্তির মধ্যে {money} বরাদ্দ',
  ],
  'shiprocketShiprocketOpsIndex.shiprocketIsTakingNewParcels': [
    'Shiprocket is taking new parcels but answering from a STUB. A booking here would come back with a waybill nobody issued. Either set{code}, or switch the courier off for new parcels on /courier-accounts.',
    'Shiprocket নতুন পার্সেল নিচ্ছে কিন্তু একটি STUB থেকে উত্তর দিচ্ছে। এখানে একটি বুকিং এমন ওয়েবিলসহ ফিরবে যা কেউ ইস্যু করেনি। হয় সেট করুন{code}, নয়তো /courier-accounts-এ নতুন পার্সেলের জন্য কুরিয়ারটি বন্ধ করুন।',
  ],
  'staffStaffRolesDialog.oneOfTheseGrantsThe': [
    '{strong} One of these grants the whole catalogue, including permissions added later.',
    '{strong} এর একটি পুরো ক্যাটালগ দেয়, পরে যোগ হওয়া অনুমতিসহ।',
  ],
  'staffStaffRolesDialog.togetherTheseGrantOfPermissions': [
    'Together these grant {span} of {span2} permissions.',
    'একসাথে এগুলো {span2}টির মধ্যে {span}টি অনুমতি দেয়।',
  ],
  'staffStaffRolesDialog.togetherTheseGrantPermission': [
    'Together these grant {span} permission{value}.',
    'একসাথে এগুলো {span}টি অনুমতি{value} দেয়।',
  ],
  'systemIssuesSystemIssuesIndex.mAgo': ['{mins}m ago', '{mins} মিনিট আগে'],
  'systemIssuesSystemIssuesIndex.hAgo': ['{hours}h ago', '{hours} ঘণ্টা আগে'],
  'systemIssuesSystemIssuesIndex.daysAgo': ['{value} days ago', '{value} দিন আগে'],
  'systemCapacityCapacityMonitor.toAddInstancesRaiseIn': [
    'To add instances: raise {code} in settings so the connection gauge stays honest, and start every additional process with {code2} so only one owns the background queues. Two processes running the same crons would double every sweep.',
    'ইন্সট্যান্স যোগ করতে: সংযোগ গেজ সৎ রাখতে সেটিংসে {code} বাড়ান, এবং প্রতিটি অতিরিক্ত প্রসেস {code2} দিয়ে শুরু করুন যাতে শুধু একটি ব্যাকগ্রাউন্ড কিউয়ের মালিক হয়। একই ক্রন চালানো দুটি প্রসেস প্রতিটি সুইপ দ্বিগুণ করবে।',
  ],
  'ticketsAdminTicketDetail.asAtOrder': [
    'As at {value} · order {span} · {paymentMode}',
    '{value} অনুযায়ী · অর্ডার {span} · {paymentMode}',
  ],
  'ticketsAdminTicketDetail.transferRetail': [
    '· transfer ₹{transferTotalInr} · retail ₹{retailTotalInr}',
    '· ট্রান্সফার ₹{transferTotalInr} · খুচরা ₹{retailTotalInr}',
  ],
  'ticketsAdminTicketDetail.net': ['{span} net ₹{netInr} {span2}', '{span} নিট ₹{netInr} {span2}'],
  'ticketsStoreDisputeSettle.owesTheClient': [
    '{store} owes the client',
    '{store} ক্লায়েন্টকে ধারে',
  ],
  'ticketsStoreDisputeSettle.theClientOwes': [
    'the client owes {store}',
    'ক্লায়েন্ট {store}-কে ধারে',
  ],
  'ticketsTicketCourierPanel.sentByHand': [' — sent by hand', ' — হাতে পাঠানো'],
  'topupsTopupsIndex.ref': ['· ref {span}', '· রেফ {span}'],
  'treasuryReconcileModal.ourBookSaysIs': ['Our book says {money} is', 'আমাদের বই বলছে {money}'],
  'treasuryReconcileModal.inThisAccount': ['in this account.', 'এই অ্যাকাউন্টে আছে।'],
  'treasuryReconcileModal.anAdjustmentOfWillBe': [
    'An adjustment of {money} will be posted against {value}.',
    '{value}-এর বিপরীতে {money}-এর একটি সমন্বয় পোস্ট করা হবে।',
  ],
  'treasuryReconcileModal.thisIsTheAccountS': [
    "This is the account's {strong}",
    'এটি অ্যাকাউন্টের {strong}',
  ],
  'treasuryTransferModal.theClientWouldBeCredited': [
    'The client would be credited {money} and the remainder booked to us.',
    'ক্লায়েন্টকে {money} ক্রেডিট দেওয়া হবে এবং বাকিটা আমাদের নামে বুক হবে।',
  ],
  'treasuryTreasuryIndex.oursHeld': [
    'Ours {money} · held {money2}',
    'আমাদের {money} · ধরে রাখা {money2}',
  ],
  'warehouseBinsBinLinePicker.unnamedProduct': ['Unnamed product', 'নামহীন পণ্য'],
  'warehouseBinsBinLinePicker.batchOnHand': [
    '{sku}{name}{variant} · batch {batchCode} · {qtyOnHand} on hand',
    '{sku}{name}{variant} · ব্যাচ {batchCode} · হাতে {qtyOnHand}',
  ],
  'warehouseBinsBinOpsPanel.abandoningThisWarehouseSShelving': [
    'Abandoning this warehouse’s shelving altogether? {link} — destructive, two-step, and backed up first.',
    'এই ওয়্যারহাউসের শেলফিং পুরোপুরি ছেড়ে দিচ্ছেন? {link} — ধ্বংসাত্মক, দুই ধাপে, এবং আগে ব্যাকআপ নেওয়া।',
  ],
  'warehouseBinsBinOpsPanel.notPickable': [
    '{code} — {type}, not pickable',
    '{code} — {type}, পিক করা যায় না',
  ],
  'warehouseCollapseBinCollapseIndex.mergesEveryShelfIntoA': [
    'Merges every shelf into {code}. A backup of the layout is taken first, and the goods keep selling while it is being put back — so a restore is a head start, not a rewind.',
    'প্রতিটি শেলফ {code}-এ মিশিয়ে দেয়। আগে বিন্যাসের একটি ব্যাকআপ নেওয়া হয়, এবং ফিরিয়ে দেওয়ার সময়ও মালপত্র বিক্রি হতে থাকে — তাই রিস্টোর একটি শুরু, পিছিয়ে যাওয়া নয়।',
  ],
  'warehouseCollapseBinCollapseIndex.oneIsTakenAutomaticallyBefore': [
    'One is taken automatically before every collapse, BEFORE anything moves — a crash between the two leaves a complete backup and an untouched warehouse. They are swept once they expire; how long they are kept is the {code} setting, and each row below shows the date its own copy goes.',
    'প্রতিটি গুটিয়ে ফেলার আগে, কিছু সরার আগে, একটি স্বয়ংক্রিয়ভাবে নেওয়া হয় — দুটোর মাঝে ক্র্যাশ হলে একটি সম্পূর্ণ ব্যাকআপ এবং অক্ষত ওয়্যারহাউস থাকে। মেয়াদ শেষ হলে এগুলো সুইপ হয়; কতদিন রাখা হয় তা {code} সেটিং, আর নিচের প্রতিটি সারি দেখায় তার নিজস্ব কপি কখন যাবে।',
  ],
  'warehouseCollapseBinCollapseIndex.couldNotBe': [
    '{skippedLinesLength} could not be:',
    '{skippedLinesLength}টি পারা যায়নি:',
  ],
  'warehouseCollapseBinCollapseIndex.stockSellsBetweenACollapse': [
    'Stock sells between a collapse and a restore, so this is expected rather than a fault: the goods that are still here went back where they were.',
    'গুটিয়ে ফেলা ও রিস্টোরের মাঝে স্টক বিক্রি হয়, তাই এটি প্রত্যাশিত, ত্রুটি নয়: যে মালপত্র এখনও এখানে আছে তা যেখানে ছিল সেখানে ফিরে গেছে।',
  ],
  'warehouseCollapseBinCollapseIndex.whereEachThingWasIs': [
    '{strong} Where each thing was is then only in the backup above. Bins a picker can never reach are left alone — hold, damaged, quarantine, and goods still in transit between two of our warehouses. Those are about not selling stock rather than finding it, and sweeping them into FLOOR would put broken or not-yet-arrived goods into the pickable pool.',
    '{strong} প্রতিটি জিনিস কোথায় ছিল তা তখন শুধু ওপরের ব্যাকআপে থাকে। যে বিনে পিকার কখনো পৌঁছাতে পারেন না তা অক্ষত থাকে — হোল্ড, ক্ষতিগ্রস্ত, কোয়ারেন্টাইন, এবং আমাদের দুই ওয়্যারহাউসের মাঝে এখনও পথে থাকা মালপত্র। এগুলো স্টক খুঁজে পাওয়ার নয়, বিক্রি না করার জন্য, আর এগুলো FLOOR-এ মিশিয়ে দিলে ভাঙা বা এখনও না পৌঁছানো মালপত্র পিকযোগ্য পুলে ঢুকে যেত।',
  ],
  'warehouseCollapseBinCollapseIndex.twoStepsAndTheFirst': [
    'Two steps, and the first moves nothing: it reports how many bins and units WOULD merge and emails a six-digit code to you. You then type that code and this warehouse’s own code, {code}, exactly.',
    'দুই ধাপ, এবং প্রথমটি কিছু সরায় না: কতগুলো বিন ও ইউনিট মিশে যেত তা জানায় এবং আপনাকে একটি ছয় অঙ্কের কোড ইমেইল করে। তারপর সেই কোড এবং এই ওয়্যারহাউসের নিজস্ব কোড, {code}, হুবহু টাইপ করুন।',
  ],
  'warehouseCollapseBinCollapseIndex.wouldMergeIntoFloor': [
    '{strong} would merge into FLOOR.',
    '{strong} FLOOR-এ মিশে যেত।',
  ],
  'warehouseCollapseBinCollapseIndex.aSixDigitCodeHas': [
    'A six-digit code has been emailed to {code}. It is good until {value}.',
    '{code}-এ একটি ছয় অঙ্কের কোড ইমেইল করা হয়েছে। এটি {value} পর্যন্ত বৈধ।',
  ],
  'warehouseConsignmentsIdLabelSheet.labelS': [
    '{labelsLength} label(s) — {span}',
    '{labelsLength}টি লেবেল — {span}',
  ],
  'warehouseHandoverHandoverBench.putTheBoxAsideAnd': [
    'Put the box aside and get an admin. They clear it on {link}, after checking whether there are two of them.',
    'বাক্সটি আলাদা করে রাখুন এবং একজন অ্যাডমিনকে ডাকুন। দুটি আছে কি না দেখে তাঁরা {link}-এ এটি পরিষ্কার করেন।',
  ],
  'warehouseHandoverHandoverBench.noVanComingRetryA': [
    'No van coming? {link} — retry a failed day or ask for one by hand.',
    'কোনো ভ্যান আসছে না? {link} — একটি ব্যর্থ দিন আবার চেষ্টা করুন বা হাতে একটি চান।',
  ],
  'warehouseHandoverHandoverQueue.waitingForAVan': [
    '{span} waiting for a van',
    'ভ্যানের অপেক্ষায় {span}',
  ],
  'warehousePackPackQueueList.showingOldest': [
    'Showing the oldest {shown}. Scan any label to start on it.',
    'সবচেয়ে পুরোনো {shown}টি দেখানো হচ্ছে। যেকোনো লেবেল স্ক্যান করে শুরু করুন।',
  ],
  'warehousePackPackQueueList.waitingToBePacked': [
    '{span} waiting to be packed',
    'প্যাক হওয়ার অপেক্ষায় {span}',
  ],
  'warehousePackPackQueueList.noPrintedLabelYetA': [
    '{unlabelled} {value} no printed label yet — a box is opened by scanning one, so print from {link} first.',
    '{unlabelled}টি {value} এখনও কোনো ছাপা লেবেল নেই — একটি স্ক্যান করেই বাক্স খোলা হয়, তাই আগে {link} থেকে ছাপুন।',
  ],
  'warehousePackPackStation.putTheBoxAsideAnd': [
    'Put the box aside and get an admin. They clear it on {link}, after checking whether there are two of them.',
    'বাক্সটি আলাদা করে রাখুন এবং একজন অ্যাডমিনকে ডাকুন। দুটি আছে কি না দেখে তাঁরা {link}-এ এটি পরিষ্কার করেন।',
  ],
  'warehousePackPackStation.boxOpenOnOfScanned': [
    'Box open on {span} — {span2} of {span3} scanned',
    '{span}-এ বাক্স খোলা — {span3}-এর মধ্যে {span2}টি স্ক্যান হয়েছে',
  ],
  'warehousePackPackStation.oneStepLeftOn': [
    'One step left on {span}',
    '{span}-এ আর একটি ধাপ বাকি',
  ],
  // The IDLE deadline, as a clock time. It slides forward on every scan,
  // so the sentence is about nobody scanning — not about the clock running
  // out on work in progress.
  'warehousePackPackStation.ifNobodyScansThisBox': [
    'If nobody scans, this box frees itself at {span}',
    'কেউ স্ক্যান না করলে {span}-এ বাক্সটি নিজেই ছেড়ে যাবে',
    'कोई स्कैन न करे तो {span} पर यह डिब्बा अपने आप छूट जाएगा',
  ],
  'warehousePickPickStation.shipment': ['Shipment {span}', 'শিপমেন্ট {span}'],
  'warehousePrintingPrintingStation.lineToWalk': [
    '{span} — {span2} line{value} to walk.',
    '{span} — হেঁটে তোলার {span2}টি লাইন{value}।',
  ],
  'warehouseReceiveReceiveDetailView.batch': ['batch {span}', 'ব্যাচ {span}'],
  'warehouseReceiveReceiveDetailView.bin': ['bin {span}', 'বিন {span}'],
  'warehouseReceiveReceiveDetailView.recorded': [
    '{check} recorded: {span}',
    '{check} রেকর্ড হয়েছে: {span}',
  ],
  'warehouseReceiveReceiveDetailView.itsOnlyLocationsAreOnes': [
    'Its only locations are ones stock cannot be shelved in. {link} and reload.',
    'এর একমাত্র লোকেশনগুলোতে স্টক শেলফে রাখা যায় না। {link} এবং রিলোড করুন।',
  ],
  'warehouseReceiveReceiveDetailView.ofProductSHaveA': [
    '{clipboardCheck} {span} of {span2} product(s) have a recorded count at {code}. A variance does not block — it is recorded on the receipt.',
    '{clipboardCheck} {code}-এ {span2}টি পণ্যের মধ্যে {span}টির গণনা রেকর্ড আছে। গরমিল আটকায় না — রিসিপ্টে রেকর্ড হয়।',
  ],
  'warehouseRtoAwaitingReturns.turningAround': ['turning around', 'ঘুরে যাচ্ছে'],
  'warehouseRtoAwaitingReturns.onItsWayBack': ['on its way back', 'ফেরার পথে'],
  'warehouseRtoAwaitingReturns.handedBack': ['handed back', 'ফেরত দেওয়া হয়েছে'],
  'warehouseRtoPutawayPanel.inHoldNotYetSellable': [
    'In hold — not yet sellable ({span})',
    'হোল্ডে — এখনও বিক্রয়যোগ্য নয় ({span})',
  ],
  'warehouseRtoPutawayPanel.in': ['{span} · {span2} · in {span3}', '{span} · {span2} · {span3}-এ'],
  'warehouseRtoRtoStation.shipment': ['Shipment {span}', 'শিপমেন্ট {span}'],
  'warehouseRtoRtoStation.lineS': ['{span} line(s)', '{span}টি লাইন'],
  'authAcceptInvitationAcceptInvitationForm.thisInvitationHasAlreadyBeen': [
    'This invitation has already been used',
    'এই আমন্ত্রণ ইতিমধ্যে ব্যবহার করা হয়েছে',
  ],
  'authAcceptInvitationAcceptInvitationForm.thisInvitationHasExpired': [
    'This invitation has expired',
    'এই আমন্ত্রণের মেয়াদ শেষ হয়েছে',
  ],
  'authAcceptInvitationAcceptInvitationForm.thisInvitationWasWithdrawn': [
    'This invitation was withdrawn',
    'এই আমন্ত্রণ প্রত্যাহার করা হয়েছে',
  ],
  'authAcceptInvitationAcceptInvitationForm.thisInvitationLinkIsNot': [
    'This invitation link is not valid',
    'এই আমন্ত্রণ লিংক বৈধ নয়',
  ],
  'barcodeCamera.youCanTypeOrScan': [
    ' You can type or scan the code into the field instead.',
    ' আপনি বরং কোডটি ঘরে টাইপ বা স্ক্যান করতে পারেন।',
  ],
  'settingGuideUi.thisIsWhatIsSet': [
    'This is what is set now. It is not one of the choices listed.',
    'এটি এখন সেট করা আছে। এটি তালিকাভুক্ত বিকল্পগুলোর কোনোটি নয়।',
  ],
  'settingGuideUi.pickOneOfTheOther': [
    'Pick one of the other choices to change it, or leave it as it is.',
    'বদলাতে অন্য একটি বিকল্প বেছে নিন, অথবা যেমন আছে থাকতে দিন।',
  ],
  'warehouseRtoPutawayPanel.suggestedRich': [
    'suggested {span} {span2}',
    'প্রস্তাবিত {span} {span2}',
  ],
  'costSyncShiprocketCostSection.switchedOffCap': ['Switched off', 'বন্ধ'],
  'expensesExpenseModal.referenceRich': ['Reference: {span}', 'রেফারেন্স: {span}'],
  'expensesExpenseModal.consignmentRich': ['Consignment: {span}', 'কনসাইনমেন্ট: {span}'],
  'pnlCarryForwardCarryForwardIndex.godModeReLockLabel': [
    'God mode re-lock',
    'God mode পুনরায় লক',
  ],
  'ordersForceMutationDialog.typeToConfirmRich': [
    'Type {span} to confirm',
    'নিশ্চিত করতে {span} টাইপ করুন',
  ],
  'rolesRolesIndex.roleCountRich': ['{span} role{value}', '{span}টি ভূমিকা{value}'],
});

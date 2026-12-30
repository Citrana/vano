# Payments, plans and billing

The reference for how Shopvano's subscriptions and payments work. **Keep it in
sync with the code**: any change to payments, plans, trials, limits,
providers, checkout, the scheduled jobs or billing admin updates this file
in the same commit, with a dated entry in the change log below
(see CLAUDE.md "Billing").

**Last updated: 2026-12-30 10:00 CAT (UTC+02:00)**

## Change log

Newest first. Format: `YYYY-MM-DD HH:MM TZ — what changed (files)`.

- **2026-12-30 10:00 CAT (UTC+02:00)**: **checkout page and open-payment rule**. `startCheckout` now reuses
  an open payment only while it is `created` (a double click); one already sent to the provider is
  cancelled and a fresh payment (fresh Paystack page) opens, because a used Paystack link bounces the
  buyer straight back. The shared helper `beginCheckout` prices everything; new `billing.restartCheckout`
  ("Start over": closes the open payment, reopens the same plan / period / method, priced again on the
  server). `billing.payment` also returns `currentPeriodEnd` and `attempts` (earlier cancelled / failed /
  expired payments for the same plan and period in the 24 h before this one). The checkout page shows the
  plan, period, discount, credit, method, dates, reference and a status line, with Start over and Change
  plan or period. (`convex/billing.ts`, `checkout-view.tsx`, `checkout-summary.tsx`)
- **2026-12-30 08:30 CAT (UTC+02:00)**: **Paystack return fix**. `callback_url` pointed at the old
  `/dashboard/settings/plan/checkout/<id>` (404), so the checkout page never ran `confirmReturn`
  and a paid payment stayed Pending locally. It is now `/dashboard/plan/checkout/<id>`; plan
  emails, reminders and notifications use `/dashboard/plan` too. A paid return sends the seller to
  Payment history (`checkout-view.tsx`). (`payments/paystack.ts`, `checkout-view.tsx`)
- **2026-12-29 22:20 CAT (UTC+02:00)**: **multi-month plans** (1 / 3 / 6 / 12 months). Rules only in
  `convex/lib/billingPeriods.ts` (30 days a month, 12 months = 365; `periodTerms`: total rounded to
  whole currency units, never above the list price). The super admin sets a percent discount
  (whole, 0–90) and on / off per period in **Plans & features → Billing periods**
  (`planConfig.billingPeriods`, `admin.plans.updatePeriods`, audit `plans.periodUpdated`, live price
  preview); 1 month is always on at 0 %; 3 / 6 / 12 start **off**, so nothing changes until set. It
  **replaces `yearlyMinor`** (field kept, ignored; the pricing page now says "Save up to N%").
  `billing.startCheckout` takes `period` (default 1), the server prices it from the config and
  refuses an off period (`PERIOD_UNAVAILABLE`); `payments` stores `periodMonths`, `periodDays`,
  `discountPercent`, `listMinor` (absent on older rows = 1 month, 0 %). `quotePurchase` /
  `applyPurchase` take `PurchaseTerms { days, totalMinor }`; `applyEvent` applies the **stored**
  terms (`lib/paymentTerms.ts`), so a later admin change never alters a priced purchase. Paystack
  metadata carries `period` and `chargeMatches` compares it (with amount, currency, payment, shop,
  plan): a mismatch is `charge_mismatch`, never applied. **Pro → Business credit**: new
  `subscriptions.paidMinor` (what the paid window is worth: paid + credit carried in); credit =
  `paidMinor × paidDaysLeft / window days` in whole units, so a discounted year is credited at what
  was paid, not at the monthly price; rows without `paidMinor` keep the old rule (monthly price ×
  days / 30, ≤ 30 days). `paidDaysLeft` is bounded by the paid window, not 30. Renewal reminders
  (7 / 3 / 1 days) key on `periodEnd`, so they work for any length. Receipt email, payment history,
  receipt dialog, checkout page, audit details and `/admin/payments` (Period column and filter) show
  the period and discount. Seller dialog: `PeriodPicker` (total, monthly equivalent, "You save",
  "Best value"). No refund logic added.

- **2026-12-29 18:20 CAT (UTC+02:00)**: **`qrShareImages` is now enforced** (Pro and up, seed
  unchanged): colours, frames, logo, SVG and poster / sticker downloads of the shop QR code
  (`convex/shopQr.ts`, `hasFeature` / `requireCan`); the basic code (default colours, shop name,
  PNG) is on every plan. A downgrade shows the basic code and keeps the saved design. No payment,
  price or period rule changed.

- **2026-12-29 17:00 CAT (UTC+02:00)**: **Plan & billing split into two tabs**, *Plan*
  (`/dashboard/plan`: current plan, plans, pay / extend / upgrade) and *Payment history*
  (`/dashboard/plan/history`), declared in `SELLER_TABS.plan`; the menu item stays highlighted
  on both and on checkout. No payment, receipt, webhook or plan rule changed; checkout and
  Paystack return URLs are unchanged. The history now uses the shared `DataTable` (status
  pills All / Paid / Pending / Failed-Cancelled in the address, numbered pages, stacked phone
  rows, a row opens in place with the receipt lines, Receipt button on paid rows, "Test payment"
  label). **Display only**: a `created` / `pending` payment started more than 1 hour ago reads
  "Expired" in the history and no longer counts as Pending, and the "payment in progress"
  banner shows only on the Plan tab while that payment is under 1 hour old. The stored row is
  untouched, so a payment Paystack verifies later is still applied by `applyEvent` as before
  (and then shows Paid). Rules only in `convex/lib/paymentHistory.ts` (`PENDING_WINDOW_MS`,
  `isInProgress`, `displayStatus`, `matchesFilter`); `billing.payments` takes `filter` and the
  browser `now`, `billing.mine` returns `openPaymentStartedAt`.

- **2026-12-29 09:00 CAT (UTC+02:00)**: **revenue cards on `/admin/payments`** (read-only; no
  payment, plan or limit rule changed). New permission `billing.viewStats` (super admins
  only by default). `admin.billing.stats` computes, per currency (never mixed): money
  received, paid payments (+ shops), failed / cancelled (count + amount), pending (flagged
  when older than 1 hour), expected renewals (active paid shops ending within 7 days × the
  plan's monthly price), Pro / Business revenue, average payment, success rate (succeeded
  of finished payments). Period: this month (default), today, 7 days, all time (UTC days).
  Rules only in `convex/lib/paymentStats.ts`. **Test payments are left out by default**
  ("Include test payments" switch, also hides them in the table): mock is always test; new
  payments store `payments.testMode` (mock, or Paystack with an `sk_test` key, set in
  `startCheckout`); older Paystack payments have no flag and count as live. The table gains
  a payment-method filter (M-Pesa / Card). The stats read at most 5,000 payments of the period.

- **2026-12-28 20:15 CAT (UTC+02:00)**: the Plan page left Settings and is now its own
  seller menu item, **Plan & billing** (just above Settings, card icon, plan + days left under
  the label). Address change only, no payment, plan or limit rule changed:
  `/dashboard/settings/plan` → `/dashboard/plan` (checkout: `/dashboard/plan/checkout/<id>`).
  The old addresses (incl. `/dashboard/billing`) redirect permanently with their query string
  (`?upgrade=`, `?keep=`, Paystack's `?reference=`), so emails, notifications and the Paystack
  `callback_url` still pointing at `/dashboard/settings/plan/...` keep working. Access is
  unchanged (`ownBilling.manage`, owner only).

- **2026-12-28 19:55 CAT (UTC+02:00)**: the plan dialog's pay button became a **country +
  payment-method picker** (section 16): the buyer picks a country, then logo + name buttons
  for that country's methods (Kenya: M-Pesa, Card; other countries: "Not available yet,
  contact us"). The method restricts the hosted page's channel (M-Pesa = `mobile_money`,
  Card = `card`). The only list is `convex/lib/paymentMethods.ts`; `payments.country` /
  `payments.method` are stored (optional); `startCheckout` takes optional `country` +
  `method` and refuses an unlisted pair (`PAYMENTS_UNAVAILABLE`). The provider's name is no
  longer shown anywhere in the UI (guard test `src/lib/provider-name-guard.test.ts`).
  Amount, plan, webhook, `applyEvent` and receipts are unchanged. Files:
  `convex/lib/paymentMethods.ts`, `convex/{billing,schema}.ts`, `convex/payments/{core,provider,paystack}.ts`,
  `src/features/billing/payment-method-picker.tsx`, `plan-change-dialog.tsx`, `checkout-view.tsx`,
  `payment-history.tsx`, `messages/*.json`.

- **2026-12-28 19:20 CAT (UTC+02:00)**: **Paystack (Kenya, KES) replaces the mock as the
  real provider**, test keys first (section 16). New provider `convex/payments/paystack.ts`
  (`paystack` in `PROVIDER_IDS`), chosen whenever `PAYSTACK_SECRET_KEY` is set (it wins
  over the mock, which stays development-only); webhook `POST /paystack/webhook`
  (signature, then Paystack's verify API); `ProviderEvent.charged` + `applyEvent` refuse a
  success whose amount, currency, payment, shop or plan differ (`charge_mismatch`); a verified
  success after a failed / cancelled / expired Paystack payment is still applied once
  (`lateSuccess`); `billing.confirmReturn` asks Paystack on return; receipt dialog in the payment
  history; "Test payment" label for `sk_test` keys; **renewal reminders** (email +
  notification at 7, 3 and 1 days left, table `renewalReminders`, daily cron
  `renewalReminderJobs.run`); pricing and plan dialog say "M-Pesa or card". Plan rules
  unchanged (30 days, credit on Pro → Business, 3 grace days, downgrades). Files:
  `convex/payments/{paystack,registry,types,provider,core}.ts`, `convex/{http,billing,crons,schema}.ts`,
  `convex/renewalReminderJobs.ts`, `convex/lib/renewalReminders.ts`,
  `convex/emails/templates/renewalReminder.ts`, `src/features/billing/*`, `messages/*.json`.

- **2026-12-28 16:00 CAT (UTC+02:00)**: the **Customers tab is on every plan**
  (CLAUDE.md "Sales tracking" / "Customer insights"). The plan feature
  `customerList` (Business) is removed from `FEATURES` and the seed; the list, filters,
  "Usually buys" and notes have no plan check and no customer cap, and the Analytics
  customers card no longer locks. The pricing comparison row disappears with the key
  (it is derived from the catalogue). A deployed `planConfig` needs **no migration**: a
  stored key that no longer exists is ignored. Insights are gated by the new permission
  `ownCustomers.manage` (owner and Manager), not by plan. Files:
  `convex/lib/planFeatures.ts`, `planDefaults.ts`, `convex/customers.ts`,
  `convex/analytics.ts`, `convex/migrations.ts`, `messages/*.json`.

- **2026-12-28 11:22 CAT (UTC+02:00)**: the seller **Stock page** (CLAUDE.md "Stock"). New enforced
  plan flag `stockExport` (Pro and up, seed `planDefaults.ts`, EN/FR
  `PlanFeatures.stockExport`, pricing comparison table only): the page's CSV
  download (`stock.overview` returns `canExport` from `hasFeature`). Nothing
  else about plans changed: the page, statuses, Add stock and adjustments are
  on every plan (`stockManagement` stays on every plan), the history follows
  the existing `salesHistoryMonths` window (Free: 2 months), Business keeps
  `lowStockAlerts`. A deployed `planConfig` needs no migration: a feature key
  added in code falls back to the seed. Files: `convex/lib/planFeatures.ts`,
  `convex/lib/planDefaults.ts`, `convex/stock.ts`, `messages/*.json`.

- **2026-12-26 12:00 CAT (UTC+02:00)**: the seller menu was simplified; the
  Billing page is now the **Plan** tab of Settings. Address change only, no
  payment, plan or limit rule changed: `/dashboard/billing` →
  `/dashboard/settings/plan` (checkout: `/dashboard/settings/plan/checkout/<id>`,
  `?upgrade=` / `?keep=` links in emails and notifications updated; the old
  address redirects permanently, `src/lib/legacy-redirects.ts`). Plan page
  access is unchanged (`ownBilling.manage`, owner only).

- **2026-12-25 15:55 CAT (UTC+02:00)**: **Analytics** replaces the Stats and
  Reports pages (CLAUDE.md "Analytics"). Plan features: `advancedStats`
  (never built, never enforced) is removed; new enforced flag `offerResults`
  (Business, revenue of offers and discount codes). `salesInsights` (Pro) now
  also covers the products-sold CSV and profit; `shopStats` (Pro) is views and
  taps in Analytics; `salesReports` (Business) is only the monthly report
  email. Free keeps key numbers, by source / category and unsold stock inside
  its history window. New seller permission `ownProfit.view` (owner and
  Manager) for profit, cost and stock value. A deployed config needs
  `migrations:analyticsPlansV1` (idempotent, run once per deployment, never
  changes prices or the trial). Files: `convex/analytics.ts`,
  `convex/lib/analytics/*`, `convex/lib/planFeatures.ts`, `planDefaults.ts`,
  `convex/migrations.ts`, `convex/lib/permissions.ts`, `team.ts`.

- **2026-12-23 16:30 CAT (UTC+02:00)**: **recording sales is on every
  plan**. `stockManagement` is now on every plan (seed Free = on);
  `salesReports` keeps only Reports + CSV + the monthly email (Business).
  New plan features (admin-editable, `convex/lib/planFeatures.ts`,
  `planDefaults.ts`): `salesHistoryMonths` (limit; Free 2, Pro and up
  unlimited; `PlanLimits.salesHistoryMonths`, also in `billing.mine` and
  shop exceptions), `salesInsights` (Pro), `salesAttribution`,
  `salesRefunds`, `lowStockAlerts` (Business); `customerList` is now
  enforced (Business). Older sales are hidden, never deleted, past the
  window. A deployed config needs `migrations:salesAllPlansV1` (idempotent,
  run once per deployment, never changes prices). No price or trial changed.
  Files: `convex/salesRecords.ts`, `convex/salesInsights.ts`,
  `convex/customers.ts`, `convex/recordLink.ts`, `convex/migrations.ts`,
  `convex/lib/salesRecords/*`, pricing-page rows from the config.

- **2026-12-22 14:10 CAT (UTC+02:00)**: product renamed to **Shopvano**.
  The payment description sent to the provider is now `Shopvano <plan>`
  (`convex/payments/core.ts`, from `convex/lib/brand.ts`); the seeded plan
  text "Your Shopvano link" (`planDefaults.ts`) and `migrations:brandRenameV1`,
  which renames the same text in a stored `planConfig`. No prices, limits or
  flows changed. A real provider's statement descriptor may need its own approval.

- **2026-11-27 07:40 CAT (UTC+02:00)**: **plan emails** to the shop
  owner, in the shop's language (section 15). `applyEvent` sends the
  upgrade / renewal receipt in the transaction that applies a confirmed
  payment (only the "applied" branch) and stamps the new
  `payments.receiptEmailAt`; failed, cancelled, expired and pending results
  and admin grants / extensions send nothing. Choosing a lower plan or Free
  is now recorded: new `billing.scheduleDowngrade` (the downgrade dialog's
  "Switch to …"), `billing.keepPlan` ("Keep my plan") and
  `billing.mine.pendingChange`, backed by the new `planChanges` table, and
  the owner gets one confirmation email per change. Downgrades still change
  nothing now and nothing renews by itself. `addedFeatures` moved to
  `convex/lib/planCatalog.ts` (shared by the upgrade dialog and the
  receipt). New audit actions `subscription.downgradeScheduled` /
  `subscription.downgradeKept`. No price, limit or plan rule changed.
  Files: `convex/payments/core.ts`, `convex/billing.ts`,
  `convex/lib/planEmails.ts`, `convex/emails/planEmails.ts`,
  `convex/emails/templates/planEmails.ts`, `convex/emails/layout.ts`,
  `convex/schema.ts`, `convex/lib/plans.ts`, `convex/lib/audit.ts`,
  `convex/admin/shops.ts`, `src/features/billing/plan-change-dialog.tsx`,
  `src/features/billing/pending-change-card.tsx`, the billing page,
  `messages/*.json`.
- **2026-11-26 20:53 CAT (UTC+02:00)**: **trial reminder emails** to the
  shop owner, in the shop's language (section 14). `expireIfDue` now
  stamps `subscriptions.trialEndedAt` (= the grace end) when a trial moves
  to Free, persisted by `writeSubscription` and read by `stateOf`; any
  later plan change (payment, grant, upgrade) drops it. New index
  `by_status_and_trialEndedAt`. A new daily cron (06:00 UTC = 09:00
  Nairobi) `trialEmailJobs.plan` schedules the 7-day, 2-day and "now on
  Free" emails, at most `TRIAL_EMAILS_PER_DAY` (70) a day, one a minute;
  each `trialEmailJobs.send` re-checks the live subscription and records
  the email in the new `trialEmails` table in the same transaction. The
  downgrade-impact loader moved to `convex/lib/shopDowngrade.ts` (shared
  by `billing.downgradeImpact` and the 2-day email) and `formatPlanPrice`
  to `convex/lib/plans.ts`. No price, limit or plan rule changed. Files:
  `convex/lib/subscriptions.ts`, `convex/lib/trialEmails.ts`,
  `convex/trialEmailJobs.ts`, `convex/emails/trialReminders.ts`,
  `convex/emails/templates/trialReminders.ts`, `convex/lib/shopDowngrade.ts`,
  `convex/lib/plans.ts`, `convex/lib/planCatalog.ts`, `convex/billing.ts`,
  `convex/schema.ts`, `convex/crons.ts`, `convex/admin/shops.ts`.
- **2026-11-26 18:48 CAT (UTC+02:00)**: pieces in stock are now
  **required** in the product form on every plan (and a cost price, see
  CLAUDE.md "Sales tracking"), so **setting a count no longer needs
  `stockManagement`**: `products.create` / `update` store it on any plan
  (no more `PLAN_FEATURE_LOCKED` for it). The flag (seed: Business and
  Enterprise, unchanged) still decides whether the count drives "Few
  left" / "Sold out" and whether recorded sales take their quantity
  (`isTracked`); without it the manual switches apply, as after a
  downgrade. No price, limit or plan changed. Files: `convex/products.ts`,
  `convex/lib/stock.ts`.
- **2026-11-26 16:56 CAT (UTC+02:00)**: team accounts (CLAUDE.md "Team
  accounts"). The `teamRoles` flag (seed: Business and Enterprise,
  unchanged) gates teams, and the `teamMembers` limit (seed: 0 / 0 / 5 /
  20, editable on `/admin/plans`, raisable by a shop exception) is now
  checked by a new plan action, `requireCan({ kind: "addMember", seats })`
  (`PLAN_FEATURE_LOCKED` without `teamRoles`, else `PLAN_LIMIT_TEAM` when
  members + pending invites reach the limit; the owner isn't counted), on
  invite, renew and accept. A downgrade or a lower limit never deletes a
  member: `usableMemberIds` (pure, `entitlements.ts`) keeps the active
  members who joined first up to the limit and the rest are **paused**
  (computed, no job), back at once on upgrade. The team's UI reads limits
  from the new `billing.shopLimits` (any member); `billing.mine` stays the
  owner's (`ownBilling.manage`, never in a team role). Files:
  `convex/lib/entitlements.ts`, `convex/lib/shopAccess.ts`,
  `convex/team.ts`, `convex/billing.ts`.
- **2026-11-25 16:06 CAT (UTC+02:00)**: the `stockManagement` flag (area
  `products`, seed: Business and Enterprise, unchanged) is now
  `enforced: true` for pieces in stock (CLAUDE.md "Sales tracking"):
  setting a count on a product needs it (`requireCan` in
  `products.create` / `update`); while the plan has it the count drives
  "Few left" / "Sold out" and recorded sales take their quantity. A
  downgrade keeps the count but ignores it (manual switches again).
  Files: `convex/lib/planFeatures.ts`, `convex/lib/stock.ts`,
  `convex/lib/productStock.ts`, `convex/products.ts`.
- **2026-11-25 15:32 CAT (UTC+02:00)**: the `salesReports` flag (area
  `sales`, seed: Business and Enterprise, unchanged) is now
  `enforced: true` for sales tracking (CLAUDE.md "Sales tracking"):
  `salesRecords.record` / `update` / `reverse` call `requireCan({ kind:
  "feature", feature: "salesReports" })`; `listMine`, `get`, `quote` and
  `productHistory` check `hasFeature` and return `locked` (the Sales page
  shows `PlanLockCard`). A downgrade keeps every recorded sale (hidden,
  never deleted); upgrading shows them again. Pricing text renamed
  "Sales tracking" (`PlanFeatures.salesReports`). Files:
  `convex/lib/planFeatures.ts`, `convex/salesRecords.ts`,
  `src/features/sales-records/`.
- **2026-11-25 12:17 CAT (UTC+02:00)**: subscription rules rewritten
  (CLAUDE.md "Billing"). One pure module holds them all:
  `quotePurchase` / `applyPurchase` / `planChangeKind` /
  `upgradeCreditMinor` / `paidDaysLeft` in `convex/lib/subscriptions.ts`,
  used by the plan dialog (preview), `billing.startCheckout` (amount) and
  `payments/core.applyEvent` (new period).
  - **Trial**: Pro only, 2 months, no payment method (unchanged in
    entitlements: Business-only features were already locked). The admin
    page shows the trial as the Pro column.
  - **"Get Business"** (pricing page) → `/signup?plan=business` →
    `shops.create({ startPlan: "business" })`: **no trial**, the shop starts
    on Free (`startFree`) and lands on the Business payment dialog.
  - **Trial → Pro**: 299; the 30 paid days start when the trial ends
    (unchanged). **Trial → Business**: full price, the trial ends, Business
    today + 30 days (was: trial days kept).
  - **Paid Pro → Business**: money credit `round(299 × paidDaysLeft / 30)`
    in whole shillings (paid days only, never trial or admin days, at most
    30); the seller pays the Business price minus it; Business today + 30
    days. Replaces the old price-ratio day conversion. At least 1 KSh is
    always paid.
  - **Downgrades** (Business → Pro, any → Free) are never charged and change
    nothing now: the plan runs to its end (`startCheckout` refuses them,
    `PLAN_INVALID`). A payment that lands as a downgrade (state changed
    while pending) gives the current plan 30 days.
  - **Grace**: `GRACE_DAYS = 3`. A trial or plan keeps its features until
    `periodEnd + 3 days`; `expireIfDue`, `getEntitlements(…, now)` and
    `billingJobs.expireDue` move it to Free only after that.
    `notificationJobs.endingSoon` sends `plan.inGrace` once per period.
  - Schema: `subscriptions.paidStart` / `paidEnd` (optional; older paid rows
    count their last 30 days as paid), `payments.creditMinor` (optional).
    An open checkout is reused only while its amount still matches today's
    quote. New seller query `billing.downgradeImpact`.
  - Migration `migrations:trialProOnlyV1`: trial shops with Business
    features enabled (an active exception for one, or saved discount codes)
    get one `plan.trialProOnly` note; nothing else changes.
  No change to plan prices or limits (`convex/lib/plans.ts`,
  `convex/lib/subscriptions.ts`, `convex/lib/downgradeImpact.ts`,
  `convex/lib/planCatalog.ts`, `convex/billing.ts`, `convex/billingJobs.ts`,
  `convex/notificationJobs.ts`, `convex/shops.ts`, `convex/migrations.ts`,
  `convex/schema.ts`, `src/features/billing/`, `messages/*.json`).

- **2026-11-25 09:30 CAT (UTC+02:00)**: the `discountCodes` flag (area
  `sales`, already `enforced: true`, seed: Business and Enterprise) now
  gates a built feature (CLAUDE.md "Discount codes"). `requireCan` guards
  `discountCodes.create` / `update` / `resume`; pause and delete work on
  any plan. Public reads use `liveCodesFor` (live **and** `hasFeature`),
  so after a downgrade codes stop working and the product page field
  disappears; saved codes and their uses are kept. The trial counts as Pro,
  so trial shops don't get codes. No change to plan prices, limits or the
  seed values; the EN/FR `PlanFeatures.discountCodes` description no longer
  says "not built yet" (`convex/discountCodes.ts`, `convex/public.ts`,
  `convex/lib/discountCodes/`, `messages/*.json`).

- **2026-11-23 09:45 CAT (UTC+02:00)**: new enforced flag `shopFilters`
  (area `shopLook`, seed: Pro and up, pricing-table row 217) for the full
  customer filters on the shop page (search, price, size, colour, On sale,
  New and the Sale chip). Free shops keep category chips and the sort.
  It is checked with `hasFeature` in `public.shopBySlug`, which returns
  the shop's `FilterAccess` (`convex/lib/looks/filters.ts`: the look's
  "Show filters" setting, the visible product count and the plan); the
  page drops any other filter from the link on the server. The setting
  itself saves and publishes on every plan (no `requireCan`). The trial
  counts as Pro. Existing `planConfig` documents get the new key from
  the seed (no migration). No change to prices, trials or payments
  (`convex/lib/planFeatures.ts`, `convex/lib/planDefaults.ts`,
  `convex/public.ts`, `convex/shopLooks.ts`).

- **2026-11-22 12:39 CAT (UTC+02:00)**: two shop-look features are now
  **enforced** (CLAUDE.md "Shop looks"). `featuredSections` (was pricing
  only) gates the shop sections other than "All products", their order
  and the 3-column / big-card layouts; the new `announcementBar` flag
  (area `shopLook`, seed: Pro and up, pricing-table row 215) gates the
  announcement bar. `shopLooks.publish` calls `requireCan(..., { kind:
  "feature", feature: "featuredSections" })` unless `isFreeSections`, and
  `requireCan(..., "announcementBar")` when the look has one; public reads
  use `hasFeature` (`visibleLook`): a downgraded shop shows the Free
  layout (All products, 2 columns, its About choice) and no announcement
  bar, with the saved choices kept. The trial counts as Pro. Existing
  `planConfig` documents get the new key from the seed (`mergeConfig`, no
  migration). No change to prices, trials or payments; there is no
  "Shopvano badge" feature in any plan (`convex/lib/planFeatures.ts`,
  `convex/lib/planDefaults.ts`, `convex/shopLooks.ts`,
  `convex/lib/looks/store.ts`).

- **2026-11-20 08:09 CAT (UTC+02:00)**: the `salesPromotions` feature now
  also gates **product sales** (CLAUDE.md "Sales"). `sales.create`,
  `update`, `duplicate` and `resume` call `requireCan(ctx, shop, { kind:
  "feature", feature: "salesPromotions" })`; pause and delete work on
  every plan. Public reads show a sale price only while the plan includes
  it (`liveSalesFor` → `hasFeature`), so after a downgrade running sales
  stop showing and normal prices return; the saved sales are kept and
  show again after an upgrade. No change to plans, prices or payments
  (`convex/sales.ts`, `convex/lib/sales/`, `convex/public.ts`).

- **2026-11-19 20:54 CAT (UTC+02:00)**: **the admin "Plans & features" page is now the source
  of truth** for plan names, monthly / yearly prices, the trial length,
  which plan gets which feature, the limits, the pricing-page text and
  whether a plan is shown. They live in one `planConfig` document, read
  through `readPlanConfig` and written only by `writePlanConfig` (version
  check: a second admin saving an old version gets `PLAN_CONFIG_STALE`).
  `convex/lib/plans.ts` keeps ids, statuses and fixed rules only;
  `PLAN_PRICE_MINOR`, `PLAN_LIMITS`, `TRIAL_MONTHS` and `PlanFeatureFlag`
  are gone. Feature keys are defined in code (`convex/lib/planFeatures.ts`,
  `FeatureFlag` = enforced flags); `convex/lib/planDefaults.ts` is the
  **seed only** (fresh deployment, new keys, "Reset to defaults"). The
  central check (`getEntitlements`) resolves the effective plan from the
  config (a plan includes everything in the lower ones) and applies the
  shop's live **exceptions** first (`planExceptions`: a feature or a
  higher limit until a date, with a reason; ended by
  `planExceptionJobs.expire` / the hourly `sweep`). Checkout amounts come
  from the config's monthly price; a hidden plan can't be bought
  (`PLAN_INVALID`). The trial length for new shops comes from the trial
  plan's `trialMonths`; running trials keep their end date. `billing.mine`
  returns the resolved limits (the UI no longer reads a plan table). New
  public query `plans.catalog` feeds the pricing page, the comparison and
  the seller's plan options. Admin writes need `plans.manage` (new
  permission) and are logged field by field with old and new values; a
  change that removes a feature or lowers a limit shows how many shops it
  affects first (`admin.plans.impact`, capped at 5 000). Nothing changes
  for existing shops: `migrations:plansV1` (optional, idempotent) stores
  the seed, which equals the old numbers. (`convex/lib/planFeatures.ts`,
  `convex/lib/planDefaults.ts`, `convex/lib/planConfig.ts`,
  `convex/lib/planValidators.ts`, `convex/lib/planCatalog.ts`,
  `convex/lib/plans.ts`, `convex/lib/entitlements.ts`,
  `convex/lib/subscriptions.ts`, `convex/billing.ts`,
  `convex/payments/core.ts`, `convex/plans.ts`, `convex/admin/plans.ts`,
  `convex/admin/planExceptions.ts`, `convex/planExceptionJobs.ts`,
  `convex/crons.ts`, `convex/migrations.ts`, `convex/schema.ts`,
  `src/features/admin/plans/*`, `src/features/marketing/pricing/*`)

- **2026-11-19 19:55 CAT (UTC+02:00)**: the `allLooks` feature now also
  covers the profile photo (`overrides.profile` on a look). Free can
  publish a circle with a thin (or no) solid border in a shop colour
  (`isFreeProfile`, part of `isFreeLook`); other shapes, borders, sizes,
  positions, corner decorations and decorations (crowns, events, everyday,
  with optional dates) need `allLooks` at publish, like any custom look.
  Drafts save on every plan. A shop without the feature shows the free
  look with the Free parts of its saved profile (`freeProfileOf`, in the
  shared `shownLook` rule); the saved choice is kept. A scheduled
  decoration is live only between its dates (`shopLooks.decorationLive`,
  set by `shopLookJobs.syncSchedules`, which replaces `syncPromo`; the old
  name stays as an alias). Pricing label updated. No plan, price or limit
  changed. (`convex/lib/looks/profile.ts`, `convex/lib/looks/presets.ts`,
  `convex/lib/looks/clean.ts`, `convex/shopLooks.ts`,
  `convex/shopLookJobs.ts`, `convex/lib/looks/store.ts`, `messages/*.json`)

- **2026-11-19 16:32 CAT (UTC+02:00)**: the `salesPromotions` feature is
  now enforced for event & promo banners (`overrides.promo` on a look).
  `shopLooks.publish` calls `requireCan({ kind: "feature", feature:
  "salesPromotions" })` when the draft has one; drafts save on every plan.
  Public pages show it only while it's live (`shopLooks.promoLive`, set by
  `shopLookJobs.syncPromo` at its start / end) and the plan has the
  feature; otherwise the normal banner (or the free look) shows and the
  banner is kept. Downloads are gated in the editor only (made in the
  browser, nothing stored). Pricing hint updated. (`convex/shopLooks.ts`,
  `convex/shopLookJobs.ts`, `convex/lib/looks/store.ts`, `messages/*.json`)

- **2026-11-19 12:39 CAT (UTC+02:00)**: the `allLooks` feature is now
  enforced. `shopLooks.publish` calls `requireCan({ kind: "feature",
  feature: "allLooks" })` for any look other than the free one (Classic,
  nothing changed). Drafts save on every plan. Public pages show the
  published look only while `hasFeature(shop, "allLooks")`; otherwise they
  show the free look and the saved design is kept. (`convex/shopLooks.ts`,
  `convex/lib/looks/store.ts`, `convex/public.ts`)

- **2026-11-19 09:40 CAT (UTC+02:00)**: `/admin/subscriptions` on the shared data
  table: sort by end date, filters in the URL; a row opens the shop drawer
  (plan panel with grant / extend). The old billing filter components are
  gone. (`src/features/admin/billing/subscriptions-section.tsx`)

- **2026-11-19 09:40 CAT (UTC+02:00)**: admin billing lists move to the
  shared admin data table. `admin.billing.payments` and
  `admin.billing.subscriptions` take an optional `order` (`asc | desc`;
  defaults unchanged: payments newest first, subscriptions soonest ending
  first; ignored while searching). New `admin.billing.payment` (one
  payment by id, `billing.view`) feeds the payment drawer. Filters, page
  and the open row live in the URL; the failed-payment notification opens
  the payment (`?status=failed&search=<shop>&open=<paymentId>`). No change
  to money, plans or providers. (`convex/admin/billing.ts`,
  `convex/lib/listOrder.ts`, `convex/notifications/types.ts`,
  `src/features/admin/billing/*`)

- **2026-11-19 08:43 CAT (UTC+02:00)**: billing notifications (in-app,
  via the central `notify` service). `writeSubscription` tells the seller
  when a plan is activated / granted / extended or when it (or the trial)
  ends; a failed payment reaches the payer and every `billing.view` admin;
  a new daily cron `notificationJobs.endingSoon` warns sellers whose trial
  or plan ends within `EXPIRY_WARNING_DAYS` and sends admins a daily
  summary. Admin "needs attention" counts (`admin/attention.counts`):
  unresolved failed payments and plans ending soon. See section 13.
  (`convex/lib/subscriptions.ts`, `convex/payments/core.ts`,
  `convex/notificationJobs.ts`, `convex/crons.ts`, `convex/admin/attention.ts`)

- **2026-11-18 19:29 CAT (UTC+02:00)**: first version. Subscriptions with a
  2-month Pro trial, plan limits enforced on the server, a swappable
  payment provider interface with a development-only mock provider, an
  hourly expiry job, daily payment reconciliation, seller billing pages and
  admin subscriptions/payments pages with grant/extend.
  (`convex/lib/plans.ts`, `convex/lib/subscriptions.ts`,
  `convex/lib/entitlements.ts`, `convex/payments/*`, `convex/billing.ts`,
  `convex/billingJobs.ts`, `convex/crons.ts`, `convex/admin/billing.ts`,
  `convex/http.ts`, `src/features/billing/*`, `src/features/admin/billing/*`)

---

## 1. Overview

> **Source of truth: the admin "Plans & features" page** (`/admin/plans`,
> stored in `planConfig`). The table below is the **seed**
> (`convex/lib/planDefaults.ts`) — what a fresh deployment starts with and
> what "Reset to defaults" restores. Live values may differ.

| Plan | Price / month | Products | Photos / product | Notable features |
|---|---|---|---|---|
| Free | KSh 0 | 10 | 3 | Shop link, WhatsApp orders |
| Pro | KSh 299 | 50 | 6 | Shop stats, all looks, sales and promotions, shop sections and layouts, announcement bar |
| Business | KSh 1,000 | unlimited* | 6 | + team roles, discount codes, order tracking |
| Enterprise | custom ("Talk to us") | unlimited* | 6 | + several shops; **granted by an admin only** |

\* "Unlimited" means up to the platform ceiling `LIMITS.maxProducts` (200),
which every product list depends on. Raising it needs paginated lists.

- Every new shop starts a **Pro trial** (2 months in the seed; the length is
  the trial plan's `trialMonths` in the config), with no payment method needed.
- When a trial or paid period ends, the shop moves to **Free** automatically.
- **Nothing renews automatically**: M-Pesa payments are one-off, so a seller
  pays again to add 30 days.
- All prices are in **KES** minor units (×100), whatever the shop's own
  currency.
- Payments go through one **provider interface**. The real provider is
  **Paystack** (M-Pesa or card, KES, section 16); a **mock** remains for
  development only.

## 2. Where things live

| File | What it holds |
|---|---|
| `convex/lib/plans.ts` | Plan ids, validators, subscription statuses, `TRIAL_PLAN`, `PLAN_CURRENCY`, `PERIOD_DAYS`, `EXPIRY_WARNING_DAYS`, grant rules, `daysLeft`. **No prices or limits** |
| `convex/lib/planFeatures.ts` | The feature catalogue (keys in code: `FEATURES`, `FeatureFlag`), areas, config types, pure rules: `resolvedValue` (inheritance), `resolvePlanLimits`, `applyExceptions`, `loweredFeatures`, `productCap`, `photoCap`, validation (`planSettingsProblem`, `featureValueProblem`, `pricingProblem`) |
| `convex/lib/planConfig.ts` | `readPlanConfig` (stored config merged over the seed), `writePlanConfig` (only writer, version check), `seedPlanConfig`, `activeExceptions` |
| `convex/lib/planDefaults.ts` | **Seed only** (`DEFAULT_PLAN_CONFIG`): fresh deployment, new feature keys, "Reset to defaults" |
| `convex/lib/planCatalog.ts` | `catalogOf` (public view for pricing / plan options), `planNameIn`, `lowestPlanFor` |
| `convex/plans.ts` | Public `catalog` query |
| `convex/admin/plans.ts` | Admin API: `get`, `impact`, `updatePlan`, `setFeatureValue`, `updatePricing`, `resetToDefaults` |
| `convex/admin/planExceptions.ts`, `convex/planExceptionJobs.ts` | Shop exceptions: `listForShop`, `grant`, `revoke`; `expire`, hourly `sweep` |
| `convex/lib/subscriptions.ts` | Pure rules (`trialState`, `applyPurchase`, `expireIfDue`, `grantState`, `extendState`, `effectivePlan`) and the only writer of `subscriptions` (`writeSubscription`, `startTrial`) |
| `convex/lib/entitlements.ts` | "Can this shop do X": `getEntitlements`, `canShopDo`, `requireCan`, `hasFeature`, `visibleProductIds` |
| `convex/payments/types.ts` | Provider ids, payment statuses, outcomes, `ProviderEvent`, `NextAction` validators |
| `convex/payments/provider.ts` | The `PaymentProvider` interface |
| `convex/payments/registry.ts` | Picks the live provider from env vars (`activeProvider`, `mockEnabled`, `providerById`) |
| `convex/payments/mock.ts` | The mock provider and `mockEvent` |
| `convex/payments/paystack.ts` | The Paystack provider: `start`, `verifyTransaction`, `readWebhook`, `validSignature`, `paystackTestMode` |
| `convex/renewalReminderJobs.ts`, `convex/lib/renewalReminders.ts` | Renewal reminders (7 / 3 / 1 days): daily job and pure rules |
| `convex/payments/core.ts` | `applyEvent` (the only code that applies results), `applyResult`, `startWithProvider`, `markPending`, `markStartFailed`, `reconcilePending`, `refreshStatus` |
| `convex/billing.ts` | Seller API: `mine`, `payments`, `payment`, `startCheckout`, `confirmReturn`, `cancelCheckout`, `mockSimulate` |
| `convex/billingJobs.ts` | `expireDue` (ends trials and paid periods) |
| `convex/crons.ts` | Hourly `expireDue`, daily `reconcilePending` |
| `convex/admin/billing.ts` | Admin API: `subscriptions`, `payments`, `payment`, `forShop`, `grant`, `extend` |
| `convex/http.ts` | Provider webhooks: `POST /paystack/webhook`, `POST /payments/callback/<provider>` |
| `convex/migrations.ts` | `billingV1`: a trial for shops created before billing |
| `src/features/billing/` | Seller UI: plan card, plan options and dialogs, payment history, checkout, banner, locked stats card |
| `src/features/admin/billing/` | Admin UI: list columns and URL specs (on the shared `DataTable`), payment drawer, shop plan panel, grant/extend dialog |
| `src/app/(seller)/dashboard/plan/` | `/dashboard/plan`, `/dashboard/plan/history` (tab) and `/dashboard/plan/checkout/[paymentId]` (the old `/dashboard/settings/plan/...` redirects here) |
| `src/app/admin/{subscriptions,payments,plans}/` | Admin pages |
| `src/features/admin/plans/` | "Plans & features" page (plan cards, features grid on `DataTable`, feature drawer, impact dialog) and the shop exceptions card |

Marketing pricing (`src/features/marketing/pricing/plans.ts`) holds **no
data**: `buildPlanCards`, `buildComparison` and `startingPriceMinor` derive
everything from `plans.catalog` (server pages via `getPlanCatalog` in
`data.ts`, seller UI via `usePlanCatalog`). Plan names come from the config
(`usePlanName`); in-app "Available on <plan>" notes use the cheapest plan
with the feature (`useUpgradePlanName`).

## 3. Data model (`convex/schema.ts`)

### `subscriptions`: one per shop

| Field | Meaning |
|---|---|
| `shopId`, `shopName` | The shop; `shopName` is a copy for admin search, synced by `shops.update` |
| `plan` | `free \| pro \| business \| enterprise` |
| `status` | `trialing` (trial plan until `periodEnd` + 3 grace days), `active` (paid or granted until `periodEnd` + 3 grace days), `expired` (a paid plan lapsed → Free limits), `free` (trial ended without payment, or a "Get Business" shop that hasn't paid yet → Free limits) |
| `periodStart`, `periodEnd` | `periodEnd` is absent on Free |
| `paidStart`, `paidEnd` | The paid days inside the period (optional). Only the upgrade credit reads them. Trial and admin days are never paid days. A row without them and `source: "payment"` counts its last 30 days as paid |
| `source` | `trial \| payment \| admin \| system` (who set the current state) |
| `trialEndedAt` | Only on the `free` state a trial moved to (`expireIfDue`): when it did. Any later plan change drops it. Read by the "now on Free" email (section 14) |

A shop without a row (created before `billingV1` ran) is treated as a trial
counted from its creation date.

### `payments`

| Field | Meaning |
|---|---|
| `shopId`, `shopName` (snapshot), `userId` (payer) | Who paid |
| `plan`, `amountMinor`, `currency` | From the plan config's monthly price minus `creditMinor` (`quotePurchase`) / `PLAN_CURRENCY`, never from the client |
| `creditMinor` | Credit for paid days left on a lower plan (Pro → Business), when there was one |
| `periodMonths`, `periodDays`, `discountPercent`, `listMinor` | The billing period bought, computed by the server (`periodTerms`): months (1 / 3 / 6 / 12), days (30 per month, 12 = 365), the percent discount at purchase time and the price before it. Absent = 1 month, 0 % |
| `provider`, `providerRef` | Which provider, and its id for this payment |
| `next` | What the buyer does next (`mockCheckout`, `awaitPhoneConfirmation`, `redirect`) |
| `status` | `created` → `pending` → one final state: `succeeded`, `failed`, `cancelled`, `expired` |
| `pendingReportedAt` | The provider said "still processing" |
| `appliedAt`, `periodEndAfter` | Set **in the same transaction** that extended the plan |
| `receiptEmailAt` | The receipt email was scheduled, in that same transaction (section 15) |
| `failureCode`, `completedAt` | Outcome details |

Payments are **kept when a shop is deleted** (financial history); the
subscription row is deleted with the shop.

### `planChanges`

A lower plan (or Free) the seller chose (`billing.scheduleDowngrade`):
`fromPlan`, `toPlan`, `effectiveAt` (the current plan's end), `freeAt`
(end + grace days), `status` (`scheduled`, `kept` by "Keep my plan",
`replaced` by another choice), `emailSentAt`. It changes nothing on the
subscription; it counts only while the plan still has that end
(`isPendingChange`), so a payment or the move to Free closes it without a
write. Deleted with the shop.

### `paymentEvents`

Every result received from a provider (`provider`, `eventId`, `paymentId`,
`outcome`, `receivedAt`). The unique `(provider, eventId)` pair is what
makes repeated deliveries harmless.

### `products.pinnedAt`

Set when the seller chose to keep a product visible while the shop is over
its plan's product limit.

## 4. Subscription lifecycle

1. **Trial**: `shops.create` calls `startTrial`, which gives Pro until
   `addMonths(now, trialMonths)` (the trial plan's `trialMonths` in the
   config; changing it affects new shops only). The trial is **Pro only**
   and needs no payment method. A "Get Business" sign-up
   (`startPlan: "business"`) calls `startFree` instead: no trial, Free
   until it pays. Neither is logged in the activity history (opening a
   shop isn't a plan change).
2. **Purchase**: `quotePurchase(current, plan, now, prices)` gives the
   amount and the new period; a successful payment applies it
   (`applyPurchase`):

   | From → to | Pays | New period |
   |---|---|---|
   | Trial → Pro (renew) | 299 | Pro until trial end + 30 days; paid days = those 30 |
   | Trial → Business | 1,000 | Business today → today + 30 (trial days lost) |
   | Free / expired → Pro or Business | full price | today → today + 30 |
   | Paid Pro → Business | 1,000 − round(299 × paidDaysLeft / 30) | today → today + 30 |
   | Same plan (also in grace) | full price | old end + 30 days |

   With a longer billing period, "30 days" is the period's days (90 / 180 / 365) and "full price" is the
   period total (`periodTerms`); the credit uses `subscriptions.paidMinor` pro rata:
   `round(paidMinor × paidDaysLeft / paid window days)` in whole units.
   | Business → Pro, any → Free | nothing | no change; the plan runs to its end |

   `paidDaysLeft` counts whole paid days only, inside the paid window (rows from before multi-month plans keep the 30-day cap). The credit is
   capped so at least 1 KSh is paid.
3. **Expiry**: after `periodEnd` the shop keeps its plan for
   `GRACE_DAYS` (3) days (time to pay; `plan.inGrace` notification). The
   hourly cron `billingJobs.expireDue` finds `trialing` / `active` rows with
   `periodEnd ≤ now − 3 days` (index `by_status_and_periodEnd`), moving
   trialing → `free` (stamping `trialEndedAt`) and active → `expired`. It works in batches of 100 and
   reschedules itself while more are due. Mutations also treat a period
   past its grace days as Free right away (`getEntitlements(ctx, shop, now)`),
   so the cron's lag never gives extra days. Data is never deleted.
4. **Admin grant**: `plan` from now for N days (1–366), with a required
   reason (5–500 characters).
5. **Admin extend**: +N days on the current trial or plan (from now if it
   ended). Refused on Free (`PLAN_INVALID`); grant a plan instead.

Every change except the initial trial is written by `writeSubscription`,
which also records an activity entry and notifies the seller (section 13)
in the same transaction.

## 5. Payment flow

```
Seller picks a plan (/dashboard/plan)
  │  plan change dialog shows the amount and the new end date (quotePurchase preview)
  ▼
billing.startCheckout({ plan })                 [seller mutation]
  · provider = activeProvider()  → none? PAYMENTS_UNAVAILABLE
  · plan hidden on the Plans & features page, or a downgrade → PLAN_INVALID
  · reuses an open payment for the same plan and amount; cancels any other
  · inserts payment { status: "created", amount = quotePurchase amount, creditMinor }
  · logs payment.started (actor = seller)
  · schedules ↓
payments.core.startWithProvider                 [internal action]
  · provider.start(...) → { providerRef, next }
  · markPending → status "pending", providerRef, next
  │   (start throws → markStartFailed → "failed")
  ▼
Checkout page follows billing.payment live and renders `next`:
  mockCheckout → test buttons | awaitPhoneConfirmation → "confirm on phone" | redirect → link
  ▼
A result arrives as a ProviderEvent, from one of:
  · webhook  POST /payments/callback/<provider> → provider.parseCallback (verifies) → applyResult
  · status poll  refreshStatus → provider.checkStatus → applyResult
  · mock  billing.mockSimulate (server builds the event)
  · seller cancel  billing.cancelCheckout ("cancelled")
  · reconcile  open > 7 days ("expired")
  ▼
payments.core.applyEvent    ← the ONLY place results are applied
```

`applyEvent` outcomes:

| Outcome | Effect | Activity |
|---|---|---|
| `pending` | `pendingReportedAt` set, stays open | `payment.pending` |
| `failed` / `cancelled` / `expired` | final status, plan unchanged | `payment.<outcome>` |
| `succeeded` | `applyPurchase`, subscription written, `appliedAt` + `periodEndAfter` set | `subscription.activated` + `payment.succeeded` |

It returns `applied`, `recorded`, `duplicate`, `ignored` (payment already
final) or `unknown` (no payment with that reference).

**Reconciliation** (daily cron `reconcilePending`): open payments older than
7 days expire through `applyEvent`. Pending payments older than 24 hours get
a `refreshStatus` check with the live provider.

## 6. Duplicate safety and trust

- **The browser never decides an outcome.** The client can only start or
  cancel a checkout. Amounts come from the plan config. Results come from
  the provider, or from the server-built mock event.
- Inside `applyEvent`, all in one serializable Convex transaction:
  1. an event id already seen for this provider → `duplicate`, nothing changes;
  2. only an open payment (`created` / `pending`) can change; final states never change again;
  3. the plan is extended only while `appliedAt` is unset, and `appliedAt`
     is set in the same write.
- Mock event ids are fixed per payment and outcome (`mock_<id>_<outcome>`),
  so double clicks dedupe exactly like a replayed webhook.
- A seller can only read or act on **their own shop's** payments. Anyone
  else's is `NOT_FOUND` / `null`, never "forbidden". A suspended shop can't
  check out (`SHOP_SUSPENDED`).

## 7. Provider interface and adding a real provider

```ts
interface PaymentProvider {
  readonly id: ProviderId
  start(input: StartInput): Promise<StartResult>        // { providerRef, next }
  parseCallback(request: Request): Promise<ProviderEvent | null>  // verify; null = reject (400)
  checkStatus(providerRef: string): Promise<ProviderEvent | null> // null = nothing new
}
```

Checklist to add M-Pesa (Daraja) or an aggregator:

1. Add its id to `PROVIDER_IDS` / `providerIdValidator` in `convex/payments/types.ts`.
2. Create `convex/payments/<name>.ts` implementing `PaymentProvider`:
   - `start`: call the API (e.g. an STK push with the seller's phone) and
     return `next: { kind: "awaitPhoneConfirmation" }` or `{ kind: "redirect", url }`;
   - `parseCallback`: **verify** the request (signature / shared secret /
     allow-list), map it to `{ eventId, providerRef, outcome, failureCode }`;
     `eventId` must be stable across repeated deliveries;
   - `checkStatus`: query the provider for the latest result.
   Code that needs Node built-ins goes in a `"use node"` file.
3. Register it in `PROVIDERS` and `activeProvider()` in `convex/payments/registry.ts`.
4. Put credentials in Convex env vars (`npx convex env set …`), never in code.
5. Point the provider's callback URL at
   `https://<deployment>.convex.site/payments/callback/<id>`.
6. Add tests (verification rejects bad callbacks, dedupe, mapping of outcomes).
7. **Update this document** (change log + the relevant sections).

Nothing else changes: checkout, `applyEvent`, the UI and admin pages
already work with any provider.

## 8. Mock provider (development only)

- Runs only when **both** `PAYMENTS_PROVIDER=mock` **and**
  `PAYMENTS_MOCK_ENABLED=true` are set on the Convex deployment. Unset (the
  default) means payments are off: checkout throws `PAYMENTS_UNAVAILABLE`,
  the billing page shows "Talk to us", and `mockSimulate` refuses.
- **Never set these on production.** They're deployment env vars, not an
  admin setting, so nobody can turn them on from the UI.
- The checkout shows a **Test mode** panel with four buttons:
  - **Simulate success**: the plan is activated (`applyPurchase`).
  - **Simulate failure**: the payment fails and the plan is unchanged.
  - **Simulate pending**: the payment stays pending, and the page shows
    "Payment processing" with **Complete / Fail (test)** controls. The same
    controls appear on pending rows in the payment history.
  - **Cancel**: the payment is cancelled and the plan is unchanged.

## 9. Plan limits and downgrades

All checks go through `convex/lib/entitlements.ts`. `getEntitlements`
reads the live plan config: the effective plan's values (Free once a
period ended), including everything from lower plans (Business always
includes Pro), then the shop's live exceptions on top (a flag turns on, a
limit rises; never lower). The trial counts as Pro. A shop with no
subscription row is on the trial from its creation date.

| Action | Rule | Error |
|---|---|---|
| `addProduct` | count < plan limit (unlimited → platform ceiling, `TOO_MANY_PRODUCTS`) | `PLAN_LIMIT_PRODUCTS` |
| `setPhotos` | count ≤ `photoCap(limits, previousCount)` (a product over the limit keeps its photos, never gains more) | `PLAN_LIMIT_PHOTOS` |
| `pinProduct` | pinned count < plan limit | `PLAN_LIMIT_PRODUCTS` |
| `addMember` | `teamRoles` on, then members + pending invites < `teamMembers` | `PLAN_FEATURE_LOCKED` / `PLAN_LIMIT_TEAM` |
| `feature` | flag in `limits.features` (e.g. `shopStats`) | `PLAN_FEATURE_LOCKED` |

- In mutations use `requireCan(ctx, shop, action)`. In queries use
  `hasFeature` / `getEntitlements(ctx, shop)` (stored status; queries don't
  read the clock). In the UI use the pure `canShopDo` with the `limits`
  from `billing.shopLimits` (`useShopLimits`, every team member) — the
  server checks again.
- **Downgrade / expiry never deletes or changes data.** Public visibility
  is computed by `visibleProductIds`: admin-hidden products are excluded,
  then pinned products (most recently pinned first), then the newest, up
  to the limit. The rest are **over the limit**: hidden from `/[slug]`
  (their page is a 404), badged "Over plan limit" in the dashboard, still
  editable. "Show in shop" pins one; pinning beyond the limit is refused.
  Upgrading shows everything again at once.
- Public product pages show only the plan's number of photos; all stay stored.
- Shop looks: a downgraded shop keeps its published look (`shopLooks`)
  but visitors see the free look (`visibleLook` in
  `convex/lib/looks/store.ts`). The "Shop look" page explains this, and
  upgrading brings the design back at once. Publishing a non-free look is
  `PLAN_FEATURE_LOCKED` on Free; drafts still save.
- Event & promo banners: kept (published and draft) after a downgrade, but
  not shown while the plan lacks `salesPromotions`; the editor says so,
  Publish (with a promo) and downloads are disabled. Upgrading shows it
  again at once if its dates are still on.
- Sales: kept after a downgrade (running, scheduled, paused), but not
  shown while the plan lacks `salesPromotions` (normal prices return at
  once). The Sales page shows "Available on Pro"; sales can still be
  paused or deleted, not created, edited, duplicated or resumed.
- Team members: kept after a downgrade, **paused** (computed by
  `usableMemberIds`: none without `teamRoles`, else the first-joined
  active members up to `teamMembers`). A paused member sees a short
  "Your access is paused" screen; the owner's Team page shows the lock
  card and the members as paused. Upgrading brings them back at once.
- Stats are still recorded on Free; `stats.summary` returns
  `{ locked: true }` and the dashboard shows an upgrade card.
- A new paid feature = a key in `FEATURES` (`planFeatures.ts`, `enforced:
  true`) + its seed values in `planDefaults.ts` + EN/FR names
  (`PlanFeatures.<key>`) + a `requireCan({ kind: "feature", feature })`
  call where it's used. Admins then pick its plans on `/admin/plans`.
- Removing a feature from a plan or lowering a limit on `/admin/plans`
  follows the same downgrade rules: nothing is deleted, the feature stops
  working and over-limit products are hidden. The admin sees the number
  of affected shops first.

### Plans & features page (`/admin/plans`, `plans.manage`)

- **Plans**: name (EN / FR), monthly price, yearly price (optional, ≤ 12×
  monthly; the pricing page shows the months saved), trial months (trial
  plan only, 1–12), shown on the pricing page. Free stays at 0; Pro and
  Business need a price above 0 (checkout); Enterprise may have none
  ("Talk to us"). At least one plan stays visible.
- **Features grid** (shared `DataTable`, search + area + "checked by the
  app / pricing page only" filters in the URL): a switch per on/off
  feature, a number (or "Unlimited" where allowed) per limit, per plan.
  Values inherited from a lower plan show "From Pro". A row opens a drawer
  with the same controls and the pricing-page text: table label, card line
  (`{count}` for limits), unlimited / not-included card lines, hint, shown,
  shown on cards, order.
- Features with `enforced: false` are not built or not checked yet:
  switching them only changes the pricing page.
- Every write sends the version it edited (`PLAN_CONFIG_STALE` otherwise),
  is validated again on the server and logged per field
  (`plans.planUpdated`, `plans.featureUpdated`, `plans.pricingUpdated`,
  `plans.reset` with `{ plan, feature, field, from, to }`).
- **Reset to defaults** writes the seed back (after the same impact
  confirmation).

### Shop exceptions

- In the shop drawer (`plans.manage`): give one shop an **enforced**
  feature or a higher limit for 1–366 days, with a reason (5–500
  characters). Never on your own shop. At most 20 live per shop.
- `getEntitlements` applies them first; mutations ignore one past its end
  at once, queries rely on the `active` flag cleared at `endsAt` by
  `planExceptionJobs.expire` (scheduled) and the hourly `sweep`.
- Logged: `planException.granted`, `planException.revoked`,
  `planException.expired` (System).

## 10. Admin and activity history

- Permissions (in `convex/lib/permissions.ts`): `billing.view` (lists, shop
  plan panel), `billing.manage` (grant / extend), and the seller's
  `ownBilling.manage`.
- Grant and extend need a reason, are refused on the admin's own shop
  (`assertNotOwnShop` → `CANNOT_MODIFY_SELF`), and are logged with
  `{ plan, days, reason, previousPlan, previousEnd }`.
- Admin pages: `/admin/subscriptions` (search by shop name; filter by plan,
  status and end date; sort by end date), `/admin/payments` (search; filter
  by plan, status and date; sort by date; a drawer per payment), and a plan
  panel in the shop drawer (`/admin/shops?open=<shopId>`). Filters, page
  and the open row are kept in the URL.
- Activity entries (`/admin/activity`): `subscription.activated`,
  `subscription.trialEnded`, `subscription.expired`, `subscription.grant`,
  `subscription.extend`, `payment.started`, `payment.succeeded`,
  `payment.failed`, `payment.pending`, `payment.cancelled`,
  `payment.expired`. Provider results and jobs are logged as **System**.

## 11. Environment, migration and operations

| Where | Variable | Purpose |
|---|---|---|
| Convex | `PAYSTACK_SECRET_KEY` | Paystack secret key (`sk_test_…` / `sk_live_…`). Server only: never logged, never sent to the browser. Set = Paystack is the live provider |
| Convex | `SITE_URL` | Public site address: Paystack's return link, emails |
| Convex | `PAYMENTS_PROVIDER` | `mock` for development only. Unset = payments off (when no Paystack key) |
| Convex | `PAYMENTS_MOCK_ENABLED` | `true` lets the mock run. **Dev only** |

```bash
# Development: turn on test payments
npx convex env set PAYMENTS_PROVIDER mock
npx convex env set PAYMENTS_MOCK_ENABLED true

# Once per deployment: store the plan config seed (optional; idempotent,
# the app reads the same seed until then; never overwrites admin changes)
npx convex run migrations:plansV1            # add --prod for production
npx convex run migrations:plansV1Status

# Once per deployment that had shops before billing (fresh trial)
npx convex run migrations:billingV1          # add --prod for production
npx convex run migrations:billingV1Status

# Once per deployment: note for trial shops using Business-only features
# (the trial is Pro only); changes no plan, trial or exception
npx convex run migrations:trialProOnlyV1     # add --prod for production
npx convex run migrations:trialProOnlyV1Status

# Test an ending trial / plan: set a subscription's periodEnd more than
# 3 days in the past (grace days) in the Convex dashboard, then:
npx convex run billingJobs:expireDue
```

Production checklist: run `billingV1 --prod` and `trialProOnlyV1 --prod` once; make sure
`PAYMENTS_MOCK_ENABLED` is **not** set; use the live Paystack key only after
the go-live steps in section 16.

## 12. Testing

| File | Covers |
|---|---|
| `convex/lib/subscriptions.test.ts` | Plan limits ceilings, trial, expiry, `applyPurchase`, `extendState`, the trial on shop creation |
| `convex/lib/planFeatures.test.ts` | Seed = old plans, inheritance, `loweredFeatures`, exceptions, validation |
| `convex/entitlements.test.ts` | `canShopDo`, `visibleProductIds`, product/photo limits, pinning, public pages, locked stats; the central check for Free, Pro, Business, trial, expired, downgrade, live config changes, exceptions |
| `convex/admin/plans.test.ts` | Permission, validation, stale version, audit entries, impact counts, reset |
| `convex/admin/planExceptions.test.ts` | Grant / revoke / expire / sweep, refusals, own shop, audit |
| `convex/plans.test.ts` | Public catalogue: seed, no personal data, follows admin changes |
| `src/features/marketing/pricing/plans.test.ts` | Cards and comparison derived from the catalogue (seed = the old pricing page), hidden plans |
| `convex/billing.test.ts` | Checkout, mock outcomes, dedupe, pending → complete/fail, env guard, ownership, reconcile |
| `convex/billingJobs.test.ts` | Expiry job, `billingV1` migration |
| `convex/admin/billing.test.ts` | Admin lists and filters, grant/extend rules, permissions, shop deletion |

Run `pnpm test` (Node 24, `nvm use`).

## 13. Notifications

Billing uses the central in-app notification service (`notify` in
`convex/lib/notify.ts`, CLAUDE.md "Notifications"). Each one is deduped,
so a retried webhook or job never sends it twice.

| When | Who | Type | Where it's sent from |
|---|---|---|---|
| A plan is activated (payment), granted or extended | shop owner | `plan.activated` | `writeSubscription` |
| A paid plan or the trial ends | shop owner | `plan.expired` (`trial: true/false`) | `writeSubscription` (from `expireDue`) |
| A payment fails (provider result or start failure) | payer | `payment.failed` | `notifyPaymentFailed` in `payments/core.ts` |
| Same | `billing.view` admins (not the payer) | `admin.paymentFailed` | same |
| Trial / plan ends within `EXPIRY_WARNING_DAYS` | shop owner, once per period | `plan.endingSoon` | daily cron `notificationJobs.endingSoon` |
| A paid plan has 3 or 1 days left (7 shares the row above's key) | shop owner | `plan.endingSoon` | daily cron `renewalReminderJobs.run` (with the email, section 16) |
| Same, if any | `billing.view` admins, once a day | `admin.endingSoon` | same |

Cancelled and expired checkouts don't notify (the seller left or the
checkout went stale). The admin dashboard's **Needs attention** cards and
the Payments sidebar badge come from `admin/attention.counts`, which reads
the real tables: failed payments in the last `FAILED_PAYMENT_WINDOW_DAYS`
(7) whose shop hasn't paid successfully since, and trialing / active
subscriptions ending within `EXPIRY_WARNING_DAYS`.

## 14. Trial reminder emails

Three emails to the shop owner on the Pro trial, in the shop's language,
through `sendEmail` and the shared layout (CLAUDE.md "Emails"). Rules are
pure in `convex/lib/trialEmails.ts`; the jobs are in
`convex/trialEmailJobs.ts`; the content in `convex/emails/trialReminders.ts`
and `templates/trialReminders.ts`.

| Email | Due when | Content (all from real data and the plan config) | Button |
|---|---|---|---|
| `days7` | `trialing`, trial ends in 3–7 days | products, shop views, WhatsApp taps during the trial (only numbers > 0), Free's pricing card lines (`includedCardLines`) | Choose a plan |
| `days2` | `trialing`, trial ends in 1–2 days (a 7-day email not sent by then is dropped) | what pauses on Free (offers, extra looks, stats, products over the Free limit from `shopDowngradeImpact`), the 3 grace days | Keep Pro (monthly price, `formatPlanPrice`) |
| `ended` | `free` with `trialEndedAt` in the last 7 days | now on Free, data safe, nothing deleted, upgrade anytime | Upgrade |

- **Once**: one `trialEmails` row per shop × kind × trial end (`periodEnd`
  for the countdown, `trialEndedAt` for "ended"), inserted in the same
  transaction that schedules the email. If the trial is extended, the
  countdown follows the new end date.
- **Live check**: `send` re-reads the shop, owner and subscription and
  sends only if the same email is still due. A payment, a Business
  upgrade, an admin grant or new dates mean nothing is sent. Suspended
  shops / owners, a bad address or a missing `SITE_URL` are skipped
  without a record (due again the next run).
- **Daily limit**: `TRIAL_EMAILS_PER_DAY` (70, leaving room in Resend's free
  100 for auth codes and welcome emails), counted per UTC day on
  `trialEmails.by_day`, checked by `plan` and again by each `send`. Sends
  are spaced `TRIAL_EMAIL_SPACING_MS` (1 min) apart, most urgent first
  (`days2`, `ended`, `days7`); the rest go the next day.
- **Failures**: each email is its own scheduled mutation, so one failing
  never affects another; delivery retries are `sendEmail`'s.
- Records are deleted with the shop (`admin/shops.purgeShop`).

## 15. Plan emails

Emails to the shop **owner** (`shops.ownerId`) in the shop's language,
through `sendEmail` and the shared layout (CLAUDE.md "Emails"). Pure rules
in `convex/lib/planEmails.ts`, senders in `convex/emails/planEmails.ts`,
content in `templates/planEmails.ts`, texts in `Emails.planReceipt.*` /
`Emails.planDowngrade.*`.

| Email | Sent by | Content | Button |
|---|---|---|---|
| Upgrade receipt | `applyEvent`, "applied" branch | plan, amount paid (and the Pro credit when there was one), payment date, payment reference (`providerRef`), new end date, what the plan now unlocks (`addedFeatures`), "your trial ended" when a trial moved up | See my plan |
| Renewal receipt | same | same rows, no unlocks; "your trial days were kept" when paid during the trial | See my plan |
| Downgrade / switch to Free | `billing.scheduleDowngrade` | not a payment, takes effect on the end date, the date the shop moves to Free, what pauses (`shopDowngradeImpact`), data is kept, the lower paid plan's real price | Keep my plan (`/dashboard/settings/plan?keep=<id>`) |

- **Kind**: `receiptKind` runs `quotePurchase` on the state before the
  payment: trial → same plan = renewal, trial days kept; trial → Business
  = upgrade, trial ended; a payment that landed as a "downgrade" extended
  the current plan = renewal.
- **Once**: a receipt only in the transaction that sets `appliedAt`, plus
  `payments.receiptEmailAt` as a second guard; a confirmation only when a
  new `planChanges` row is inserted (the same choice again returns it),
  with `emailSentAt`.
- **Never**: for failed, cancelled, expired or pending payments, for
  duplicate events, or for admin grants / extensions (`admin/billing.ts`
  doesn't call the senders; the hook is not in `writeSubscription`).
- **Values**: plan names and prices from the plan config
  (`readPlanConfig`, `formatPlanPrice`); dates in Nairobi time
  (`BILLING_TIME_ZONE`, `formatBillingDate`); a payer phone, if a provider
  stores one later, is shown only through `maskPhone`.
- **Failures**: the senders never throw (no owner, no address or no
  `SITE_URL` = skipped, logged with a masked address); delivery runs later
  with `sendEmail`'s retries, so the payment or the change always goes through.

## 16. Paystack (Kenya, KES)

### How it works

```
Owner picks Pro or Business → country → method button (Kenya: M-Pesa or Card)
  billing.startCheckout        amount + plan from Plans & features (quotePurchase), never the browser
  startWithProvider (action)   POST /transaction/initialize  → reference vano-<paymentId>, authorization_url
  checkout page                sends the buyer once to Paystack's hosted page
  Paystack → back to /dashboard/settings/plan/checkout/<id>?reference=… (redirects to /dashboard/plan/checkout/<id>, query kept)
     billing.confirmReturn     asks Paystack's verify API now (and every 5 s while pending)
  Paystack → POST /paystack/webhook   (charge.success)
     · x-paystack-signature = HMAC-SHA512(raw body, secret key), constant-time compare → else 401
     · only charge.success is acted on (other events: 200, nothing)
     · GET /transaction/verify/<reference> → real status, amount, currency, metadata
     · verify API unreachable → 503 (Paystack retries)
  both paths → applyEvent (the only writer): dedupe by event id, amount / currency / payment / shop /
  plan must match the payment row (else failed `charge_mismatch`, no time given), then applyPurchase
```

- **Amount** is in KES minor units (×100), the same as `payments.amountMinor`, which Paystack
  also uses. **Plan period** is 30 days from `quotePurchase`: renew = from the current end;
  Pro → Business starts Business now, minus the credit for paid Pro days (unchanged rule).
- **Idempotent by reference**: the reference is `vano-<paymentId>` and `paymentEvents`
  dedupes `(paystack, paystack_<reference>_<outcome>)`. A repeated webhook, or webhook + return,
  gives the time once (`appliedAt`).
- **Outcomes**: `success` → succeeded; `failed` / `reversed` → failed; `abandoned`, `ongoing`,
  `pending` → pending (the buyer may still finish or retry on Paystack's page). A **verified**
  success after we had closed the payment (failed, cancelled, expired) is still applied, once
  (`lateSuccess`): money Paystack really took is never lost.
- **Receipt / history / admin**: the Plan page lists every payment with a **Receipt** (plan,
  amount, date, reference, new end date); `applyEvent` sends the receipt email, the activity
  entries and the in-app notification (sections 13, 15). Admins see all payments (and the
  reference) in `/admin/payments`; their manual grants / extensions are unchanged. Only the
  owner (`ownBilling.manage`) can pay.
- **Country and method** (`convex/lib/paymentMethods.ts`, the only list; add a country or
  method there + `Billing.change.methods.*` and its logo): Kenya offers M-Pesa and Card. The
  dialog shows the country (default: the shop's), then a logo + name button per method;
  other countries show "Not available yet" with a contact link. M-Pesa opens the hosted page
  with `channels: ["mobile_money"]`, Card with `["card"]` (`channelsOf`). `startCheckout`
  checks the pair again and stores it on the payment; an open checkout is reused only for the
  same method. Logos are the official files in `src/assets/images/logo/` (M-Pesa); Card uses
  the standard card icon until a logo file is added. **The provider's name is never shown to
  buyers** (no message names it; `src/lib/provider-name-guard.test.ts`).
- **Test label**: with an `sk_test_` key the checkout, the plan dialog and the history show "Test payment".

### Renewal reminders

Daily (06:30 UTC = 09:30 Nairobi), `renewalReminderJobs.run`: a **paid, active** plan with 7, 3 or 1
days left gets an email (`Emails.renewalReminder`, "Pay now" → the Plan page) and a `plan.endingSoon`
notification. Once per shop × plan end × step (`renewalReminders`; a closer step skips a missed
earlier one; a payment moves the end, so the next period starts fresh). The 7-day notification
shares its key with `notificationJobs.endingSoon`, so it never shows twice. At most
`RENEWAL_EMAILS_PER_DAY` (30) a day, apart from trial emails (70). Trials keep their own emails
(section 14); suspended shops and owners are skipped; a missing `SITE_URL` sends no email.

### Test it (Paystack test mode)

1. In the Paystack dashboard (Kenya business, **Test mode**) copy the **test secret key**.
2. `npx convex env set PAYSTACK_SECRET_KEY sk_test_…` and `npx convex env set SITE_URL http://localhost:3000`
   (dev deployment). With the key set, the mock is not used.
3. Test webhook URL (Settings → API Keys & Webhooks): `https://<dev-deployment>.convex.site/paystack/webhook`.
   Localhost can't receive webhooks; the return page's `confirmReturn` still completes the payment.
4. Pay from the Plan page with a Paystack test card (see Paystack's test cards page) or the test M-Pesa
   number they list for Kenya. Check: plan end date, receipt email (Convex logs in log mode), the
   notification, Activity, `/admin/payments`.
5. Check the signature rule by hand (expect 401, then 200):
   `curl -i -X POST https://<dev>.convex.site/paystack/webhook -d '{}'` →
   `401`; sign a body with `openssl dgst -sha512 -hmac "$KEY"` and send it in `x-paystack-signature`
   with `{"event":"ping","data":{}}` → `200`.

### Go-live steps

1. Finish Paystack business verification for Kenya (KES, M-Pesa and cards enabled).
2. Copy the **live secret key** (`sk_live_…`). On the **production** Convex deployment:
   `npx convex env set PAYSTACK_SECRET_KEY sk_live_… --prod` and make sure `SITE_URL` is the public
   address (`https://shopvano.com`). `PAYMENTS_PROVIDER` / `PAYMENTS_MOCK_ENABLED` stay **unset**.
3. In Paystack (Live mode) → Settings → API Keys & Webhooks set the **live webhook URL**:
   `https://<prod-deployment>.convex.site/paystack/webhook`.
4. Check the plan prices on `/admin/plans` (they are what is charged).
5. Pay the smallest real amount once (e.g. temporarily a low price, or a real Pro payment you
   refund in Paystack) and confirm: plan activated, receipt email, notification, Activity, payment in admin.
6. Watch the Convex logs and `/admin/payments` (failed payments notify billing admins) for the first days.
7. Rotating the key: set the new `PAYSTACK_SECRET_KEY`; the old one stops working at once (signature and API).

import type { Currency } from "./money";
import type { PaymentMethod } from "./paymentMethods";
import type { PlanId } from "./plans";
import type { PaymentStatus, ProviderId } from "../payments/types";

/**
 * Rules for the admin Payments stats cards (docs/payments.md). Pure: the
 * query in `admin/billing.ts` reads the rows and calls `summarizePayments`.
 * Money is totalled **per currency**, never mixed (CLAUDE.md "Money").
 */

/** A pending payment older than this is flagged. */
export const STALE_PENDING_MS = 60 * 60 * 1000;
/** Shops whose plan ends within this many days count as "expected renewals". */
export const RENEWAL_WINDOW_DAYS = 7;
/** The most payments one stats call reads; the answer says when it was cut. */
export const STATS_MAX_PAYMENTS = 5000;

export type StatPayment = {
  createdAt: number;
  shopId: string;
  plan: PlanId;
  amountMinor: number;
  currency: Currency;
  provider: ProviderId;
  status: PaymentStatus;
  method?: PaymentMethod;
  testMode?: boolean;
};

/** Mock payments are always test; a Paystack one is test only if it was started with a test key (older rows: live). */
export function isTestPayment(p: Pick<StatPayment, "provider" | "testMode">): boolean {
  return p.testMode ?? p.provider === "mock";
}

export type CurrencyStats = {
  currency: Currency;
  received: { amountMinor: number; count: number; shops: number };
  failed: { count: number; amountMinor: number };
  pending: { count: number; amountMinor: number; stale: number };
  byPlan: { pro: number; business: number };
  averageMinor: number;
  /** succeeded / finished payments, 0–100 (whole percent), null with none finished. */
  successRate: number | null;
  renewals: { shops: number; amountMinor: number };
};

export type Renewal = { currency: Currency; amountMinor: number };

type Bucket = {
  amount: number;
  succeeded: number;
  shops: Set<string>;
  failedCount: number;
  failedAmount: number;
  pendingCount: number;
  pendingAmount: number;
  stale: number;
  pro: number;
  business: number;
  finished: number;
};

const emptyBucket = (): Bucket => ({
  amount: 0,
  succeeded: 0,
  shops: new Set(),
  failedCount: 0,
  failedAmount: 0,
  pendingCount: 0,
  pendingAmount: 0,
  stale: 0,
  pro: 0,
  business: 0,
  finished: 0,
});

/**
 * One entry per currency that has a payment or a renewal. "Failed" is failed
 * or cancelled; an expired payment is finished but only lowers the success
 * rate. Test payments are left out unless `includeTest`.
 */
export function summarizePayments(
  rows: readonly StatPayment[],
  options: { now: number; includeTest: boolean; renewals: readonly Renewal[] },
): CurrencyStats[] {
  const buckets = new Map<Currency, Bucket>();
  const bucketOf = (c: Currency) => {
    let b = buckets.get(c);
    if (!b) buckets.set(c, (b = emptyBucket()));
    return b;
  };
  for (const p of rows) {
    if (!options.includeTest && isTestPayment(p)) continue;
    const b = bucketOf(p.currency);
    if (p.status === "succeeded") {
      b.amount += p.amountMinor;
      b.succeeded += 1;
      b.shops.add(p.shopId);
      b.finished += 1;
      if (p.plan === "pro") b.pro += p.amountMinor;
      if (p.plan === "business") b.business += p.amountMinor;
    } else if (p.status === "failed" || p.status === "cancelled") {
      b.failedCount += 1;
      b.failedAmount += p.amountMinor;
      b.finished += 1;
    } else if (p.status === "expired") {
      b.finished += 1;
    } else {
      b.pendingCount += 1;
      b.pendingAmount += p.amountMinor;
      if (options.now - p.createdAt > STALE_PENDING_MS) b.stale += 1;
    }
  }
  const renewals = new Map<Currency, { shops: number; amountMinor: number }>();
  for (const r of options.renewals) {
    bucketOf(r.currency);
    const cur = renewals.get(r.currency) ?? { shops: 0, amountMinor: 0 };
    renewals.set(r.currency, { shops: cur.shops + 1, amountMinor: cur.amountMinor + r.amountMinor });
  }
  return [...buckets.entries()]
    .map(([currency, b]) => ({
      currency,
      received: { amountMinor: b.amount, count: b.succeeded, shops: b.shops.size },
      failed: { count: b.failedCount, amountMinor: b.failedAmount },
      pending: { count: b.pendingCount, amountMinor: b.pendingAmount, stale: b.stale },
      byPlan: { pro: b.pro, business: b.business },
      averageMinor: b.succeeded > 0 ? Math.round(b.amount / b.succeeded) : 0,
      successRate: b.finished > 0 ? Math.round((b.succeeded / b.finished) * 100) : null,
      renewals: renewals.get(currency) ?? { shops: 0, amountMinor: 0 },
    }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

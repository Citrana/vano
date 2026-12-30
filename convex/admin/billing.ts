import { filter } from "convex-helpers/server/filter";
import { paginationOptsValidator, paginationResultValidator, type PaginationResult } from "convex/server";
import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { adminMutation, adminQuery } from "../lib/access";
import { fail } from "../lib/errors";
import { sortOrderValidator, type SortOrder } from "../lib/listOrder";
import { assertNotOwnShop } from "../lib/guards";
import { currencyValidator } from "../lib/money";
import {
  grantDaysProblem,
  grantReasonProblem,
  grantablePlanValidator,
  planIdValidator,
  subscriptionSourceValidator,
  subscriptionStatusValidator,
  type PlanId,
  type SubscriptionStatus,
} from "../lib/plans";
import {
  dayOrNull,
  extendState,
  grantState,
  subscriptionDoc,
  subscriptionOf,
  writeSubscription,
} from "../lib/subscriptions";
import { methodValidator, type PaymentMethod } from "../lib/paymentMethods";
import { periodValidator } from "../lib/billingPeriods";
import { readPlanConfig } from "../lib/planConfig";
import {
  RENEWAL_WINDOW_DAYS,
  STATS_MAX_PAYMENTS,
  isTestPayment,
  summarizePayments,
  type CurrencyStats,
} from "../lib/paymentStats";
import { DAY_MS, PLAN_CURRENCY } from "../lib/plans";
import { pricesOf } from "../lib/subscriptions";
import { paymentStatusValidator, providerIdValidator, type PaymentStatus } from "../payments/types";

/**
 * Admin subscriptions and payments (CLAUDE.md "Billing"). Reads need
 * `billing.view`; granting or extending a plan needs `billing.manage`, a
 * reason, and is never allowed on the admin's own shop. Every change is
 * logged in the same mutation.
 */

/** Far-future bound so a date range can always sit inside an index. */
const END_OF_TIME = 8.64e15;

const subscriptionRow = v.object({
  _id: v.id("subscriptions"),
  shopId: v.id("shops"),
  shopName: v.string(),
  plan: planIdValidator,
  status: subscriptionStatusValidator,
  periodEnd: v.union(v.number(), v.null()),
  source: subscriptionSourceValidator,
  updatedAt: v.number(),
});

const toSubscriptionRow = (s: Doc<"subscriptions">) => ({
  _id: s._id,
  shopId: s.shopId,
  shopName: s.shopName,
  plan: s.plan,
  status: s.status,
  periodEnd: s.periodEnd ?? null,
  source: s.source,
  updatedAt: s.updatedAt,
});

const paymentRow = v.object({
  _id: v.id("payments"),
  createdAt: v.number(),
  shopId: v.id("shops"),
  shopName: v.string(),
  plan: planIdValidator,
  amountMinor: v.number(),
  periodMonths: v.number(),
  discountPercent: v.number(),
  currency: currencyValidator,
  status: paymentStatusValidator,
  provider: providerIdValidator,
  providerRef: v.union(v.string(), v.null()),
  completedAt: v.union(v.number(), v.null()),
});

const toPaymentRow = (p: Doc<"payments">) => ({
  _id: p._id,
  createdAt: p._creationTime,
  shopId: p.shopId,
  shopName: p.shopName,
  plan: p.plan,
  amountMinor: p.amountMinor,
  periodMonths: p.periodMonths ?? 1,
  discountPercent: p.discountPercent ?? 0,
  currency: p.currency,
  status: p.status,
  provider: p.provider,
  providerRef: p.providerRef ?? null,
  completedAt: p.completedAt ?? null,
});

function pageOfSubscriptions(
  ctx: QueryCtx,
  args: {
    paginationOpts: { numItems: number; cursor: string | null };
    search?: string;
    plan?: PlanId;
    status?: SubscriptionStatus;
    endsFrom?: number;
    endsTo?: number;
    order?: SortOrder;
  },
): Promise<PaginationResult<Doc<"subscriptions">>> {
  const { paginationOpts, plan, status } = args;
  const order = args.order ?? "asc";
  const search = args.search?.trim();
  const hasRange = args.endsFrom !== undefined || args.endsTo !== undefined;
  const from = args.endsFrom ?? 0;
  const to = args.endsTo ?? END_OF_TIME;
  const subs = ctx.db.query("subscriptions");

  if (search) {
    const base = subs.withSearchIndex("search_shopName", (q) => {
      const s = q.search("shopName", search);
      if (plan && status) return s.eq("plan", plan).eq("status", status);
      if (plan) return s.eq("plan", plan);
      if (status) return s.eq("status", status);
      return s;
    });
    // The search index can't range on dates: filtered while paginating.
    const query = hasRange
      ? filter(base, (s) => s.periodEnd !== undefined && s.periodEnd >= from && s.periodEnd < to)
      : base;
    return query.paginate(paginationOpts);
  }
  // Soonest ending first (`order: "desc"` = latest first). With a date range, Free (no end date) drops out.
  if (plan && status) {
    return subs
      .withIndex("by_plan_and_status_and_periodEnd", (q) => {
        const eq = q.eq("plan", plan).eq("status", status);
        return hasRange ? eq.gte("periodEnd", from).lt("periodEnd", to) : eq;
      })
      .order(order)
      .paginate(paginationOpts);
  }
  if (plan) {
    return subs
      .withIndex("by_plan_and_periodEnd", (q) => {
        const eq = q.eq("plan", plan);
        return hasRange ? eq.gte("periodEnd", from).lt("periodEnd", to) : eq;
      })
      .order(order)
      .paginate(paginationOpts);
  }
  if (status) {
    return subs
      .withIndex("by_status_and_periodEnd", (q) => {
        const eq = q.eq("status", status);
        return hasRange ? eq.gte("periodEnd", from).lt("periodEnd", to) : eq;
      })
      .order(order)
      .paginate(paginationOpts);
  }
  return subs
    .withIndex("by_periodEnd", (q) => (hasRange ? q.gte("periodEnd", from).lt("periodEnd", to) : q))
    .order(order)
    .paginate(paginationOpts);
}

export const subscriptions = adminQuery({
  permission: "billing.view",
  args: {
    paginationOpts: paginationOptsValidator,
    search: v.optional(v.string()),
    plan: v.optional(planIdValidator),
    status: v.optional(subscriptionStatusValidator),
    endsFrom: v.optional(v.number()),
    endsTo: v.optional(v.number()),
    order: v.optional(sortOrderValidator),
  },
  returns: paginationResultValidator(subscriptionRow),
  handler: async (ctx, args) => {
    const result = await pageOfSubscriptions(ctx, args);
    return { ...result, page: result.page.map(toSubscriptionRow) };
  },
});

function pageOfPayments(
  ctx: QueryCtx,
  args: {
    paginationOpts: { numItems: number; cursor: string | null };
    search?: string;
    plan?: PlanId;
    status?: PaymentStatus;
    method?: PaymentMethod;
    period?: number;
    hideTest?: boolean;
    from?: number;
    to?: number;
    order?: SortOrder;
  },
): Promise<PaginationResult<Doc<"payments">>> {
  const { paginationOpts, plan, status, method, period, hideTest, from = 0, to = END_OF_TIME, order = "desc" } = args;
  const keep = (p: Doc<"payments">) => (!method || p.method === method) && (!period || (p.periodMonths ?? 1) === period) && !(hideTest && isTestPayment(p));
  const search = args.search?.trim();
  const payments = ctx.db.query("payments");
  if (search) {
    const base = payments.withSearchIndex("search_shopName", (q) => {
      const s = q.search("shopName", search);
      if (plan && status) return s.eq("plan", plan).eq("status", status);
      if (plan) return s.eq("plan", plan);
      if (status) return s.eq("status", status);
      return s;
    });
    return filter(base, (p) => p._creationTime >= from && p._creationTime < to && keep(p)).paginate(paginationOpts);
  }
  // Newest first (`order: "asc"` = oldest first); the date range is on `_creationTime`, appended to every index.
  const query =
    plan && status
      ? payments.withIndex("by_plan_and_status", (q) =>
          q.eq("plan", plan).eq("status", status).gte("_creationTime", from).lt("_creationTime", to),
        )
      : plan
        ? payments.withIndex("by_plan", (q) => q.eq("plan", plan).gte("_creationTime", from).lt("_creationTime", to))
        : status
          ? payments.withIndex("by_status", (q) =>
              q.eq("status", status).gte("_creationTime", from).lt("_creationTime", to),
            )
          : payments.withIndex("by_creation_time", (q) => q.gte("_creationTime", from).lt("_creationTime", to));
  return method || period || hideTest
    ? filter(query.order(order), keep).paginate(paginationOpts)
    : query.order(order).paginate(paginationOpts);
}

export const payments = adminQuery({
  permission: "billing.view",
  args: {
    paginationOpts: paginationOptsValidator,
    search: v.optional(v.string()),
    plan: v.optional(planIdValidator),
    status: v.optional(paymentStatusValidator),
    method: v.optional(methodValidator),
    /** Only payments for this many months (1, 3, 6 or 12; older payments count as 1). */
    period: v.optional(periodValidator),
    /** Leave out mock and Paystack test payments (the Payments page's "Include test payments" switch). */
    hideTest: v.optional(v.boolean()),
    from: v.optional(v.number()),
    to: v.optional(v.number()),
    order: v.optional(sortOrderValidator),
  },
  returns: paginationResultValidator(paymentRow),
  handler: async (ctx, args) => {
    const result = await pageOfPayments(ctx, args);
    return { ...result, page: result.page.map(toPaymentRow) };
  },
});

const currencyStats = v.object({
  currency: currencyValidator,
  received: v.object({ amountMinor: v.number(), count: v.number(), shops: v.number() }),
  failed: v.object({ count: v.number(), amountMinor: v.number() }),
  pending: v.object({ count: v.number(), amountMinor: v.number(), stale: v.number() }),
  byPlan: v.object({ pro: v.number(), business: v.number() }),
  averageMinor: v.number(),
  successRate: v.union(v.number(), v.null()),
  renewals: v.object({ shops: v.number(), amountMinor: v.number() }),
});

/**
 * The revenue cards above the Payments table (super admins: `billing.viewStats`).
 * Totals are computed here, per currency; test payments are left out unless
 * asked. `now` comes from the browser (queries never read the clock).
 */
export const stats = adminQuery({
  permission: "billing.viewStats",
  args: {
    now: v.number(),
    from: v.optional(v.number()),
    to: v.optional(v.number()),
    method: v.optional(methodValidator),
    includeTest: v.boolean(),
  },
  returns: v.object({ currencies: v.array(currencyStats), truncated: v.boolean() }),
  handler: async (ctx, args): Promise<{ currencies: CurrencyStats[]; truncated: boolean }> => {
    const { now, from = 0, to = END_OF_TIME, method, includeTest } = args;
    const docs = await ctx.db
      .query("payments")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", from).lt("_creationTime", to))
      .order("desc")
      .take(STATS_MAX_PAYMENTS + 1);
    const rows = docs
      .slice(0, STATS_MAX_PAYMENTS)
      .filter((p) => !method || p.method === method)
      .map((p) => ({
        createdAt: p._creationTime,
        shopId: p.shopId,
        plan: p.plan,
        amountMinor: p.amountMinor,
        currency: p.currency,
        provider: p.provider,
        status: p.status,
        method: p.method,
        testMode: p.testMode,
      }));

    // Paid shops whose plan ends within the window: they are expected to renew at today's plan price.
    const prices = pricesOf(await readPlanConfig(ctx));
    const ending = await ctx.db
      .query("subscriptions")
      .withIndex("by_status_and_periodEnd", (q) =>
        q.eq("status", "active").gte("periodEnd", now).lt("periodEnd", now + RENEWAL_WINDOW_DAYS * DAY_MS),
      )
      .take(1000);
    const renewals = ending.flatMap((sub) => {
      const price = prices[sub.plan];
      return price ? [{ currency: PLAN_CURRENCY, amountMinor: price }] : [];
    });

    return {
      currencies: summarizePayments(rows, { now, includeTest, renewals }),
      truncated: docs.length > STATS_MAX_PAYMENTS,
    };
  },
});

/** One payment (the payments drawer, opened from a link). Null for an unknown id. */
export const payment = adminQuery({
  permission: "billing.view",
  args: { paymentId: v.string() },
  returns: v.union(v.null(), paymentRow),
  handler: async (ctx, args) => {
    const paymentId = ctx.db.normalizeId("payments", args.paymentId);
    const doc = paymentId ? await ctx.db.get("payments", paymentId) : null;
    return doc ? toPaymentRow(doc) : null;
  },
});

/** The plan panel on the admin shop page: subscription + recent payments. */
export const forShop = adminQuery({
  permission: "billing.view",
  args: { shopId: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      plan: planIdValidator,
      status: subscriptionStatusValidator,
      periodStart: v.number(),
      periodEnd: v.union(v.number(), v.null()),
      source: v.union(subscriptionSourceValidator, v.null()),
      payments: v.array(paymentRow),
    }),
  ),
  handler: async (ctx, args) => {
    const shopId = ctx.db.normalizeId("shops", args.shopId);
    const shop = shopId ? await ctx.db.get("shops", shopId) : null;
    if (!shop) return null;
    const state = await subscriptionOf(ctx, shop);
    const doc = await subscriptionDoc(ctx, shop._id);
    const recent = await ctx.db
      .query("payments")
      .withIndex("by_shopId", (q) => q.eq("shopId", shop._id))
      .order("desc")
      .take(10);
    return {
      plan: state.plan,
      status: state.status,
      periodStart: state.periodStart,
      periodEnd: state.periodEnd,
      source: doc?.source ?? null,
      payments: recent.map(toPaymentRow),
    };
  },
});

function checkGrantInput(days: number, reason: string): string {
  if (grantDaysProblem(days) !== null) fail("DAYS_INVALID");
  if (grantReasonProblem(reason) !== null) fail("REASON_INVALID");
  return reason.trim();
}

/** Puts the shop on `plan` from now for `days` (e.g. a partner deal, Enterprise). */
export const grant = adminMutation({
  permission: "billing.manage",
  args: { shopId: v.id("shops"), plan: grantablePlanValidator, days: v.number(), reason: v.string() },
  returns: v.null(),
  handler: async (ctx, { shopId, plan, days, reason }) => {
    const cleanReason = checkGrantInput(days, reason);
    const shop = await ctx.db.get("shops", shopId);
    if (!shop) fail("NOT_FOUND");
    await assertNotOwnShop(ctx, ctx.access, shop);
    const now = Date.now();
    const current = await subscriptionOf(ctx, shop);
    await writeSubscription(ctx, shop, grantState(plan, days, now), {
      source: "admin",
      action: "subscription.grant",
      actor: ctx.user,
      details: { days, reason: cleanReason, previousPlan: current.plan, previousEnd: dayOrNull(current.periodEnd) },
    });
    return null;
  },
});

/** Adds `days` to the current trial or plan (from now if it already ended). */
export const extend = adminMutation({
  permission: "billing.manage",
  args: { shopId: v.id("shops"), days: v.number(), reason: v.string() },
  returns: v.null(),
  handler: async (ctx, { shopId, days, reason }) => {
    const cleanReason = checkGrantInput(days, reason);
    const shop = await ctx.db.get("shops", shopId);
    if (!shop) fail("NOT_FOUND");
    await assertNotOwnShop(ctx, ctx.access, shop);
    const now = Date.now();
    const current = await subscriptionOf(ctx, shop);
    const next = extendState(current, days, now);
    // Free has nothing to extend: grant a plan instead.
    if (next === null) fail("PLAN_INVALID");
    await writeSubscription(ctx, shop, next, {
      source: "admin",
      action: "subscription.extend",
      actor: ctx.user,
      details: { days, reason: cleanReason, previousEnd: dayOrNull(current.periodEnd) },
    });
    return null;
  },
});

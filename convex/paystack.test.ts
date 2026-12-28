import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { DAY_MS } from "./lib/plans";
import { as, insertUserWithRole, builtInRoles, newTest, sellerWithShop, setSubscription, type T } from "./lib/test.utils";
import { paystackRef, signBody } from "./payments/paystack";

const SECRET = "sk_test_secret";

/** What Paystack's verify API answers next (a test sets it per payment). */
let verifyData: Record<string, unknown> | null = null;
const calls: { url: string; body?: Record<string, unknown> }[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("PAYSTACK_SECRET_KEY", SECRET);
  vi.stubEnv("SITE_URL", "https://shopvano.test");
  verifyData = null;
  calls.length = 0;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    calls.push({ url, body });
    if (url.includes("/transaction/initialize")) {
      return Response.json({ status: true, data: { authorization_url: "https://checkout.paystack.com/abc" } });
    }
    if (url.includes("/transaction/verify/")) {
      return verifyData ? Response.json({ status: true, data: verifyData }) : new Response("no", { status: 404 });
    }
    throw new Error(`unexpected fetch ${url}`);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const subOf = (t: T, shopId: Id<"shops">) =>
  t.run((ctx) => ctx.db.query("subscriptions").withIndex("by_shopId", (q) => q.eq("shopId", shopId)).unique());
const paymentOf = (t: T, id: Id<"payments">) => t.run((ctx) => ctx.db.get("payments", id));

async function checkout(t: T, plan: "pro" | "business" = "pro") {
  const seller = await sellerWithShop(t);
  await setSubscription(t, seller.shopId, { plan: "free", status: "free" });
  const me = as(t, seller.userId);
  const paymentId = await me.mutation(api.billing.startCheckout, { plan });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  return { ...seller, me, paymentId };
}

/** What Paystack's verify API would say about this payment when it was really paid. */
function paid(paymentId: Id<"payments">, shopId: Id<"shops">, over: Record<string, unknown> = {}) {
  return {
    status: "success",
    amount: 29900,
    currency: "KES",
    reference: paystackRef(paymentId),
    metadata: { paymentId, shopId, plan: "pro" },
    ...over,
  };
}

async function webhook(t: T, paymentId: Id<"payments">, opts: { event?: string; secret?: string } = {}) {
  const body = JSON.stringify({ event: opts.event ?? "charge.success", data: { reference: paystackRef(paymentId) } });
  const signature = await signBody(body, opts.secret ?? SECRET);
  return await t.fetch("/paystack/webhook", { method: "POST", body, headers: { "x-paystack-signature": signature } });
}

describe("starting a Paystack checkout", () => {
  test("the amount comes from the plan config; the buyer is sent to Paystack's page", async () => {
    const t = newTest();
    const { paymentId, me } = await checkout(t, "pro");
    const init = calls.find((c) => c.url.includes("/transaction/initialize"))!;
    expect(init.body).toMatchObject({
      amount: 29900,
      currency: "KES",
      reference: paystackRef(paymentId),
      channels: ["card", "mobile_money"],
      callback_url: `https://shopvano.test/dashboard/settings/plan/checkout/${paymentId}`,
    });
    expect(await paymentOf(t, paymentId)).toMatchObject({
      provider: "paystack",
      status: "pending",
      providerRef: paystackRef(paymentId),
      next: { kind: "redirect", url: "https://checkout.paystack.com/abc" },
    });
    expect(await me.query(api.billing.payment, { paymentId })).toMatchObject({ paystackTest: true, testMode: false });
  });

  test("a live key shows no test label", async () => {
    vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_live_x");
    const t = newTest();
    const { paymentId, me } = await checkout(t);
    expect(await me.query(api.billing.payment, { paymentId })).toMatchObject({ paystackTest: false });
  });

  test("without SITE_URL the payment fails instead of starting", async () => {
    vi.stubEnv("SITE_URL", "");
    const t = newTest();
    const { paymentId } = await checkout(t);
    expect(await paymentOf(t, paymentId)).toMatchObject({ status: "failed", failureCode: "start_failed" });
  });
});

describe("webhook", () => {
  test("a wrong or missing signature is 401 and changes nothing", async () => {
    const t = newTest();
    const { paymentId, shopId } = await checkout(t);
    verifyData = paid(paymentId, shopId);
    expect((await webhook(t, paymentId, { secret: "sk_test_other" })).status).toBe(401);
    expect((await t.fetch("/paystack/webhook", { method: "POST", body: "{}" })).status).toBe(401);
    expect((await paymentOf(t, paymentId))?.status).toBe("pending");
    expect((await subOf(t, shopId))?.plan).toBe("free");
  });

  test("a verified charge activates the plan for 30 days, once, however often it repeats", async () => {
    const t = newTest();
    const { paymentId, shopId, me } = await checkout(t);
    verifyData = paid(paymentId, shopId);
    expect((await webhook(t, paymentId)).status).toBe(200);
    const expected = { plan: "pro", status: "active", periodEnd: Date.now() + 30 * DAY_MS };
    expect(await subOf(t, shopId)).toMatchObject(expected);
    expect(await paymentOf(t, paymentId)).toMatchObject({ status: "succeeded", periodEndAfter: Date.now() + 30 * DAY_MS });

    vi.setSystemTime(Date.now() + 1000);
    expect((await webhook(t, paymentId)).status).toBe(200);
    await me.mutation(api.billing.confirmReturn, { paymentId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await subOf(t, shopId)).toMatchObject({ ...expected, periodEnd: expected.periodEnd });
    const audit = await t.run(async (ctx) => (await ctx.db.query("auditLogs").collect()).map((l) => l.action));
    expect(audit.filter((a) => a === "payment.succeeded")).toHaveLength(1);
    expect(audit).toContain("subscription.activated");
  });

  test("an amount, currency, shop or plan that doesn't match never gives time", async () => {
    for (const over of [{ amount: 100 }, { currency: "USD" }, { metadata: { paymentId: "x", shopId: "y", plan: "pro" } }]) {
      const t = newTest();
      const { paymentId, shopId } = await checkout(t);
      verifyData = paid(paymentId, shopId, over);
      expect((await webhook(t, paymentId)).status).toBe(200);
      expect(await paymentOf(t, paymentId)).toMatchObject({ status: "failed", failureCode: "charge_mismatch" });
      expect((await subOf(t, shopId))?.plan).toBe("free");
    }
  });

  test("events we don't act on are 200 with no effect; an unreachable verify API is 503", async () => {
    const t = newTest();
    const { paymentId, shopId } = await checkout(t);
    verifyData = paid(paymentId, shopId);
    expect((await webhook(t, paymentId, { event: "transfer.success" })).status).toBe(200);
    expect((await paymentOf(t, paymentId))?.status).toBe("pending");
    verifyData = null;
    expect((await webhook(t, paymentId)).status).toBe(503);
    expect((await paymentOf(t, paymentId))?.status).toBe("pending");
  });

  test("a failed charge closes the payment and notifies the seller; the plan is unchanged", async () => {
    const t = newTest();
    const { paymentId, shopId, me } = await checkout(t);
    verifyData = paid(paymentId, shopId, { status: "failed", gateway_response: "Declined" });
    await me.mutation(api.billing.confirmReturn, { paymentId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await paymentOf(t, paymentId)).toMatchObject({ status: "failed", failureCode: "Declined" });
    expect((await subOf(t, shopId))?.plan).toBe("free");
  });

  test("abandoned stays pending; money that arrives after a failure is still applied once", async () => {
    const t = newTest();
    const { paymentId, shopId, me } = await checkout(t);
    verifyData = paid(paymentId, shopId, { status: "abandoned" });
    await me.mutation(api.billing.confirmReturn, { paymentId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await paymentOf(t, paymentId))?.status).toBe("pending");

    verifyData = paid(paymentId, shopId, { status: "failed" });
    await me.mutation(api.billing.confirmReturn, { paymentId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await paymentOf(t, paymentId))?.status).toBe("failed");

    verifyData = paid(paymentId, shopId);
    expect((await webhook(t, paymentId)).status).toBe(200);
    expect((await paymentOf(t, paymentId))?.status).toBe("succeeded");
    expect((await subOf(t, shopId))?.plan).toBe("pro");
  });
});

describe("country and payment method", () => {
  const initChannels = () => calls.find((c) => c.url.includes("/transaction/initialize"))?.body?.channels;
  const start = async (t: T, args: { country?: string; method?: "mpesa" | "card" }) => {
    const seller = await sellerWithShop(t);
    await setSubscription(t, seller.shopId, { plan: "free", status: "free" });
    const me = as(t, seller.userId);
    const paymentId = await me.mutation(api.billing.startCheckout, { plan: "pro", ...args });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    return { me, paymentId };
  };

  test("M-Pesa opens mobile money only, Card opens card only, no choice keeps both", async () => {
    await start(newTest(), { country: "KE", method: "mpesa" });
    expect(initChannels()).toEqual(["mobile_money"]);
    calls.length = 0;
    await start(newTest(), { country: "KE", method: "card" });
    expect(initChannels()).toEqual(["card"]);
    calls.length = 0;
    await start(newTest(), {});
    expect(initChannels()).toEqual(["card", "mobile_money"]);
  });

  test("the choice is stored and returned for the receipt", async () => {
    const t = newTest();
    const { me, paymentId } = await start(t, { country: "KE", method: "mpesa" });
    expect(await paymentOf(t, paymentId)).toMatchObject({ country: "KE", method: "mpesa" });
    expect(await me.query(api.billing.payment, { paymentId })).toMatchObject({ country: "KE", method: "mpesa" });
  });

  test("an unsupported country, or a country without its method, is refused", async () => {
    const t = newTest();
    const seller = await sellerWithShop(t);
    const me = as(t, seller.userId);
    await expect(me.mutation(api.billing.startCheckout, { plan: "pro", country: "CD", method: "mpesa" })).rejects.toThrow(/PAYMENTS_UNAVAILABLE/);
    await expect(me.mutation(api.billing.startCheckout, { plan: "pro", country: "KE" })).rejects.toThrow(/PAYMENTS_UNAVAILABLE/);
    await expect(me.mutation(api.billing.startCheckout, { plan: "pro", method: "card" })).rejects.toThrow(/PAYMENTS_UNAVAILABLE/);
  });

  test("the same choice reuses the open checkout; another method replaces it", async () => {
    const t = newTest();
    const { me, paymentId } = await start(t, { country: "KE", method: "mpesa" });
    expect(await me.mutation(api.billing.startCheckout, { plan: "pro", country: "KE", method: "mpesa" })).toBe(paymentId);
    const other = await me.mutation(api.billing.startCheckout, { plan: "pro", country: "KE", method: "card" });
    expect(other).not.toBe(paymentId);
    expect((await paymentOf(t, paymentId))?.status).toBe("cancelled");
  });
});

describe("renewing and upgrading", () => {
  test("a renewal extends from the current end", async () => {
    const t = newTest();
    const seller = await sellerWithShop(t);
    const end = Date.now() + 10 * DAY_MS;
    await setSubscription(t, seller.shopId, { plan: "pro", status: "active", periodEnd: end, source: "payment" });
    const me = as(t, seller.userId);
    const paymentId = await me.mutation(api.billing.startCheckout, { plan: "pro" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    verifyData = paid(paymentId, seller.shopId);
    await webhook(t, paymentId);
    expect((await subOf(t, seller.shopId))?.periodEnd).toBe(end + 30 * DAY_MS);
  });

  test("Pro → Business starts Business now, at the price minus the credit", async () => {
    const t = newTest();
    const seller = await sellerWithShop(t);
    const start = Date.now();
    await setSubscription(t, seller.shopId, {
      plan: "pro",
      status: "active",
      periodEnd: start + 15 * DAY_MS,
      paidStart: start - 15 * DAY_MS,
      paidEnd: start + 15 * DAY_MS,
      source: "payment",
    });
    const me = as(t, seller.userId);
    const paymentId = await me.mutation(api.billing.startCheckout, { plan: "business" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const payment = (await paymentOf(t, paymentId))!;
    expect(payment.creditMinor).toBeGreaterThan(0);
    verifyData = paid(paymentId, seller.shopId, { amount: payment.amountMinor, metadata: { paymentId, shopId: seller.shopId, plan: "business" } });
    await webhook(t, paymentId);
    expect(await subOf(t, seller.shopId)).toMatchObject({ plan: "business", periodEnd: start + 30 * DAY_MS });
  });
});

describe("who can do what", () => {
  test("another shop's payment is NOT_FOUND for confirmReturn; only the owner pays", async () => {
    const t = newTest();
    const { paymentId } = await checkout(t);
    const other = await sellerWithShop(t, "other@x.com", { slug: "other-shop" });
    await expect(as(t, other.userId).mutation(api.billing.confirmReturn, { paymentId })).rejects.toThrow(/NOT_FOUND/);
  });

  test("admins see every payment with its reference", async () => {
    const t = newTest();
    const { paymentId } = await checkout(t);
    const roles = await builtInRoles(t);
    const admin = as(t, await insertUserWithRole(t, "boss@vano.app", roles.super_admin));
    const list = await admin.query(api.admin.billing.payments, { paginationOpts: { numItems: 10, cursor: null } });
    expect(JSON.stringify(list)).toContain(paystackRef(paymentId));
  });
});

describe("provider choice", () => {
  test("the Paystack key wins over the mock; no key and no mock means payments are off", async () => {
    vi.stubEnv("PAYMENTS_PROVIDER", "mock");
    vi.stubEnv("PAYMENTS_MOCK_ENABLED", "true");
    const t = newTest();
    const { paymentId } = await checkout(t);
    expect((await paymentOf(t, paymentId))?.provider).toBe("paystack");

    vi.stubEnv("PAYSTACK_SECRET_KEY", "");
    const seller = await sellerWithShop(t, "b@x.com", { slug: "second-shop" });
    const id = await as(t, seller.userId).mutation(api.billing.startCheckout, { plan: "pro" });
    expect((await paymentOf(t, id))?.provider).toBe("mock");

    vi.stubEnv("PAYMENTS_PROVIDER", "");
    await expect(as(t, seller.userId).mutation(api.billing.startCheckout, { plan: "business" })).rejects.toThrow(/PAYMENTS_UNAVAILABLE/);
  });
});

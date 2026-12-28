import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { hasPermission } from "./lib/access";
import { fail } from "./lib/errors";
import { cleanCustomerPhone, customerNameProblem } from "./lib/salesRecords/rules";
import { nameKeyOf, requireShopCustomer, withCustomerDetails } from "./lib/customerStore";
import { logShopActivity } from "./lib/shopActivity";
import { requireOwnShop, sellerMutation, sellerQuery } from "./lib/seller";
import { currencyValidator } from "./lib/money";
import { buildCustomers } from "./lib/salesRecords/customers";
import { customerNoteProblem, usuallyBuys } from "./lib/salesRecords/customerInsights";
import { netOf } from "./lib/salesRecords/pricing";
import { LIST_MAX } from "./lib/salesRecords/rules";
import { shopTimeZone } from "./lib/timeZone";

/**
 * The customer list (CLAUDE.md "Sales tracking"), on every plan. Built from the shop's recorded sales (name and phone typed when recording),
 * grouped by phone (else by name): orders, items, total spent after returns,
 * last purchase. Personal data: `ownCustomers.view` only; one currency at a
 * time. Totals and dates need `ownCustomers.manage` (owner, Manager): other
 * roles get the name and phone only (`canInsights`).
 */
export const list = sellerQuery({
  permission: "ownCustomers.view",
  args: { currency: v.optional(currencyValidator) },
  handler: async (ctx, args) => {
    const shop = await requireOwnShop(ctx);
    const loaded = await ctx.db
      .query("salesRecords")
      .withIndex("by_shopId_and_soldAt", (q) => q.eq("shopId", shop._id))
      .order("desc")
      .take(LIST_MAX + 1);
    const currency = args.currency ?? shop.currency;
    const currencies = [shop.currency, ...new Set(loaded.map((r) => r.currency).filter((c) => c !== shop.currency))];
    const canInsights = hasPermission(ctx.access, "ownCustomers.manage");
    const built = buildCustomers(
      await withCustomerDetails(
        ctx,
        loaded.slice(0, LIST_MAX).filter((r) => r.currency === currency),
      ),
    );
    return {
      currency,
      canInsights,
      currencies,
      timeZone: shopTimeZone(shop),
      country: shop.country,
      /** Editing needs the same permissions as recording a sale. */
      canEdit: hasPermission(ctx.access, "ownSales.manage"),
      truncated: loaded.length > LIST_MAX,
      customers: canInsights
        ? built
        : built.map((c) => ({ ...c, orders: 0, items: 0, spent: 0, firstAt: 0, lastAt: 0, lastProduct: "" })),
    };
  },
});

/** Customers the search looks through (most recently active first). */
export const SEARCH_SCAN = 300;
export const SEARCH_RESULTS = 8;

const folded = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * Finds a returning customer while recording a sale: by name or phone digits
 * (empty = the latest few). Every plan, so only the permission matters:
 * recording needs `ownSales.manage`, the personal data `ownCustomers.view`
 * (without it, nothing is returned).
 */
export const search = sellerQuery({
  permission: "ownSales.manage",
  args: { q: v.string() },
  handler: async (ctx, { q }) => {
    if (!hasPermission(ctx.access, "ownCustomers.view")) return [];
    const shop = await requireOwnShop(ctx);
    const recent = await ctx.db
      .query("customers")
      .withIndex("by_shopId_and_updatedAt", (i) => i.eq("shopId", shop._id))
      .order("desc")
      .take(SEARCH_SCAN);
    const text = folded(q.trim());
    const digits = q.replace(/\D/g, "").replace(/^0+/, "");
    const found =
      text === ""
        ? recent
        : recent.filter(
            (c) => folded(c.name ?? "").includes(text) || (digits !== "" && (c.phone ?? "").replace(/\D/g, "").includes(digits)),
          );
    return found.slice(0, SEARCH_RESULTS).map((c) => ({
      _id: c._id,
      name: c.name ?? null,
      phone: c.phone ?? null,
    }));
  },
});

/**
 * Edits a customer's name and phone (every plan). The new values replace the
 * old ones everywhere (sales read the customer, they don't copy it). A phone
 * another customer already has is `CUSTOMER_PHONE_TAKEN`.
 */
export const update = sellerMutation({
  permission: "ownSales.manage",
  args: {
    customerId: v.id("customers"),
    name: v.optional(v.string()),
    phone: v.optional(v.string()),
  },
  returns: v.object({
    _id: v.id("customers"),
    name: v.union(v.string(), v.null()),
    phone: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => {
    if (!hasPermission(ctx.access, "ownCustomers.view")) fail("FORBIDDEN");
    const shop = await requireOwnShop(ctx);
    const customer = await requireShopCustomer(ctx, shop._id, args.customerId);
    if (customerNameProblem(args.name) !== null) fail("SALES_RECORD_CUSTOMER");
    const phone = cleanCustomerPhone(args.phone, shop.country);
    if (phone === null) fail("SALES_RECORD_CUSTOMER");
    const name = args.name?.trim() || undefined;
    if (name === undefined && phone === undefined) fail("SALES_RECORD_CUSTOMER");
    if (phone !== undefined && phone !== customer.phone) {
      const other = await ctx.db
        .query("customers")
        .withIndex("by_shopId_and_phone", (q) => q.eq("shopId", shop._id).eq("phone", phone))
        .first();
      if (other && other._id !== customer._id) fail("CUSTOMER_PHONE_TAKEN");
    }
    await ctx.db.patch("customers", customer._id, {
      name,
      phone,
      nameKey: phone === undefined ? nameKeyOf(name) : undefined,
      updatedAt: Date.now(),
    });
    await logShopActivity(ctx, shop, {
      actor: ctx.user,
      kind: "customer.updated",
      targetId: customer._id,
      targetLabel: name ?? phone ?? "",
    });
    return { _id: customer._id, name: name ?? null, phone: phone ?? null };
  },
});

/** Purchases read for one customer's panel. */
const DETAILS_MAX = 500;

/**
 * One customer's panel (owner and Managers, `ownCustomers.manage`): purchase
 * lines after returns, totals per currency (never mixed), "Usually buys" per
 * currency and the private note. Reversed and fully returned sales are left
 * out. Another shop's customer is NOT_FOUND.
 */
export const details = sellerQuery({
  permission: "ownCustomers.manage",
  args: { customerId: v.id("customers") },
  handler: async (ctx, { customerId }) => {
    if (!hasPermission(ctx.access, "ownCustomers.view")) fail("FORBIDDEN");
    const shop = await requireOwnShop(ctx);
    const customer = await requireShopCustomer(ctx, shop._id, customerId);
    const records = await ctx.db
      .query("salesRecords")
      .withIndex("by_customerId", (q) => q.eq("customerId", customerId))
      .order("desc")
      .take(DETAILS_MAX);
    const lines: {
      _id: Id<"salesRecords">;
      productName: string;
      category: Doc<"salesRecords">["category"];
      size: string | null;
      color: string | null;
      quantity: number;
      total: number;
      currency: Doc<"salesRecords">["currency"];
      soldAt: number;
    }[] = [];
    for (const r of records) {
      if (r.status !== "recorded") continue;
      const net = netOf(r);
      if (net.quantity === 0) continue;
      lines.push({
        _id: r._id,
        productName: r.productName,
        category: r.category,
        size: r.size ?? null,
        color: r.color ?? null,
        quantity: net.quantity,
        total: net.total,
        currency: r.currency,
        soldAt: r.soldAt,
      });
    }
    const currencies = [...new Set(lines.map((l) => l.currency))];
    return {
      note: customer.note ?? "",
      truncated: records.length === DETAILS_MAX,
      lines,
      byCurrency: currencies.map((currency) => {
        const own = lines.filter((l) => l.currency === currency);
        return {
          currency,
          purchases: own.length,
          items: own.reduce((n, l) => n + l.quantity, 0),
          spent: own.reduce((n, l) => n + l.total, 0),
          usually: usuallyBuys(
            own.map((l) => ({ category: l.category, size: l.size ?? undefined, color: l.color ?? undefined, quantity: l.quantity, total: l.total })),
            own.length,
          ),
        };
      }),
    };
  },
});

/**
 * Saves or clears a customer's private note (owner and Managers). Empty
 * clears it. The note text is never written to Activity.
 */
export const setNote = sellerMutation({
  permission: "ownSales.manage",
  args: { customerId: v.id("customers"), note: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (!hasPermission(ctx.access, "ownCustomers.manage")) fail("FORBIDDEN");
    const shop = await requireOwnShop(ctx);
    const customer = await requireShopCustomer(ctx, shop._id, args.customerId);
    if (customerNoteProblem(args.note) !== null) fail("CUSTOMER_NOTE_TOO_LONG");
    const note = args.note.trim() || undefined;
    if (note === customer.note) return null;
    await ctx.db.patch("customers", customer._id, { note });
    await logShopActivity(ctx, shop, {
      actor: ctx.user,
      kind: "customer.noteEdited",
      targetId: customer._id,
      targetLabel: customer.name ?? customer.phone ?? "",
    });
    return null;
  },
});

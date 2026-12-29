import { normalizeLegacyColors } from "./lib/colors";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { hasPermission } from "./lib/access";
import { isDay } from "./lib/days";
import { normalizeCode, codeTextProblem } from "./lib/discountCodes/code";
import { evaluateCode } from "./lib/discountCodes/active";
import { codeByText } from "./lib/discountCodes/store";
import type { CodeResult } from "./lib/discountCodes/validators";
import { getEntitlements, hasFeature, requireCan } from "./lib/entitlements";
import { fail } from "./lib/errors";
import { customerOfRecord, findOrCreateCustomer, loadCustomers, requireShopCustomer } from "./lib/customerStore";
import { currencyValidator } from "./lib/money";
import { urlOf } from "./lib/images";
import { applyPieces, applyStock, notifyFewLeft, notifySoldOut, piecesTracked, recordProductEvent } from "./lib/productStock";
import { takePieces } from "./lib/stock";
import { withinHistory } from "./lib/salesRecords/history";
import { historyCutoff } from "./lib/salesRecords/historyWindow";
import { saleForProduct } from "./lib/sales/store";
import { currenciesOf, netOf, recordTotals, suggestedPrice, sumRecords } from "./lib/salesRecords/pricing";
import {
  cleanCustomerPhone,
  cleanOption,
  customerNameProblem,
  finalPriceProblem,
  HISTORY_MAX,
  LIST_MAX,
  noteProblem,
  quantityProblem,
  refundProblem,
  soldAtProblem,
} from "./lib/salesRecords/rules";
import { recordInputFields, recordStatusValidator, saleSourceValidator } from "./lib/salesRecords/validators";
import { sortOrderValidator } from "./lib/listOrder";
import { logShopActivity } from "./lib/shopActivity";
import { memberLabel } from "./lib/team";
import {
  requireOwnProduct,
  requireOwnShop,
  sellerMutation,
  sellerQuery,
  type SellerMutationCtx,
  type SellerQueryCtx,
} from "./lib/seller";
import { localDay, shopTimeZone, timeZoneProblem } from "./lib/timeZone";

/**
 * Recorded sales (CLAUDE.md "Sales tracking"): a seller marks a product
 * as sold; the row keeps a snapshot so reports stay right whatever happens
 * to the product later. Available on every plan: the plan only decides how
 * many months of history are shown (`salesHistoryMonths`; older sales are
 * kept, never deleted), who recorded each sale (`salesAttribution`) and
 * returns (`salesRefunds`).
 * Not to be confused with `sales.ts` (promotions, shown as "Offers").
 */

const PERMISSION = "ownSales.manage" as const;
const REFUNDS = { kind: "feature", feature: "salesRefunds" } as const;

/** Mutations: a sale older than the plan's history can't be edited, refunded or undone. */
async function requireWithinHistory(ctx: SellerMutationCtx, shop: Doc<"shops">, record: Doc<"salesRecords">, now: number) {
  if (!withinHistory(record.day, await historyCutoff(ctx, shop, now))) fail("SALES_HISTORY_LOCKED");
}

type View = { customer: boolean; who: boolean };

/** What the seller may see of each sale: customer data (`ownCustomers.view`), who recorded it (`salesAttribution`). */
async function viewFor(ctx: SellerQueryCtx, shop: Doc<"shops">): Promise<View> {
  return { customer: canSeeCustomers(ctx), who: await hasFeature(ctx, shop, "salesAttribution") };
}

/** Customer name / phone are personal data: owner and permitted team only. */
function canSeeCustomers(ctx: SellerQueryCtx): boolean {
  return hasPermission(ctx.access, "ownCustomers.view");
}

/** One of the caller's recorded sales; another shop's is NOT_FOUND. */
async function requireOwnRecord(
  ctx: SellerQueryCtx,
  recordId: Id<"salesRecords">,
): Promise<{ shop: Doc<"shops">; record: Doc<"salesRecords"> }> {
  const shop = await requireOwnShop(ctx);
  const record = await ctx.db.get("salesRecords", recordId);
  if (!record || record.shopId !== shop._id) fail("NOT_FOUND");
  return { shop, record };
}

/** The record as the seller UI shows it (customer only with permission). */
async function recordView(
  ctx: QueryCtx,
  record: Doc<"salesRecords">,
  view: View,
  urls: Map<string, string | null> = new Map(),
  labels: Map<string, string> = new Map(),
  customers: ReadonlyMap<Id<"customers">, Doc<"customers">> = new Map(),
) {
  const customer = customerOfRecord(record, customers);
  let photoUrl: string | null = null;
  // Who marked it (CLAUDE.md "Team accounts"): their name, else their email.
  if (view.who && !labels.has(record.createdBy)) labels.set(record.createdBy, memberLabel(await ctx.db.get("users", record.createdBy)));
  if (record.photoId) {
    if (!urls.has(record.photoId)) urls.set(record.photoId, await urlOf(ctx, record.photoId));
    photoUrl = urls.get(record.photoId) ?? null;
  }
  return {
    _id: record._id,
    productId: record.productId,
    productName: record.productName,
    photoUrl,
    category: record.category,
    size: record.size ?? null,
    color: record.color ?? null,
    normalUnitPrice: record.normalUnitPrice,
    finalUnitPrice: record.finalUnitPrice,
    quantity: record.quantity,
    total: record.total,
    discount: record.discount,
    offer: record.offer ?? null,
    source: record.source,
    customerId: view.customer ? (record.customerId ?? null) : null,
    customerName: view.customer ? (customer.name ?? null) : null,
    customerPhone: view.customer ? (customer.phone ?? null) : null,
    note: view.customer ? (record.note ?? null) : null,
    refundedQuantity: record.refundedQuantity ?? 0,
    refundedAmount: record.refundedAmount ?? 0,
    /** What is left after returns. */
    netQuantity: netOf(record).quantity,
    netTotal: netOf(record).total,
    /** The currency the sale was made in (never changes with the shop's). */
    currency: record.currency,
    soldAt: record.soldAt,
    day: record.day,
    markedSoldOut: record.markedSoldOut,
    status: record.status,
    reversedAt: record.reversedAt ?? null,
    version: record.version,
    /** Only with `salesAttribution` (Business); null otherwise. */
    recordedBy: view.who ? (labels.get(record.createdBy) ?? "—") : null,
  };
}

/** What a code gives on this product right now (the seller's own code; uses aren't counted). */
async function codeFor(
  ctx: QueryCtx,
  shop: Doc<"shops">,
  product: Doc<"products">,
  sale: { price: number } | null,
  text: string | undefined,
  now: number,
): Promise<CodeResult | null> {
  if (text === undefined || text.trim() === "") return null;
  const normalized = normalizeCode(text);
  const entitled = codeTextProblem(normalized) === null && (await hasFeature(ctx, shop, "discountCodes"));
  const code = entitled ? await codeByText(ctx, shop._id, normalized) : null;
  // The customer's Order tap already counted the use: a used-up code still
  // describes the price they got.
  return evaluateCode({ code, product, sale, currency: shop.currency, now, alreadyUsed: true });
}

/**
 * What the "Mark as sold" dialog shows for a product: the snapshot, the
 * price to prefill (running sale or a valid code, best for the customer)
 * and the sold-out default. `now` comes from the browser (queries never
 * read the clock); `record` checks everything again.
 */
export const quote = sellerQuery({
  permission: PERMISSION,
  args: { productId: v.id("products"), code: v.optional(v.string()), now: v.number() },
  handler: async (ctx, { productId, code, now }) => {
    const { shop, product } = await requireOwnProduct(ctx, productId);
    const sale = await saleForProduct(ctx, shop, product);
    const codeResult = await codeFor(ctx, shop, product, sale, code, now);
    const suggested = suggestedPrice({ normalPrice: product.price, sale, code: codeResult });
    const tracked = product.pieces !== undefined && (await hasFeature(ctx, shop, "stockManagement"));
    return {
      product: {
        _id: product._id,
        name: product.name,
        coverUrl: await urlOf(ctx, product.imageIds[0]),
        sizes: product.sizes,
        colors: normalizeLegacyColors(product.colors),
        price: product.price,
        soldOut: product.soldOut,
      },
      currency: shop.currency,
      country: shop.country,
      timeZone: shopTimeZone(shop),
      hasTimeZone: shop.timeZone !== undefined,
      suggestedPrice: suggested.price,
      offer: suggested.offer,
      codeStatus: codeResult?.status ?? null,
      /** Pieces left when the count is tracked (a sale takes its quantity), else null. */
      pieces: tracked ? (product.pieces ?? null) : null,
      canSeeCustomers: canSeeCustomers(ctx),
      /** Whether the shop's code field is useful (the plan has discount codes). */
      canUseCodes: await hasFeature(ctx, shop, "discountCodes"),
    };
  },
});

type CleanEdit = { finalUnitPrice: number; quantity: number; soldAt: number };

function checkEdit(input: CleanEdit, now: number): void {
  if (quantityProblem(input.quantity) !== null) fail("SALES_RECORD_QUANTITY");
  if (finalPriceProblem(input.finalUnitPrice) !== null) fail("SALES_RECORD_PRICE");
  if (soldAtProblem(input.soldAt, now) !== null) fail("SALES_RECORD_DATE");
}

/** The shop's zone, saving the browser's on the first sale of a shop without one. */
export async function zoneFor(ctx: SellerMutationCtx, shop: Doc<"shops">, browserZone: string | undefined): Promise<string> {
  if (shop.timeZone === undefined && browserZone !== undefined && timeZoneProblem(browserZone) === null) {
    await ctx.db.patch("shops", shop._id, { timeZone: browserZone });
    return browserZone;
  }
  return shopTimeZone(shop);
}


/**
 * The customer of a sale being recorded: a picked one, else the typed
 * name / phone (found again or created); null when none was given. Shared
 * by `record` and the bundle sale (`bundleRecords.ts`).
 */
export async function resolveSaleCustomer(
  ctx: SellerMutationCtx,
  shop: Doc<"shops">,
  args: { customerId?: Id<"customers">; customerName?: string; customerPhone?: string },
  now: number,
): Promise<Id<"customers"> | null> {
  let customerId: Id<"customers"> | null = null;
  if (args.customerId !== undefined) {
    if (!canSeeCustomers(ctx)) fail("FORBIDDEN");
    customerId = (await requireShopCustomer(ctx, shop._id, args.customerId))._id;
  } else {
    if (customerNameProblem(args.customerName) !== null) fail("SALES_RECORD_CUSTOMER");
    const customerPhone = cleanCustomerPhone(args.customerPhone, shop.country);
    if (customerPhone === null) fail("SALES_RECORD_CUSTOMER");
    customerId = await findOrCreateCustomer(ctx, shop._id, { name: args.customerName, phone: customerPhone }, now);
  }
  if (customerId !== null) await ctx.db.patch("customers", customerId, { updatedAt: now });
  return customerId;
}

/**
 * Records a sale ("Confirm sale"). Everything is checked again here: the
 * options, the price, the date, the customer, and the offer is recomputed.
 * A product whose pieces are tracked loses the quantity sold (never more
 * than it has): "Few left" at 3 or fewer, "Sold out" at 0, and taking the
 * last piece notifies the seller. Untracked products don't change.
 */
export const record = sellerMutation({
  permission: PERMISSION,
  args: recordInputFields,
  returns: v.id("salesRecords"),
  handler: async (ctx, args) => {
    const { shop, product } = await requireOwnProduct(ctx, args.productId);
    const now = Date.now();
    checkEdit(args, now);
    if (noteProblem(args.note) !== null) fail("SALES_RECORD_NOTE");
    const size = cleanOption(args.size, product.sizes);
    const color = cleanOption(args.color, normalizeLegacyColors(product.colors));
    if (!size.ok || !color.ok) fail("SALES_RECORD_OPTION");
    const customerId = await resolveSaleCustomer(ctx, shop, args, now);
    if (args.timeZone !== undefined && timeZoneProblem(args.timeZone) !== null) fail("TIME_ZONE_INVALID");

    const tracked = await piecesTracked(ctx, shop, product);
    const left = tracked ? takePieces(product.pieces ?? 0, args.quantity) : null;
    if (left === "notEnough") fail("SALES_RECORD_STOCK");
    const zone = await zoneFor(ctx, shop, args.timeZone);
    const sale = await saleForProduct(ctx, shop, product);
    const codeResult = await codeFor(ctx, shop, product, sale, args.code, now);
    const { offer } = suggestedPrice({ normalPrice: product.price, sale, code: codeResult });
    const totals = recordTotals({
      normalUnitPrice: product.price,
      finalUnitPrice: args.finalUnitPrice,
      quantity: args.quantity,
    });
    const recordId = await ctx.db.insert("salesRecords", {
      shopId: shop._id,
      productId: product._id,
      productName: product.name,
      photoId: product.imageIds[0],
      category: product.category,
      size: size.value,
      color: color.value,
      currency: shop.currency,
      normalUnitPrice: product.price,
      finalUnitPrice: args.finalUnitPrice,
      quantity: args.quantity,
      ...totals,
      // Private snapshot for profit later; never returned by the lists.
      unitCost: product.costPrice,
      offer: offer ?? undefined,
      source: args.source,
      customerId: customerId ?? undefined,
      note: args.note?.trim() || undefined,
      soldAt: args.soldAt,
      day: localDay(args.soldAt, zone),
      markedSoldOut: false,
      status: "recorded",
      createdBy: ctx.user._id,
      updatedAt: now,
      version: 1,
    });
    const by = { byUserId: ctx.user._id, salesRecordId: recordId };
    if (left === null) await recordProductEvent(ctx, product, "sold", { at: now, ...by });
    else {
      const soldOut = await applyPieces(ctx, product, left, now, by, { kind: "sold", soldAt: args.soldAt });
      await ctx.db.patch("salesRecords", recordId, { piecesTaken: args.quantity, markedSoldOut: soldOut });
      if (soldOut) await notifySoldOut(ctx, shop, product, now);
      else await notifyFewLeft(ctx, shop, product, left);
    }
    await logShopActivity(ctx, shop, {
      actor: ctx.user,
      kind: "sale.recorded",
      targetId: recordId,
      targetLabel: product.name,
    });
    return recordId;
  },
});

/** Changes a sale's price, quantity or date (`expectedVersion` guards against a stale edit). */
export const update = sellerMutation({
  permission: PERMISSION,
  args: {
    recordId: v.id("salesRecords"),
    expectedVersion: v.number(),
    finalUnitPrice: v.number(),
    quantity: v.number(),
    soldAt: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { recordId, expectedVersion, ...input }) => {
    const { shop, record } = await requireOwnRecord(ctx, recordId);
    const now = Date.now();
    await requireWithinHistory(ctx, shop, record, now);
    if (record.status === "reversed") fail("SALES_RECORD_REVERSED");
    // Returns change what is left of the sale: undo it and record it again instead.
    if ((record.refundedQuantity ?? 0) > 0) fail("SALES_RECORD_REFUNDED");
    if (record.version !== expectedVersion) fail("SALES_RECORD_STALE");
    checkEdit(input, now);
    const { moved, ...stock } = await editStock(ctx, shop, record, input.quantity, now);
    const totals = recordTotals({ normalUnitPrice: record.normalUnitPrice, ...input });
    await ctx.db.patch("salesRecords", recordId, {
      ...input,
      ...totals,
      ...stock,
      day: localDay(input.soldAt, shopTimeZone(shop)),
      updatedAt: now,
      version: record.version + 1,
    });
    // A quantity change that moved pieces already wrote its history row (with change and balance).
    if (!moved) {
      await recordProductEvent(ctx, recordSubject(record), "saleEdited", {
        at: now,
        byUserId: ctx.user._id,
        salesRecordId: recordId,
      });
    }
    await logShopActivity(ctx, shop, {
      actor: ctx.user,
      kind: "sale.edited",
      targetId: recordId,
      targetLabel: record.productName,
    });
    return null;
  },
});

/** The record's product when it still exists in its shop, else null. */
async function recordProduct(ctx: SellerMutationCtx, record: Doc<"salesRecords">) {
  const product = await ctx.db.get("products", record.productId);
  return product && product.shopId === record.shopId ? product : null;
}

/**
 * A quantity change on a sale that took pieces: the difference is taken
 * from (or given back to) the product's count, never more than it has.
 * Nothing changes when the count isn't tracked anymore.
 */
async function editStock(
  ctx: SellerMutationCtx,
  shop: Doc<"shops">,
  record: Doc<"salesRecords">,
  quantity: number,
  now: number,
): Promise<{ piecesTaken?: number; markedSoldOut?: boolean; moved?: boolean }> {
  if (record.piecesTaken === undefined || quantity === record.piecesTaken) return {};
  const product = await recordProduct(ctx, record);
  if (!product || !(await piecesTracked(ctx, shop, product))) return {};
  const left = takePieces(product.pieces ?? 0, quantity - record.piecesTaken);
  if (left === "notEnough") fail("SALES_RECORD_STOCK");
  const soldOut = await applyPieces(ctx, product, left, now, { byUserId: ctx.user._id, salesRecordId: record._id }, { kind: "saleEdited" });
  if (soldOut) await notifySoldOut(ctx, shop, product, now);
  return { piecesTaken: quantity, moved: true, ...(soldOut ? { markedSoldOut: true } : {}) };
}

/** The product a record is about, for its history (it may be deleted). */
function recordSubject(record: Doc<"salesRecords">) {
  return { _id: record.productId, shopId: record.shopId, name: record.productName };
}

/**
 * Reverses a sale: kept in the list (tagged), excluded from every total.
 * The pieces it took go back to a tracked product (no longer sold out
 * once it has some again); an untracked product this sale marked sold out
 * is put back on sale. "Back in stock" follows its usual rule.
 */
export const reverse = sellerMutation({
  permission: PERMISSION,
  args: { recordId: v.id("salesRecords"), expectedVersion: v.number() },
  returns: v.null(),
  handler: async (ctx, { recordId, expectedVersion }) => {
    const { shop, record } = await requireOwnRecord(ctx, recordId);
    const now = Date.now();
    await requireWithinHistory(ctx, shop, record, now);
    if (record.status === "reversed") fail("SALES_RECORD_REVERSED");
    if (record.version !== expectedVersion) fail("SALES_RECORD_STALE");
    await ctx.db.patch("salesRecords", recordId, {
      status: "reversed",
      reversedAt: now,
      updatedAt: now,
      version: record.version + 1,
    });
    const by = { byUserId: ctx.user._id, salesRecordId: recordId };
    await logShopActivity(ctx, shop, {
      actor: ctx.user,
      kind: "sale.reversed",
      targetId: recordId,
      targetLabel: record.productName,
    });
    const product = await recordProduct(ctx, record);
    if (product && record.piecesTaken !== undefined && (await piecesTracked(ctx, shop, product))) {
      await applyPieces(ctx, product, (product.pieces ?? 0) + record.piecesTaken, now, by, { kind: "saleReversed" });
      return null;
    }
    await recordProductEvent(ctx, recordSubject(record), "saleReversed", { at: now, ...by });
    if (!product) return null;
    if (record.markedSoldOut && product.soldOut && !(await piecesTracked(ctx, shop, product))) {
      await applyStock(ctx, product, false, now, by);
    }
    return null;
  },
});

/**
 * A return (Business, `salesRefunds`): some of the items come back and the
 * seller gives money back. The sale keeps its own figures and shows what is
 * left (`netOf`); totals and reports count only that. With `restock` the
 * pieces go back on a tracked product (and are no longer "taken" by this
 * sale, so undoing it later never gives them back twice). A sale with a
 * return can't be edited, only undone.
 */
export const refund = sellerMutation({
  permission: PERMISSION,
  args: {
    recordId: v.id("salesRecords"),
    expectedVersion: v.number(),
    quantity: v.number(),
    /** Integer minor units given back in total for these items. */
    amount: v.number(),
    restock: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, { recordId, expectedVersion, quantity, amount, restock }) => {
    const { shop, record } = await requireOwnRecord(ctx, recordId);
    await requireCan(ctx, shop, REFUNDS);
    const now = Date.now();
    await requireWithinHistory(ctx, shop, record, now);
    if (record.status === "reversed") fail("SALES_RECORD_REVERSED");
    if (record.version !== expectedVersion) fail("SALES_RECORD_STALE");
    const left = netOf(record);
    if (refundProblem({ quantity, amount }, { remaining: left.quantity, remainingTotal: left.total }) !== null) {
      fail("SALES_RECORD_REFUND");
    }
    const by = { byUserId: ctx.user._id, salesRecordId: recordId };
    const product = await recordProduct(ctx, record);
    let piecesTaken = record.piecesTaken;
    let moved = false;
    if (product && restock && record.piecesTaken !== undefined && (await piecesTracked(ctx, shop, product))) {
      const back = Math.min(quantity, record.piecesTaken);
      await applyPieces(ctx, product, (product.pieces ?? 0) + back, now, by, { kind: "saleRefunded" });
      piecesTaken = record.piecesTaken - back;
      moved = back > 0;
    }
    await ctx.db.patch("salesRecords", recordId, {
      refundedQuantity: (record.refundedQuantity ?? 0) + quantity,
      refundedAmount: (record.refundedAmount ?? 0) + amount,
      ...(piecesTaken !== record.piecesTaken ? { piecesTaken } : {}),
      updatedAt: now,
      version: record.version + 1,
    });
    if (!moved) await recordProductEvent(ctx, recordSubject(record), "saleRefunded", { at: now, ...by });
    await logShopActivity(ctx, shop, {
      actor: ctx.user,
      kind: "sale.refunded",
      targetId: recordId,
      targetLabel: record.productName,
    });
    return null;
  },
});

/**
 * The Sales page (the shared list, CLAUDE.md "UI"): the latest sales, or
 * those between two days of the shop's zone (either bound alone works),
 * newest first unless `order` says otherwise; filtered by source, status,
 * product and search (product name, and the customer name when allowed).
 * Totals cover the filtered list (reversed sales listed, never counted).
 * At most LIST_MAX rows are read (`truncated` beyond). Only the plan's
 * history window is listed: `hiddenOlder` says whether older sales exist
 * (kept, never deleted). `now` comes from the browser (rounded to the hour).
 */
export const listMine = sellerQuery({
  // The Reports CSV reuses this list (CLAUDE.md "Sales tracking").
  permission: [PERMISSION, "ownReports.view"],
  args: {
    now: v.number(),
    from: v.optional(v.string()),
    to: v.optional(v.string()),
    source: v.optional(saleSourceValidator),
    status: v.optional(recordStatusValidator),
    productId: v.optional(v.string()),
    search: v.optional(v.string()),
    order: v.optional(sortOrderValidator),
    /** Sales are listed and totalled in one currency; missing = the shop's current one. */
    currency: v.optional(currencyValidator),
  },
  handler: async (ctx, args) => {
    const shop = await requireOwnShop(ctx);
    const { to } = args;
    if ((args.from !== undefined && !isDay(args.from)) || (to !== undefined && !isDay(to)) || (args.from && to && args.from > to)) {
      fail("SALES_RECORD_INVALID");
    }
    // The plan's window raises the lower bound; sales before it stay hidden.
    const cutoff = await historyCutoff(ctx, shop, args.now);
    const from = cutoff !== null && (args.from === undefined || args.from < cutoff) ? cutoff : args.from;
    if (from !== undefined && to !== undefined && from > to) {
      return emptyList(ctx, shop, args.currency, true);
    }
    const loaded =
      from === undefined && to === undefined
        ? await ctx.db
            .query("salesRecords")
            .withIndex("by_shopId_and_soldAt", (q) => q.eq("shopId", shop._id))
            .order("desc")
            .take(LIST_MAX + 1)
        : await ctx.db
            .query("salesRecords")
            .withIndex("by_shopId_and_day", (q) => {
              const shopRange = q.eq("shopId", shop._id);
              if (from !== undefined && to !== undefined) return shopRange.gte("day", from).lte("day", to);
              if (from !== undefined) return shopRange.gte("day", from);
              return shopRange.lte("day", to!);
            })
            .order("desc")
            .take(LIST_MAX + 1);
    const truncated = loaded.length > LIST_MAX;
    const direction = args.order === "asc" ? 1 : -1;
    const all = loaded.slice(0, LIST_MAX);
    // Earlier sales keep their currency; totals are never mixed (CLAUDE.md "Money").
    const currency = args.currency ?? shop.currency;
    const currencies = currenciesOf(all, shop.currency);
    const records = all.filter((r) => r.currency === currency).sort((a, b) => direction * (a.soldAt - b.soldAt));

    const view = await viewFor(ctx, shop);
    const customers = view.customer ? await loadCustomers(ctx, records) : new Map();
    const search = args.search?.trim().toLowerCase() ?? "";
    const shown = records.filter(
      (r) =>
        (args.source === undefined || r.source === args.source) &&
        (args.status === undefined || r.status === args.status) &&
        (args.productId === undefined || r.productId === args.productId) &&
        (search === "" ||
          r.productName.toLowerCase().includes(search) ||
          (view.customer && (customerOfRecord(r, customers).name ?? "").toLowerCase().includes(search))),
    );
    // Products of the loaded sales (deleted ones included), for the filter.
    const products = new Map<string, string>();
    for (const r of records) if (!products.has(r.productId)) products.set(r.productId, r.productName);

    const urls = new Map<string, string | null>();
    const labels = new Map<string, string>();
    return {
      rows: await Promise.all(shown.map((r) => recordView(ctx, r, view, urls, labels, customers))),
      totals: sumRecords(shown),
      products: [...products].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
      truncated,
      hiddenOlder: await hasOlder(ctx, shop, cutoff),
      historyMonths: (await getEntitlements(ctx, shop, args.now)).limits.salesHistoryMonths,
      currency,
      currencies,
      timeZone: shopTimeZone(shop),
      canSeeCustomers: view.customer,
      canSeeWho: view.who,
    };
  },
});

/** Whether the shop has sales before the history window (so the page can say they're kept). */
async function hasOlder(ctx: QueryCtx, shop: Doc<"shops">, cutoff: string | null): Promise<boolean> {
  if (cutoff === null) return false;
  const older = await ctx.db
    .query("salesRecords")
    .withIndex("by_shopId_and_day", (q) => q.eq("shopId", shop._id).lt("day", cutoff))
    .first();
  return older !== null;
}

/** A list with nothing in it (the asked range is entirely before the window). */
async function emptyList(ctx: SellerQueryCtx, shop: Doc<"shops">, currency: Doc<"shops">["currency"] | undefined, hiddenOlder: boolean) {
  const view = await viewFor(ctx, shop);
  return {
    rows: [] as Awaited<ReturnType<typeof recordView>>[],
    totals: sumRecords([]),
    products: [] as { id: string; name: string }[],
    truncated: false,
    hiddenOlder,
    historyMonths: (await getEntitlements(ctx, shop)).limits.salesHistoryMonths,
    currency: currency ?? shop.currency,
    currencies: [shop.currency],
    timeZone: shopTimeZone(shop),
    canSeeCustomers: view.customer,
    canSeeWho: view.who,
  };
}

/** One sale for the details drawer, or null (bad id / another shop's / outside the history window). */
export const get = sellerQuery({
  permission: PERMISSION,
  args: { recordId: v.string(), now: v.number() },
  handler: async (ctx, { recordId, now }) => {
    const shop = await requireOwnShop(ctx);
    const id = ctx.db.normalizeId("salesRecords", recordId);
    const record = id ? await ctx.db.get("salesRecords", id) : null;
    if (!record || record.shopId !== shop._id) return null;
    if (!withinHistory(record.day, await historyCutoff(ctx, shop, now))) return null;
    const view = await viewFor(ctx, shop);
    const product = await ctx.db.get("products", record.productId);
    const { limits } = await getEntitlements(ctx, shop, now);
    return {
      ...(await recordView(ctx, record, view, undefined, undefined, view.customer ? await loadCustomers(ctx, [record]) : undefined)),
      currency: record.currency,
      timeZone: shopTimeZone(shop),
      productExists: product !== null && product.shopId === shop._id,
      /** Pieces a reversal gives back to the product's stock, or null. */
      piecesTaken: record.piecesTaken ?? null,
      /** Whether this plan can record returns (the button shows a lock otherwise). */
      canRefund: limits.features.includes("salesRefunds"),
    };
  },
});

/** A product's last sales and history rows (the product page card), inside the plan's history window. */
export const productHistory = sellerQuery({
  permission: PERMISSION,
  args: { productId: v.id("products"), now: v.number() },
  handler: async (ctx, { productId, now }) => {
    const { shop } = await requireOwnProduct(ctx, productId);
    const cutoff = await historyCutoff(ctx, shop, now);
    const view = await viewFor(ctx, shop);
    const records = await ctx.db
      .query("salesRecords")
      .withIndex("by_productId", (q) => q.eq("productId", productId))
      .order("desc")
      .take(HISTORY_MAX * 3);
    const events = await ctx.db
      .query("productEvents")
      .withIndex("by_productId_and_at", (q) => q.eq("productId", productId))
      .order("desc")
      .take(HISTORY_MAX * 3);
    const labels = new Map<string, string>();
    const customers = view.customer ? await loadCustomers(ctx, records) : undefined;
    const sales = [];
    for (const r of records.filter((r) => withinHistory(r.day, cutoff)).slice(0, HISTORY_MAX)) {
      sales.push(await recordView(ctx, r, view, new Map(), labels, customers));
    }
    // History rows follow the same window (an event is as old as its time).
    const since = cutoff === null ? 0 : Date.parse(`${cutoff}T00:00:00Z`) - 14 * 3_600_000;
    const eventRows = [];
    for (const e of events.filter((e) => e.at >= since).slice(0, HISTORY_MAX)) {
      if (view.who && e.byUserId && !labels.has(e.byUserId)) labels.set(e.byUserId, memberLabel(await ctx.db.get("users", e.byUserId)));
      eventRows.push({
        _id: e._id,
        kind: e.kind,
        at: e.at,
        salesRecordId: e.salesRecordId ?? null,
        /** Who did it (CLAUDE.md "Team accounts"); null for automatic changes or without `salesAttribution`. */
        by: view.who && e.byUserId ? (labels.get(e.byUserId) ?? null) : null,
      });
    }
    return {
      currency: shop.currency,
      timeZone: shopTimeZone(shop),
      sales,
      events: eventRows,
    };
  },
});

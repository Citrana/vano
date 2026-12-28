import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { getEntitlements } from "./entitlements";
import { notify } from "./notify";
import { RESTOCK_MS, stockChange } from "./restock";
import { isTracked, stockFlags } from "./stock";
import type { ProductEventKind } from "./salesRecords/validators";

/**
 * The one writer of a product's "Sold out" state, its pieces in stock and
 * its history (CLAUDE.md "Sales tracking"): `products.setSoldOut`,
 * `products.update` and recorded sales go through `applyStock` /
 * `stockUpdate` / `applyPieces`, so every change lands in `productEvents`.
 */

/** Adds a row to the product's history. */
export async function recordProductEvent(
  ctx: MutationCtx,
  product: Pick<Doc<"products">, "_id" | "shopId" | "name">,
  kind: ProductEventKind,
  extra: {
    at: number;
    byUserId?: Id<"users">;
    salesRecordId?: Id<"salesRecords">;
    /** Pieces moved (negative = taken) and the count right after (Stock page history). */
    change?: number;
    balance?: number;
    note?: string;
  },
): Promise<void> {
  await ctx.db.insert("productEvents", {
    shopId: product.shopId,
    productId: product._id,
    productName: product.name,
    kind,
    at: extra.at,
    byUserId: extra.byUserId,
    salesRecordId: extra.salesRecordId,
    change: extra.change,
    balance: extra.balance,
    note: extra.note,
  });
}

/** The history kinds that are about a sale: they move `soldPieces`. */
const SALE_KINDS: readonly ProductEventKind[] = ["sold", "saleEdited", "saleReversed", "saleRefunded"];

/** What a pieces move is recorded as in the product's history (`productEvents`, with change and balance). */
export type PiecesEvent = { kind: ProductEventKind; note?: string; soldAt?: number };

/**
 * The counters the Stock page reads (`soldPieces`, `lastSoldAt`): sale moves
 * add to / take from the pieces sold, a "sold" move stamps the sale's date.
 */
function soldCounters(product: Doc<"products">, event: PiecesEvent | undefined, change: number, now: number) {
  if (!event || !SALE_KINDS.includes(event.kind) || change === 0) return {};
  return {
    soldPieces: Math.max(0, (product.soldPieces ?? 0) - change),
    ...(event.kind === "sold" ? { lastSoldAt: Math.max(product.lastSoldAt ?? 0, event.soldAt ?? now) } : {}),
  };
}

/** Schedules the end of "Back in stock" for a restock (lib/restock.ts). */
export async function scheduleRestockEnd(ctx: MutationCtx, productId: Id<"products">, restockedAt: number) {
  await ctx.scheduler.runAt(restockedAt + RESTOCK_MS, internal.productJobs.endBackInStock, { productId, restockedAt });
}

/**
 * The stock fields after setting `soldOut` (`stockChange`), plus the
 * history row and the "Back in stock" job. Doesn't write the product:
 * callers patch / replace it with `fields` (so `products.update` keeps
 * one `replace`). Nothing happens when the state doesn't change.
 */
export async function stockUpdate(
  ctx: MutationCtx,
  product: Doc<"products">,
  soldOut: boolean,
  now: number,
  by: { byUserId?: Id<"users">; salesRecordId?: Id<"salesRecords"> },
): Promise<ReturnType<typeof stockChange>["fields"]> {
  const stock = stockChange(product, soldOut, now);
  if (product.soldOut !== soldOut) {
    await recordProductEvent(ctx, product, soldOut ? "soldOut" : "backOnSale", { at: now, ...by });
    if (stock.restocked) await scheduleRestockEnd(ctx, product._id, now);
  }
  return stock.fields;
}

/** Sets "Sold out" on a product (patch), with its history. Returns whether it changed. */
export async function applyStock(
  ctx: MutationCtx,
  product: Doc<"products">,
  soldOut: boolean,
  now: number,
  by: { byUserId?: Id<"users">; salesRecordId?: Id<"salesRecords"> },
): Promise<boolean> {
  if (product.soldOut === soldOut) return false;
  const fields = await stockUpdate(ctx, product, soldOut, now, by);
  await ctx.db.patch("products", product._id, { ...fields, updatedAt: now });
  return true;
}

/** Whether the product's pieces drive its labels now (count set, plan has `stockManagement`). */
export async function piecesTracked(ctx: MutationCtx, shop: Doc<"shops">, product: Pick<Doc<"products">, "pieces">) {
  if (product.pieces === undefined) return false;
  const { limits } = await getEntitlements(ctx, shop, Date.now());
  return isTracked(product, limits);
}

/**
 * Sets a tracked product's pieces: "Few left" at 3 or fewer, "Sold out" at
 * 0 (with its history row; coming back from 0 marks it back in stock).
 * With `event`, the move is also written to the product's history with its
 * change and balance (and sale moves keep `soldPieces` / `lastSoldAt`).
 * Returns whether this change sold the product out.
 */
export async function applyPieces(
  ctx: MutationCtx,
  product: Doc<"products">,
  pieces: number,
  now: number,
  by: { byUserId?: Id<"users">; salesRecordId?: Id<"salesRecords"> },
  event?: PiecesEvent,
): Promise<boolean> {
  const flags = stockFlags(pieces);
  const change = pieces - (product.pieces ?? 0);
  if (event) await recordProductEvent(ctx, product, event.kind, { at: now, ...by, change, balance: pieces, note: event.note });
  const fields = await stockUpdate(ctx, product, flags.soldOut, now, by);
  await ctx.db.patch("products", product._id, {
    ...fields,
    ...soldCounters(product, event, change, now),
    fewLeft: flags.fewLeft || undefined,
    pieces,
    updatedAt: now,
  });
  return flags.soldOut && !product.soldOut;
}

/**
 * Add stock / adjust (Stock page): sets the count and records the move.
 * A product whose count drives its labels goes through `applyPieces`;
 * otherwise (plan without `stockManagement`) only the count is stored.
 */
export async function moveStock(
  ctx: MutationCtx,
  shop: Doc<"shops">,
  product: Doc<"products">,
  pieces: number,
  now: number,
  by: { byUserId: Id<"users"> },
  event: PiecesEvent,
): Promise<void> {
  if (await piecesTracked(ctx, shop, product)) {
    await applyPieces(ctx, product, pieces, now, by, event);
    return;
  }
  await recordProductEvent(ctx, product, event.kind, {
    at: now,
    ...by,
    change: pieces - (product.pieces ?? 0),
    balance: pieces,
    note: event.note,
  });
  await ctx.db.patch("products", product._id, { pieces, updatedAt: now });
}

/** "<product> is sold out" for the seller, when a sale took the last piece. */
export async function notifySoldOut(ctx: MutationCtx, shop: Doc<"shops">, product: Doc<"products">, now: number) {
  await notify(ctx, {
    data: { type: "product.soldOut", productId: product._id, name: product.name },
    to: { shop },
    dedupeKey: `product.soldOut:${product._id}:${now}`,
  });
}

/**
 * Business low-stock alert (`lowStockAlerts`): a sale left only a few
 * pieces ("Few left", never at 0: that is the sold-out notice). One per
 * product and piece count, so a retry never sends twice.
 */
export async function notifyFewLeft(ctx: MutationCtx, shop: Doc<"shops">, product: Doc<"products">, pieces: number) {
  if (!stockFlags(pieces).fewLeft) return;
  const { limits } = await getEntitlements(ctx, shop, Date.now());
  if (!limits.features.includes("lowStockAlerts")) return;
  await notify(ctx, {
    data: { type: "product.fewLeft", productId: product._id, name: product.name, pieces },
    to: { shop },
    dedupeKey: `product.fewLeft:${product._id}:${pieces}:${Date.now()}`,
  });
}

import { internal } from "../../_generated/api";
import type { Doc, Id } from "../../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../../_generated/server";
import { hasFeature } from "../entitlements";
import { saleLiveAt } from "../sales/active";
import { BUNDLES_MAX } from "./rules";

/**
 * Database side of bundles (CLAUDE.md "Bundles"): the shop's bundles, the
 * ones visitors get, the stored `live` flag and its scheduled jobs.
 * Callers check permission / ownership.
 */

export async function shopBundles(ctx: QueryCtx, shopId: Id<"shops">): Promise<Doc<"bundles">[]> {
  return await ctx.db
    .query("bundles")
    .withIndex("by_shopId", (q) => q.eq("shopId", shopId))
    .order("desc")
    .take(BUNDLES_MAX);
}

/** Live bundles, and only while the plan includes `salesPromotions` (like sales). */
export async function liveBundlesFor(ctx: QueryCtx, shop: Doc<"shops">): Promise<Doc<"bundles">[]> {
  const live = await ctx.db
    .query("bundles")
    .withIndex("by_shopId_and_live", (q) => q.eq("shopId", shop._id).eq("live", true))
    .take(BUNDLES_MAX);
  if (live.length === 0) return [];
  return (await hasFeature(ctx, shop, "salesPromotions")) ? live : [];
}

/** Stores `live` for `now` and schedules `bundleJobs.sync` at the future start and end. */
export async function writeBundleLiveAndSchedule(ctx: MutationCtx, bundle: Doc<"bundles">, now: number): Promise<void> {
  const live = saleLiveAt(bundle, now);
  if (live !== bundle.live) await ctx.db.patch("bundles", bundle._id, { live });
  const times = [bundle.startsAt, bundle.endsAt].filter((t): t is number => t !== undefined && t > now);
  for (const at of times) await ctx.scheduler.runAt(at, internal.bundleJobs.sync, { bundleId: bundle._id });
}

/** A product is being deleted: drop it from its shop's bundles (chosen products and exclusions). */
export async function forgetProductInBundles(ctx: MutationCtx, product: Doc<"products">): Promise<void> {
  for (const bundle of await shopBundles(ctx, product.shopId)) {
    const g = bundle.group;
    const ids = g.kind === "products" ? g.productIds : g.excludedIds;
    if (!ids.includes(product._id)) continue;
    const next = ids.filter((id) => id !== product._id);
    const group = g.kind === "products" ? { ...g, productIds: next } : { ...g, excludedIds: next };
    await ctx.db.patch("bundles", bundle._id, { group, version: bundle.version + 1 });
  }
}

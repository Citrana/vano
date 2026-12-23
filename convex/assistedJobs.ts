import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { tellCreator } from "./assistedShops";
import { CLAIM_KEEP_DAYS } from "./lib/assisted";
import { notify } from "./lib/notify";
import { deleteShopNow } from "./lib/shopDelete";

const BATCH = 100;
const DAY_MS = 86_400_000;

/** Ends an elapsed "Let Shopvano help me" grant and tells the owner (idempotent). */
async function endGrantIfDue(ctx: MutationCtx, shop: Doc<"shops">, now: number): Promise<boolean> {
  if (shop.supportUntil === undefined || shop.supportUntil > now) return false;
  await ctx.db.patch("shops", shop._id, { supportUntil: undefined });
  await notify(ctx, {
    data: { type: "support.grantEnded", shopName: shop.name },
    to: { userId: shop.ownerId },
    dedupeKey: `support.grantEnded:${shop._id}:${shop.supportUntil}`,
  });
  return true;
}

/**
 * Scheduled by `assistedShops.enableSupport` at the grant's end (queries
 * never read the clock, so the stored grant is cleared on time). Does
 * nothing if the owner turned it off or renewed it meanwhile.
 */
export const endGrant = internalMutation({
  args: { shopId: v.id("shops"), supportUntil: v.number() },
  returns: v.null(),
  handler: async (ctx, { shopId, supportUntil }) => {
    const shop = await ctx.db.get("shops", shopId);
    if (!shop || shop.supportUntil !== supportUntil) return null;
    await endGrantIfDue(ctx, shop, Date.now());
    return null;
  },
});

/**
 * Hourly (crons.ts): the safety net for `endGrant`, deletes offered shops
 * whose owner never answered (`OFFER_TTL_DAYS`), and removes claim rows
 * that ended long ago (an unclaimed shop's pending link stays).
 */
export const sweep = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    const grants = await ctx.db
      .query("shops")
      .withIndex("by_supportUntil", (q) => q.gt("supportUntil", 0).lte("supportUntil", now))
      .take(BATCH);
    for (const shop of grants) await endGrantIfDue(ctx, shop, now);

    const offers = await ctx.db
      .query("shops")
      .withIndex("by_assistedState", (q) => q.eq("assistedState", "pendingAcceptance"))
      .take(BATCH);
    let offersDeleted = 0;
    for (const shop of offers) {
      if (shop.offerExpiresAt === undefined || shop.offerExpiresAt > now) continue;
      await tellCreator(ctx, shop, "expired");
      await deleteShopNow(ctx, shop);
      offersDeleted += 1;
    }

    const keepAfter = now - CLAIM_KEEP_DAYS * DAY_MS;
    let claims = 0;
    for (const status of ["used", "revoked"] as const) {
      const old = await ctx.db
        .query("shopClaims")
        .withIndex("by_status_and_endedAt", (q) => q.eq("status", status).lt("endedAt", keepAfter))
        .take(BATCH);
      // A revoked link of a still-unclaimed shop is kept: renewing reuses its address.
      for (const row of old) {
        if (status === "revoked") {
          const shop = await ctx.db.get("shops", row.shopId);
          if (shop?.assistedState === "unclaimed") continue;
        }
        await ctx.db.delete("shopClaims", row._id);
        claims += 1;
      }
    }
    if (grants.length === BATCH || offersDeleted === BATCH || claims === BATCH) {
      await ctx.scheduler.runAfter(0, internal.assistedJobs.sweep, {});
    }
    return null;
  },
});

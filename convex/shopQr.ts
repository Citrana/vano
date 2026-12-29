import { v } from "convex/values";
import { fail } from "./lib/errors";
import { hasFeature, requireCan } from "./lib/entitlements";
import { urlOf } from "./lib/images";
import { requireOwnShop, sellerMutation, sellerQuery } from "./lib/seller";
import { logShopActivity } from "./lib/shopActivity";
import {
  DEFAULT_QR,
  cleanQr,
  freeQr,
  qrDesignValidator,
  qrProblem,
  usesPaidParts,
  type QrDesign,
} from "./lib/shopQr";
import type { Doc } from "./_generated/dataModel";

/**
 * The shop QR code's saved design (CLAUDE.md "Shop QR code"). Owner and
 * Managers (`ownShop.manage`). Rules live in `lib/shopQr.ts`; the link itself
 * is built in the browser, so nothing here ever reads a clock or a secret.
 */

function stored(row: Doc<"shopQr"> | null): QrDesign {
  if (!row) return DEFAULT_QR;
  return cleanQr({ fg: row.fg, bg: row.bg, frame: row.frame, showName: row.showName, logo: row.logo });
}

export const mine = sellerQuery({
  permission: "ownShop.manage",
  args: {},
  handler: async (ctx) => {
    const shop = await requireOwnShop(ctx);
    const row = await ctx.db
      .query("shopQr")
      .withIndex("by_shopId", (q) => q.eq("shopId", shop._id))
      .unique();
    const saved = stored(row);
    // Old shop links still redirecting after a link change: printed codes use them.
    const redirects = await ctx.db
      .query("slugRedirects")
      .withIndex("by_shopId", (q) => q.eq("shopId", shop._id))
      .take(20);
    const canCustomize = await hasFeature(ctx, shop, "qrShareImages");
    return {
      name: shop.name,
      slug: shop.slug,
      language: shop.language,
      logoUrl: await urlOf(ctx, shop.logoId),
      /** What the seller chose (kept after a downgrade). */
      saved,
      /** What the plan allows to show right now. */
      design: canCustomize ? saved : freeQr(saved),
      canCustomize,
      hasSaved: row !== null,
      /** When the latest old link stops redirecting (null = none); the page compares it with its own clock. */
      oldLinkEndsAt: redirects.reduce<number | null>((max, r) => (max === null || r.expiresAt > max ? r.expiresAt : max), null),
    };
  },
});

export const save = sellerMutation({
  permission: "ownShop.manage",
  args: { design: qrDesignValidator },
  returns: v.null(),
  handler: async (ctx, { design }) => {
    const shop = await requireOwnShop(ctx);
    const clean = cleanQr(design);
    // Colours that can't scan are never saved (also invalid hex).
    const problem = qrProblem(design);
    if (problem) fail(problem);
    if (usesPaidParts(clean)) await requireCan(ctx, shop, { kind: "feature", feature: "qrShareImages" });
    const row = await ctx.db
      .query("shopQr")
      .withIndex("by_shopId", (q) => q.eq("shopId", shop._id))
      .unique();
    const fields = { ...clean, updatedAt: Date.now() };
    if (row) await ctx.db.patch("shopQr", row._id, fields);
    else await ctx.db.insert("shopQr", { shopId: shop._id, ...fields });
    await logShopActivity(ctx, shop, { actor: ctx.user, kind: "shop.qrSaved", targetLabel: shop.name });
    return null;
  },
});

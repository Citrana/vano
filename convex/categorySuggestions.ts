import { v } from "convex/values";
import { fail } from "./lib/errors";
import { cleanSuggestionName, suggestionKey, suggestionNameProblem, SUGGESTION_NOTE_MAX } from "./lib/categorySuggestions";
import { notify } from "./lib/notify";
import { rateLimiter } from "./lib/rateLimits";
import { requireOwnShop, sellerMutation } from "./lib/seller";

/**
 * "Suggest a category" (CLAUDE.md "Categories"): a seller tells admins a
 * category is missing from the central list. It never creates a category;
 * admins holding `categorySuggestions.view` are notified and review it in
 * `admin/categorySuggestions`. Owner and anyone who can manage products.
 */
export const suggest = sellerMutation({
  permission: "ownProducts.manage",
  args: { name: v.string(), note: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const shop = await requireOwnShop(ctx);
    const name = cleanSuggestionName(args.name);
    if (suggestionNameProblem(name) !== null) fail("CATEGORY_SUGGESTION_INVALID");
    const note = args.note?.trim() || undefined;
    if (note !== undefined && note.length > SUGGESTION_NOTE_MAX) fail("CATEGORY_SUGGESTION_INVALID");

    // One open suggestion per shop and name.
    const nameKey = suggestionKey(name);
    const same = await ctx.db
      .query("categorySuggestions")
      .withIndex("by_shopId_and_nameKey", (q) => q.eq("shopId", shop._id).eq("nameKey", nameKey))
      .collect();
    if (same.some((s) => s.status === "new")) fail("CATEGORY_SUGGESTION_DUPLICATE");

    const { ok } = await rateLimiter.limit(ctx, "categorySuggestion", { key: shop._id });
    if (!ok) fail("CATEGORY_SUGGESTION_RATE_LIMITED");

    const suggestionId = await ctx.db.insert("categorySuggestions", {
      shopId: shop._id,
      userId: ctx.user._id,
      shopName: shop.name,
      name,
      nameKey,
      note,
      status: "new",
    });
    await notify(ctx, {
      data: { type: "categorySuggestion.submitted", suggestionId, shopName: shop.name, name },
      to: { permission: "categorySuggestions.view" },
      dedupeKey: `cs.submitted:${suggestionId}`,
      exclude: [shop.ownerId, ctx.user._id],
    });
    return null;
  },
});

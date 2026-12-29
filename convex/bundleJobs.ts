import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { saleLiveAt } from "./lib/sales/active";

/**
 * Scheduled by every bundle write at its start and end (CLAUDE.md
 * "Bundles"): recomputes the stored `live` flag from the CURRENT row, so
 * a job left over from an older version is harmless.
 */
export const sync = internalMutation({
  args: { bundleId: v.id("bundles") },
  returns: v.null(),
  handler: async (ctx, { bundleId }) => {
    const bundle = await ctx.db.get("bundles", bundleId);
    if (!bundle) return null;
    const live = saleLiveAt(bundle, Date.now());
    if (live !== bundle.live) await ctx.db.patch("bundles", bundleId, { live });
    return null;
  },
});

/** Hourly safety net: a bundle still live after its end is switched off. */
export const sweep = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    const live = await ctx.db
      .query("bundles")
      .withIndex("by_live", (q) => q.eq("live", true))
      .take(500);
    for (const bundle of live) {
      if (!saleLiveAt(bundle, now)) await ctx.db.patch("bundles", bundle._id, { live: false });
    }
    return null;
  },
});

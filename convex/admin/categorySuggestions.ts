import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { adminMutation, adminQuery } from "../lib/access";
import { logAdminAction } from "../lib/audit";
import { fail } from "../lib/errors";

import { sortOrderValidator } from "../lib/listOrder";

/**
 * Admin review of sellers' category suggestions (CLAUDE.md "Categories").
 * View needs `categorySuggestions.view`; marking one added / declined needs
 * `categorySuggestions.manage` and is logged. Adding a category itself is a
 * code change (the central list), never a button.
 */

const statusValidator = v.union(v.literal("new"), v.literal("done"), v.literal("declined"));

const row = v.object({
  _id: v.id("categorySuggestions"),
  _creationTime: v.number(),
  shopId: v.id("shops"),
  shopName: v.string(),
  name: v.string(),
  note: v.union(v.string(), v.null()),
  status: statusValidator,
});

function toRow(s: Doc<"categorySuggestions">) {
  return {
    _id: s._id,
    _creationTime: s._creationTime,
    shopId: s.shopId,
    shopName: s.shopName,
    name: s.name,
    note: s.note ?? null,
    status: s.status,
  };
}


export const list = adminQuery({
  permission: "categorySuggestions.view",
  args: {
    paginationOpts: paginationOptsValidator,
    status: v.optional(statusValidator),
    order: v.optional(sortOrderValidator),
  },
  returns: paginationResultValidator(row),
  handler: async (ctx, { paginationOpts, status, order }) => {
    const base = ctx.db.query("categorySuggestions");
    const query = status ? base.withIndex("by_status", (q) => q.eq("status", status)) : base.withIndex("by_creation_time");
    const result = await query.order(order ?? "desc").paginate(paginationOpts);
    return { ...result, page: result.page.map(toRow) };
  },
});

/** Marks a new suggestion added to the list ("done") or declined. */
export const decide = adminMutation({
  permission: "categorySuggestions.manage",
  args: { suggestionId: v.id("categorySuggestions"), status: v.union(v.literal("done"), v.literal("declined")) },
  returns: v.null(),
  handler: async (ctx, { suggestionId, status }) => {
    const suggestion = await ctx.db.get("categorySuggestions", suggestionId);
    if (!suggestion) fail("NOT_FOUND");
    if (suggestion.status !== "new") return null;
    await ctx.db.patch("categorySuggestions", suggestionId, { status, decidedBy: ctx.user._id, decidedAt: Date.now() });
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: status === "done" ? "categorySuggestion.done" : "categorySuggestion.declined",
      targetType: "shop",
      targetId: suggestion.shopId,
      targetLabel: suggestion.shopName,
      details: { suggestionId, name: suggestion.name },
    });
    return null;
  },
});

import type { Doc, Id } from "../../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../../_generated/server";
import { hasFeature } from "../entitlements";
import { sameLook } from "../looks/clean";
import { FREE_LOOK } from "../looks/presets";
import { lookRow } from "../looks/store";
import type { StoredLook } from "../looks/validators";
import { readSettings } from "../settings";
import { TEMPLATES, templateOf, withTemplate, type TemplateId } from "./registry";
import type { TemplateReview } from "./requests";

/** DB side of template switch requests (rules in `requests.ts`). */

export async function templateReview(ctx: QueryCtx, shop: Doc<"shops">): Promise<TemplateReview> {
  return {
    approvalOn: (await readSettings(ctx)).templateApproval,
    firstTemplateOpen: shop.firstTemplateOpen === true,
    templatesEntitled: await hasFeature(ctx, shop, "allTemplates"),
  };
}

/** The template the shop has published (whatever the plan shows). */
export function liveTemplate(row: Doc<"shopLooks"> | null): TemplateId {
  return templateOf(row?.published ?? FREE_LOOK);
}

export async function pendingTemplateRequest(ctx: QueryCtx, shopId: Id<"shops">) {
  return await ctx.db
    .query("templateRequests")
    .withIndex("by_shopId_and_status", (q) => q.eq("shopId", shopId).eq("status", "pending"))
    .first();
}

/** Ends every open revert window of the shop. */
export async function closeReverts(ctx: MutationCtx, shopId: Id<"shops">): Promise<void> {
  const approved = await ctx.db
    .query("templateRequests")
    .withIndex("by_shopId_and_status", (q) => q.eq("shopId", shopId).eq("status", "approved"))
    .order("desc")
    .take(20);
  for (const request of approved) {
    if (request.revertUntil !== undefined) {
      await ctx.db.patch("templateRequests", request._id, { revertUntil: undefined });
    }
  }
}

/** The shop switched without a review: its pending request and revert windows no longer apply. */
export async function afterDirectSwitch(ctx: MutationCtx, shopId: Id<"shops">): Promise<void> {
  const pending = await pendingTemplateRequest(ctx, shopId);
  if (pending) await ctx.db.patch("templateRequests", pending._id, { status: "cancelled", decidedAt: Date.now() });
  await closeReverts(ctx, shopId);
}

/**
 * Makes `to` the live template (an approved request): the published look
 * and the draft switch with `withTemplate`, so every saved setting stays.
 * `addedSections`: the switch gave a never-arranged shop the template's own
 * sections, which a revert takes back.
 */
export async function applyTemplate(ctx: MutationCtx, shopId: Id<"shops">, to: TemplateId, now: number) {
  const row = await lookRow(ctx, shopId);
  const before = row?.published ?? FREE_LOOK;
  const published = withTemplate(before, to);
  const addedSections = !before.overrides.sections && published.overrides.sections !== undefined;
  if (row) {
    await ctx.db.patch("shopLooks", row._id, {
      published,
      draft: row.draft ? withTemplate(row.draft, to) : undefined,
      publishedAt: now,
    });
  } else {
    await ctx.db.insert("shopLooks", { shopId, published, publishedAt: now });
  }
  return { from: templateOf(before), addedSections };
}

/** `look` back on `from`; sections the switch added go too, unless the seller has arranged them since. */
function reverted(look: StoredLook, from: TemplateId, to: TemplateId, addedSections: boolean): StoredLook {
  const overrides = { ...look.overrides };
  const added = { ...look, overrides: { sections: TEMPLATES[to].defaultSections } };
  const current = { ...look, overrides: { sections: overrides.sections } };
  if (addedSections && sameLook(current, added)) delete overrides.sections;
  return withTemplate({ ...look, overrides }, from);
}

export async function revertTemplate(
  ctx: MutationCtx,
  row: Doc<"shopLooks">,
  { fromTemplate, toTemplate, addedSections }: Doc<"templateRequests">,
  now: number,
): Promise<void> {
  const back = (look: StoredLook) => reverted(look, fromTemplate, toTemplate, addedSections === true);
  await ctx.db.patch("shopLooks", row._id, {
    published: back(row.published ?? FREE_LOOK),
    draft: row.draft ? back(row.draft) : undefined,
    publishedAt: now,
  });
}

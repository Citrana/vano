import { shopCategoriesInUse } from "./lib/shopCategories";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { hasFeature, requireCan } from "./lib/entitlements";
import { fail } from "./lib/errors";
import { announcementFacetValidator } from "./lib/looks/announcement";
import { heroCardsComplete } from "./lib/looks/heroCards";
import { cleanAnnouncement, cleanLook, lookImageIds, sameLook, withoutPromo, withPublishedBar } from "./lib/looks/clean";
import { hasBlockingProblem, lookProblems } from "./lib/looks/contrast";
import { FREE_LOOK, isFreeLook } from "./lib/looks/presets";
import { resolveLook } from "./lib/looks/resolve";
import { liveFlags, lookBoundaries, scheduleProblem, type LiveFlags } from "./lib/looks/schedule";
import { isFreeSections } from "./lib/looks/sections";
import { bannerUrls, lookRow, publicLookFor } from "./lib/looks/store";
import { liveSaleSummary, liveSalesFor } from "./lib/sales/store";
import { storedLookValidator, type StoredLook } from "./lib/looks/validators";
import { claimImages, deleteFilesNotIn, requireOwnProduct, requireOwnShop, sellerMutation, sellerQuery } from "./lib/seller";
import { logShopActivity } from "./lib/shopActivity";
import { canChooseTemplate, chooseableTemplates } from "./lib/templates/availability";
import { readSettings } from "./lib/settings";
import { needsTemplatePlan, TEMPLATE_NAMES, templateDeclaration, templateOf, type TemplateId } from "./lib/templates/registry";
import { needsTemplateReview, withLiveTemplate, type TemplateReview } from "./lib/templates/requests";
import { afterDirectSwitch, liveTemplate, templateReview } from "./lib/templates/requestStore";

/**
 * The seller's "Shop look" editor (CLAUDE.md "Shop looks"). Edits are
 * saved as a draft (any plan); `publish` makes the draft what visitors
 * see. Publishing anything but the free look needs the `allLooks` plan
 * feature, and a look with a blocking contrast problem is refused.
 * A banner photo is claimed when a draft first uses it, and deleted once
 * neither the draft nor the published look uses it.
 *
 * Event & promo banners (`overrides.promo`) need the `salesPromotions`
 * plan feature to publish. Whether the published one is live is stored on
 * the row (`promoLive`); the profile decoration's the same way
 * (`decorationLive`). Both are updated by `shopLookJobs.syncSchedules`,
 * scheduled at their start and end (lib/looks/schedule.ts).
 *
 * Sections other than "All products" and layouts other than 2 columns
 * need `featuredSections`. A template other than Classic (with its
 * slides, hero cards and highlights) needs `allTemplates` (CLAUDE.md "Shop
 * templates"). A template with hero cards also needs all three filled to be
 * switched to. Switching a live shop's template is a request an admin
 * approves (`templateRequests.ts`): until then `saveDraft` and `publish`
 * keep the live one.
 *
 * The Promo bar (`overrides.announcement`) is edited on the Sales page and
 * saved straight away by `savePromoBar` (published and draft); the Look
 * editor's `saveDraft` / `publish` keep the published one
 * (`withPublishedBar`). It needs `announcementBar` and, like the promo, is
 * live only between its dates (`announcementLive`).
 */

/** The look on the live template when switching to its own would need a review. */
function pinned(look: StoredLook, row: Doc<"shopLooks"> | null, review: TemplateReview): StoredLook {
  const live = liveTemplate(row);
  return needsTemplateReview(review, live, templateOf(look)) ? withLiveTemplate(look, live) : look;
}

/** Whether the caller may pick `template` for the shop: available to sellers, the live one, or Shopvano support. */
async function mayChooseTemplate(ctx: QueryCtx & { shopAccess: { role: string } | null }, row: Doc<"shopLooks"> | null, template: TemplateId): Promise<boolean> {
  if (ctx.shopAccess?.role === "support") return true;
  return canChooseTemplate((await readSettings(ctx)).disabledTemplates, liveTemplate(row), template);
}

/** What the editor shows about switching templates. Queries read no clock: `revertUntil` is cleared by a job. */
async function templateSwitch(ctx: QueryCtx, shop: Doc<"shops">, row: Doc<"shopLooks"> | null, review: TemplateReview) {
  const recent = await ctx.db
    .query("templateRequests")
    .withIndex("by_shopId", (q) => q.eq("shopId", shop._id))
    .order("desc")
    .take(10);
  const latest = recent.at(0);
  const live = liveTemplate(row);
  const revertible = recent.find((r) => r.status === "approved" && r.revertUntil !== undefined && r.toTemplate === live);
  return {
    ...review,
    live,
    pending:
      latest?.status === "pending"
        ? { requestId: latest._id, template: latest.toTemplate, requestedAt: latest._creationTime }
        : null,
    /** The latest request was refused (shown until another request or switch). */
    rejected:
      latest?.status === "rejected" && latest.toTemplate !== live
        ? { template: latest.toTemplate, reason: latest.decisionReason ?? "" }
        : null,
    revert:
      revertible?.revertUntil !== undefined
        ? { requestId: revertible._id, template: revertible.fromTemplate, until: revertible.revertUntil }
        : null,
  };
}

/** Whether the published promo / decoration / announcement are live, and schedules the next changes. */
export async function syncLookSchedules(
  ctx: MutationCtx,
  row: Doc<"shopLooks">,
  published: StoredLook | undefined,
  now: number,
): Promise<LiveFlags> {
  for (const at of lookBoundaries(published, now)) {
    // Jobs from an older publish just recompute the same answer.
    await ctx.scheduler.runAt(at, internal.shopLookJobs.syncSchedules, { shopId: row.shopId });
  }
  return liveFlags(published, now);
}

export const mine = sellerQuery({
  // The Offers page previews sales with the shop's look too.
  permission: ["ownLook.manage", "ownOffers.manage"],
  args: {},
  handler: async (ctx) => {
    const shop = await requireOwnShop(ctx);
    const row = await lookRow(ctx, shop._id);
    const entitled = await hasFeature(ctx, shop, "allLooks");
    const promoEntitled = await hasFeature(ctx, shop, "salesPromotions");
    const sectionsEntitled = await hasFeature(ctx, shop, "featuredSections");
    const announcementEntitled = await hasFeature(ctx, shop, "announcementBar");
    const filtersEntitled = await hasFeature(ctx, shop, "shopFilters");
    const templatesEntitled = await hasFeature(ctx, shop, "allTemplates");
    const published = row?.published ?? null;
    const review = await templateReview(ctx, shop);
    const draft = row?.draft ? pinned(row.draft, row, review) : null;
    return {
      slug: shop.slug,
      /** Default event banner texts are written in the shop's language. */
      language: shop.language,
      /** The categories the shop's products use (the Sections editor offers a section per category). */
      categories: await shopCategoriesInUse(ctx, shop._id),
      /** What the editor starts from. */
      editing: draft ?? published ?? FREE_LOOK,
      published,
      hasUnpublishedChanges: draft !== null && !sameLook(withPublishedBar(draft, published), published ?? FREE_LOOK),
      entitled,
      /** The seller's design is saved but the plan shows the free look instead. */
      hiddenByPlan: !entitled && published !== null && !isFreeLook(withoutPromo(published)),
      promoEntitled,
      /** The published event banner is saved but the plan doesn't show it. */
      promoHiddenByPlan: !promoEntitled && published?.overrides.promo !== undefined,
      /** Whether the published event banner is live now (its dates). */
      promoLive: row?.promoLive === true,
      /** Whether the published profile decoration is live now (its dates). */
      decorationLive: row?.decorationLive === true,
      sectionsEntitled,
      /** The published sections / layout are saved but the plan shows the Free ones. */
      sectionsHiddenByPlan: !sectionsEntitled && !isFreeSections(published?.overrides.sections),
      announcementEntitled,
      /** `allTemplates`: templates other than Classic (CLAUDE.md "Shop templates"). */
      templatesEntitled,
      /** Switching templates: whether it's reviewed, the request and the revert. */
      templateSwitch: await templateSwitch(ctx, shop, row, review),
      /** The plan includes templates, or the shop already has one live (kept after a downgrade, still editable). */
      /** The templates this shop can choose now (the admin can switch some off). */
      availableTemplates: chooseableTemplates((await readSettings(ctx)).disabledTemplates, liveTemplate(row)),
      templatesUsable: templatesEntitled || (published !== null && needsTemplatePlan(published)),
      /** `shopFilters`: the full customer filters (Free: category chips and sort). */
      filtersEntitled,
      /** The published announcement bar is saved but the plan doesn't show it. */
      announcementHiddenByPlan: !announcementEntitled && published?.overrides.announcement !== undefined,
      /** Whether the published announcement bar is live now (its dates). */
      announcementLive: row?.announcementLive === true,
      /** A sale is running (and shown), so the event banner can link to it. */
      saleLive: (await liveSalesFor(ctx, shop)).length > 0,
      bannerUrls: await bannerUrls(ctx, [draft, published]),
      publishedAt: row?.publishedAt ?? null,
      draftUpdatedAt: row?.draftUpdatedAt ?? null,
      resetByAdminAt: row?.resetByAdminAt ?? null,
    };
  },
});

export const saveDraft = sellerMutation({
  permission: "ownLook.manage",
  args: { look: storedLookValidator },
  returns: v.null(),
  handler: async (ctx, args) => {
    const shop = await requireOwnShop(ctx);
    const cleaned = cleanLook(args.look);
    if (cleaned === null) fail("LOOK_INVALID");
    // CLAUDE.md "Shop templates": the spotlight shows one of the shop's own products (else NOT_FOUND).
    const spotlightId = cleaned.overrides.spotlight?.productId;
    if (spotlightId) await requireOwnProduct(ctx, spotlightId);
    const row = await lookRow(ctx, shop._id);
    // The Promo bar is saved from the Sales page: keep the published one.
    const look = pinned(withPublishedBar(cleaned, row?.published), row, await templateReview(ctx, shop));
    // A template switched off for sellers can't be newly picked (support may); the live and the saved one stay.
    const picked = templateOf(look);
    if (picked !== templateOf(row?.draft ?? {}) && !(await mayChooseTemplate(ctx, row, picked))) fail("TEMPLATE_UNAVAILABLE");

    const used = lookImageIds(look);
    await claimImages(ctx, shop, used);
    await deleteFilesNotIn(ctx, lookImageIds(row?.draft), [...used, ...lookImageIds(row?.published)]);

    const now = Date.now();
    if (row) {
      await ctx.db.patch("shopLooks", row._id, { draft: look, draftUpdatedAt: now });
    } else {
      await ctx.db.insert("shopLooks", { shopId: shop._id, draft: look, draftUpdatedAt: now });
    }
    return null;
  },
});

export const publish = sellerMutation({
  permission: "ownLook.manage",
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const shop = await requireOwnShop(ctx);
    const row = await lookRow(ctx, shop._id);
    if (!row?.draft) fail("LOOK_NO_DRAFT");
    // The Promo bar is never changed by a publish (`savePromoBar` owns it),
    // and a template switch that needs a review is never published here.
    const draft = pinned(withPublishedBar(row.draft, row.published), row, await templateReview(ctx, shop));
    const switched = templateOf(draft) !== liveTemplate(row);
    if (switched && !(await mayChooseTemplate(ctx, row, templateOf(draft)))) fail("TEMPLATE_UNAVAILABLE");
    const now = Date.now();
    // Checks the normal banner and, if any, the event banner's text.
    if (hasBlockingProblem(lookProblems(resolveLook(draft)))) fail("LOOK_CONTRAST");
    if (!isFreeLook(withoutPromo(draft))) await requireCan(ctx, shop, { kind: "feature", feature: "allLooks" });
    // CLAUDE.md "Shop templates": Classic is free, the others need `allTemplates`.
    // A shop keeps the template it has live on any plan; only a different one needs the plan.
    if (switched && needsTemplatePlan(draft)) await requireCan(ctx, shop, { kind: "feature", feature: "allTemplates" });
    // A template with hero cards is switched to only once all three are filled.
    // A shop already live without them (an approved switch) can still publish.
    const liveWithoutCards = !switched && !heroCardsComplete(row.published?.overrides.heroCards);
    if (templateDeclaration(draft).hero === "cards" && !heroCardsComplete(draft.overrides.heroCards) && !liveWithoutCards) {
      fail("HERO_CARDS_REQUIRED");
    }
    const promo = draft.overrides.promo;
    if (promo) {
      await requireCan(ctx, shop, { kind: "feature", feature: "salesPromotions" });
      if (scheduleProblem(promo, now) !== null) fail("PROMO_SCHEDULE_INVALID");
    }
    // A decoration is a Pro option (isFreeLook above); its dates follow the promo rules.
    const decoration = draft.overrides.profile?.decoration;
    if (decoration && scheduleProblem(decoration, now) !== null) fail("DECORATION_SCHEDULE_INVALID");
    if (!isFreeSections(draft.overrides.sections)) {
      await requireCan(ctx, shop, { kind: "feature", feature: "featuredSections" });
    }
    await deleteFilesNotIn(ctx, lookImageIds(row.published), lookImageIds(draft));
    await ctx.db.patch("shopLooks", row._id, {
      published: draft,
      draft: undefined,
      draftUpdatedAt: undefined,
      publishedAt: now,
      resetByAdminAt: undefined,
      ...(await syncLookSchedules(ctx, row, draft, now)),
    });
    await logShopActivity(ctx, shop, { actor: ctx.user, kind: "look.published", targetLabel: shop.name });
    if (shop.firstTemplateOpen) await ctx.db.patch("shops", shop._id, { firstTemplateOpen: undefined });
    if (switched) {
      await afterDirectSwitch(ctx, shop._id);
      const targetLabel = TEMPLATE_NAMES[templateOf(draft)];
      await logShopActivity(ctx, shop, { actor: ctx.user, kind: "template.switched", targetLabel });
    }
    return null;
  },
});

export const discardDraft = sellerMutation({
  permission: "ownLook.manage",
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const shop = await requireOwnShop(ctx);
    const row = await lookRow(ctx, shop._id);
    if (!row?.draft) return null;
    await deleteFilesNotIn(ctx, lookImageIds(row.draft), lookImageIds(row.published));
    await ctx.db.patch("shopLooks", row._id, { draft: undefined, draftUpdatedAt: undefined });
    return null;
  },
});

/**
 * The Sales page's Promo bar editor: the saved bar, the look visitors see
 * (its colours for the preview), the running sale's summary (the bar's
 * real sale text) and the plan state. Nothing personal, no storage ids.
 */
export const promoBar = sellerQuery({
  permission: "ownOffers.manage",
  args: {},
  handler: async (ctx) => {
    const shop = await requireOwnShop(ctx);
    const row = await lookRow(ctx, shop._id);
    const entitled = await hasFeature(ctx, shop, "announcementBar");
    const bar = row?.published?.overrides.announcement ?? null;
    return {
      slug: shop.slug,
      bar,
      entitled,
      /** Saved, but the plan doesn't show it. */
      hiddenByPlan: !entitled && bar !== null,
      /** Between its dates now. */
      live: row?.announcementLive === true,
      look: await publicLookFor(ctx, shop),
      sale: await liveSaleSummary(ctx, shop),
    };
  },
});

/**
 * Saves the Promo bar from the Sales page, live at once (no publish): into
 * the published look and the draft, so the Look editor never brings an
 * old one back. Saving one needs `announcementBar`, valid dates and
 * readable colours; removing it (null) works on every plan.
 */
export const savePromoBar = sellerMutation({
  permission: "ownOffers.manage",
  args: { bar: v.union(announcementFacetValidator, v.null()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const shop = await requireOwnShop(ctx);
    const row = await lookRow(ctx, shop._id);
    const now = Date.now();
    let bar = null;
    if (args.bar !== null) {
      bar = cleanAnnouncement(args.bar);
      if (bar === null) fail("LOOK_INVALID");
      await requireCan(ctx, shop, { kind: "feature", feature: "announcementBar" });
      if (scheduleProblem(bar, now) !== null) fail("ANNOUNCEMENT_SCHEDULE_INVALID");
    }
    const withBar = (look: StoredLook): StoredLook => {
      const overrides = { ...look.overrides };
      if (bar) overrides.announcement = bar;
      else delete overrides.announcement;
      return { ...look, overrides };
    };
    const published = withBar(row?.published ?? FREE_LOOK);
    if (bar && hasBlockingProblem(lookProblems(resolveLook(published)).filter((p) => p.target === "announcement"))) {
      fail("LOOK_CONTRAST");
    }
    if (!row) {
      const id = await ctx.db.insert("shopLooks", { shopId: shop._id, published, publishedAt: now });
      const inserted = await ctx.db.get("shopLooks", id);
      if (inserted) await ctx.db.patch("shopLooks", id, await syncLookSchedules(ctx, inserted, published, now));
      return null;
    }
    await ctx.db.patch("shopLooks", row._id, {
      published,
      draft: row.draft ? withBar(row.draft) : undefined,
      ...(await syncLookSchedules(ctx, row, published, now)),
    });
    await logShopActivity(ctx, shop, { actor: ctx.user, kind: "promoBar.saved", targetLabel: shop.name });
    return null;
  },
});

/** Ends `promo` now (keeps it saved, "ended"). A start still in the future is dropped. */
function endedAt(look: StoredLook | undefined, now: number): StoredLook | undefined {
  const promo = look?.overrides.promo;
  if (!look || !promo) return look;
  const startsAt = promo.startsAt !== undefined && promo.startsAt < now ? promo.startsAt : undefined;
  return { ...look, overrides: { ...look.overrides, promo: { ...promo, startsAt, endsAt: now } } };
}

/**
 * "The sale is over": ends the published event banner at once, without a
 * publish. The draft's copy ends too, so a later publish doesn't restart it.
 * Stays saved; the seller can pick new dates and publish again.
 */
export const endPromoNow = sellerMutation({
  permission: "ownLook.manage",
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const shop = await requireOwnShop(ctx);
    const row = await lookRow(ctx, shop._id);
    if (!row?.published?.overrides.promo) return null;
    const now = Date.now();
    await ctx.db.patch("shopLooks", row._id, {
      published: endedAt(row.published, now),
      draft: endedAt(row.draft, now),
      promoLive: false,
    });
    return null;
  },
});

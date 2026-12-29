import { v } from "convex/values";
import { adminMutation, adminQuery } from "../lib/access";
import { logAdminAction } from "../lib/audit";
import { fail } from "../lib/errors";
import { readSettings, settingsDoc } from "../lib/settings";
import { availabilityProblem, isTemplateAvailable, TOGGLEABLE_TEMPLATES, withAvailability } from "../lib/templates/availability";
import { FREE_TEMPLATE, TEMPLATE_NAMES, templateIdValidator, templateOf, type TemplateId } from "../lib/templates/registry";

/**
 * Which templates sellers can choose (CLAUDE.md "Shop templates"). Super
 * admins only (`templates.manage`). A switched-off template stays in the
 * public gallery; shops on it, pending requests and support keep working.
 */

/** Look rows read to count shops per template; past it the counts say "at least". */
export const COUNT_SCAN_MAX = 5000;

export const list = adminQuery({
  permission: "templates.view",
  args: {},
  handler: async (ctx) => {
    const settings = await readSettings(ctx);
    const looks = await ctx.db.query("shopLooks").take(COUNT_SCAN_MAX + 1);
    const approximate = looks.length > COUNT_SCAN_MAX;
    const shops = new Map<TemplateId, number>();
    for (const row of looks.slice(0, COUNT_SCAN_MAX)) {
      if (!row.published) continue;
      const id = templateOf(row.published);
      shops.set(id, (shops.get(id) ?? 0) + 1);
    }
    const pending = await ctx.db
      .query("templateRequests")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      .take(500);
    return {
      approximate,
      templates: TOGGLEABLE_TEMPLATES.map((id) => ({
        id,
        available: isTemplateAvailable(settings.disabledTemplates, id),
        shops: shops.get(id) ?? 0,
        pendingRequests: pending.filter((r) => r.toTemplate === id).length,
      })),
    };
  },
});

/** Switches a template on or off for sellers (logged). No-op when unchanged. */
export const setAvailable = adminMutation({
  permission: "templates.manage",
  args: { template: templateIdValidator, available: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { template, available }) => {
    if (template === FREE_TEMPLATE) fail("TEMPLATE_LAST_ENABLED");
    const settings = await readSettings(ctx);
    if (isTemplateAvailable(settings.disabledTemplates, template) === available) return null;
    const next = withAvailability(settings.disabledTemplates, template, available);
    if (availabilityProblem(next) !== null) fail("TEMPLATE_LAST_ENABLED");

    const doc = await settingsDoc(ctx);
    if (doc) await ctx.db.patch("platformSettings", doc._id, { disabledTemplates: next });
    else await ctx.db.insert("platformSettings", { signupEnabled: true, disabledTemplates: next });

    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "templates.availability",
      targetType: "settings",
      targetId: "templates",
      targetLabel: TEMPLATE_NAMES[template],
      details: { template, available },
    });
    return null;
  },
});

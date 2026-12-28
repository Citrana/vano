import { internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { renewalReminderEmail } from "./emails/templates/renewalReminder";
import { sendEmail } from "./emails/send";
import { normalizeEmail } from "./lib/credentials";
import { utcDay } from "./lib/days";
import { notify } from "./lib/notify";
import { readPlanConfig } from "./lib/planConfig";
import { DAY_MS, GRACE_DAYS, formatPlanPrice } from "./lib/plans";
import { REMINDER_DAYS, RENEWAL_EMAILS_PER_DAY, dueReminder } from "./lib/renewalReminders";
import { stateOf } from "./lib/subscriptions";
import { shopTimeZone } from "./lib/timeZone";

/**
 * Daily (docs/payments.md "Renewal reminders"): a paid plan with 7, 3 or 1
 * days left gets an in-app notification (`plan.endingSoon`) and an email
 * with a "Pay now" link, once per reminder and plan end
 * (`renewalReminders`). The 7-day notification shares its dedupe key with
 * `notificationJobs.endingSoon`, so it never shows twice. A payment moves
 * the end, so the next period gets its own reminders. Trials keep their
 * own emails (`trialEmailJobs`).
 */

const CANDIDATES = 500;

export const run = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const now = Date.now();
    const day = utcDay(now);
    const siteUrl = process.env.SITE_URL?.replace(/\/+$/, "");
    const config = await readPlanConfig(ctx);
    let budget =
      RENEWAL_EMAILS_PER_DAY - (await ctx.db.query("renewalReminders").withIndex("by_day", (q) => q.eq("day", day)).take(RENEWAL_EMAILS_PER_DAY)).length;
    let sent = 0;

    const ending = await ctx.db
      .query("subscriptions")
      .withIndex("by_status_and_periodEnd", (q) =>
        q.eq("status", "active").gt("periodEnd", now).lte("periodEnd", now + Math.max(...REMINDER_DAYS) * DAY_MS),
      )
      .take(CANDIDATES);
    for (const sub of ending) {
      const state = stateOf(sub);
      const days = dueReminder(state, now);
      if (days === null || state.periodEnd === null) continue;
      const shop = await ctx.db.get("shops", sub.shopId);
      if (!shop || shop.status === "suspended") continue;
      const owner = await ctx.db.get("users", shop.ownerId);
      if (!owner || owner.status === "suspended") continue;

      const already = await ctx.db
        .query("renewalReminders")
        .withIndex("by_shopId_and_periodEnd", (q) => q.eq("shopId", shop._id).eq("periodEnd", state.periodEnd!))
        .take(10);
      // Each step once; a missed step is skipped when a closer one has gone.
      if (already.some((r) => r.days <= days)) continue;

      await notify(ctx, {
        data: { type: "plan.endingSoon", plan: sub.plan, trial: false, periodEnd: state.periodEnd },
        to: { userId: shop.ownerId },
        dedupeKey:
          days === 7
            ? `plan.endingSoon:${shop._id}:${state.periodEnd}`
            : `plan.endingSoon:${shop._id}:${state.periodEnd}:${days}`,
      });

      const to = normalizeEmail(owner.email);
      const price = config.plans[sub.plan].monthlyMinor;
      if (to === null || budget <= 0 || !siteUrl || price === null || price <= 0) {
        if (!siteUrl) console.warn("[email] SITE_URL is not set: renewal reminders skipped");
        continue;
      }
      const language = shop.language;
      await sendEmail(ctx, {
        to,
        ...renewalReminderEmail(language, {
          planName: config.plans[sub.plan].name[language],
          freeName: config.plans.free.name[language],
          days,
          date: new Intl.DateTimeFormat(language, { dateStyle: "long", timeZone: shopTimeZone(shop) }).format(state.periodEnd),
          price: formatPlanPrice(price, language),
          graceDays: GRACE_DAYS,
          url: `${siteUrl}/dashboard/settings/plan`,
        }),
      });
      await ctx.db.insert("renewalReminders", { shopId: shop._id, periodEnd: state.periodEnd, days, day, sentAt: now });
      budget--;
      sent++;
    }
    return sent;
  },
});

import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { TEMPLATE_NAMES, type TemplateId } from "../lib/templates/registry";
import { TEMPLATE_REVERT_DAYS } from "../lib/templates/requests";
import { maskEmail } from "./address";
import { ownerAddress, siteUrl } from "./planEmails";
import { sendEmail } from "./send";
import { templateDecisionEmail } from "./templates/templateDecision";

/**
 * The decision on a template switch, to the shop's owner in the shop's
 * language. Never throws: a missing address or `SITE_URL` skips the email,
 * so the admin's decision always goes through.
 */
export async function sendTemplateDecisionEmail(
  ctx: MutationCtx,
  shop: Doc<"shops">,
  { template, reason }: { template: TemplateId; reason: string | null },
): Promise<void> {
  let to: string | null = null;
  try {
    to = await ownerAddress(ctx, shop);
    const site = siteUrl();
    if (to === null) return;
    if (site === null) {
      console.warn("[email] SITE_URL is not set: template decision skipped");
      return;
    }
    await sendEmail(ctx, {
      to,
      ...templateDecisionEmail(shop.language, {
        shopName: shop.name,
        template: TEMPLATE_NAMES[template],
        reason,
        days: TEMPLATE_REVERT_DAYS,
        url: `${site}/dashboard/look?section=templates`,
      }),
    });
  } catch (error) {
    console.error(`[email] template decision to ${to ? maskEmail(to) : "the owner"} not sent: ${String(error)}`);
  }
}

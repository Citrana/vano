import type { Language } from "../../lib/catalog";
import { renderEmail } from "../layout";
import type { EmailContent } from "../send";
import { emailTexts, fill } from "../texts";

export type TemplateDecisionValues = {
  shopName: string;
  template: string;
  /** The rejection reason; null = approved. */
  reason: string | null;
  /** Days an approved switch can be undone. */
  days: number;
  url: string;
};

/** A template switch was approved or rejected (convex/emails/templateEmails.ts). */
export function templateDecisionEmail(
  language: Language,
  { shopName, template, reason, days, url }: TemplateDecisionValues,
): EmailContent {
  const all = emailTexts(language).templateDecision;
  const t = reason === null ? all.approved : all.rejected;
  const values = { shop: shopName, template, days };
  const { html, text } = renderEmail({
    language,
    preheader: fill(t.preheader, values),
    heading: fill(t.heading, values),
    paragraphs: [fill(t.body, values), ...(reason === null ? [] : [fill(all.reason, { reason })])],
    button: { label: all.button, url },
    notes: [fill(t.note, values)],
  });
  return { subject: fill(t.subject, values), html, text };
}

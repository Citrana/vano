import type { Language } from "../../lib/catalog";
import { renderEmail } from "../layout";
import type { EmailContent } from "../send";
import { emailTexts, fill } from "../texts";

/** "Your plan ends in N days: pay now" (CLAUDE.md "Emails", docs/payments.md). Values arrive formatted. */
export type RenewalReminderValues = {
  planName: string;
  freeName: string;
  days: number;
  /** The plan's end date, formatted in the recipient's language. */
  date: string;
  /** The monthly price, formatted. */
  price: string;
  graceDays: number;
  /** The billing page. */
  url: string;
};

export function renewalReminderEmail(language: Language, v: RenewalReminderValues): EmailContent {
  const t = emailTexts(language).renewalReminder;
  const names = { plan: v.planName, free: v.freeName, days: v.days, date: v.date, price: v.price, grace: v.graceDays };
  const one = v.days === 1;
  const { html, text } = renderEmail({
    language,
    preheader: fill(t.preheader, names),
    heading: fill(one ? t.headingOne : t.headingOther, names),
    paragraphs: [fill(t.intro, names), fill(t.keep, names)],
    button: { label: t.button, url: v.url },
  });
  return { subject: fill(one ? t.subjectOne : t.subjectOther, names), html, text };
}

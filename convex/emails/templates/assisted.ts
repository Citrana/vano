import type { Language } from "../../lib/catalog";
import { renderEmail } from "../layout";
import type { EmailContent } from "../send";
import { emailTexts, fill } from "../texts";

/** The claim link of a shop Shopvano set up for someone with no account (`sendClaimEmail`). */
export function claimLinkEmail(
  language: Language,
  { shopName, claimUrl, days }: { shopName: string; claimUrl: string; days: number },
): EmailContent {
  const t = emailTexts(language).claimLink;
  const values = { shop: shopName, days };
  const { html, text } = renderEmail({
    language,
    preheader: fill(t.preheader, values),
    heading: fill(t.heading, values),
    paragraphs: [fill(t.intro, values), t.whatNext],
    button: { label: t.button, url: claimUrl },
    notes: [fill(t.expires, values), t.ignore],
  });
  return { subject: fill(t.subject, values), html, text };
}

/** A shop Shopvano set up under an existing account, waiting for its owner's answer (`sendShopOfferEmail`). */
export function shopOfferEmail(
  language: Language,
  { shopName, reviewUrl, days }: { shopName: string; reviewUrl: string; days: number },
): EmailContent {
  const t = emailTexts(language).shopOffer;
  const values = { shop: shopName, days };
  const { html, text } = renderEmail({
    language,
    preheader: fill(t.preheader, values),
    heading: fill(t.heading, values),
    paragraphs: [fill(t.intro, values), t.whatNext],
    button: { label: t.button, url: reviewUrl },
    notes: [fill(t.expires, values), t.ignore],
  });
  return { subject: fill(t.subject, values), html, text };
}

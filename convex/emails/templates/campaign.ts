import type { Language } from "../../lib/catalog";
import type { LanguageContent } from "../../lib/campaigns/types";
import { renderEmail, type EmailBlock } from "../layout";
import type { EmailContent } from "../send";
import { emailTexts } from "../texts";

/**
 * An admin campaign email (CLAUDE.md "Campaign emails"): the admin's
 * subject and blocks in the one branded layout. `imageUrls` are the
 * storage URLs, resolved by the caller. Marketing and tips pass an
 * `unsubscribeUrl`; notices don't.
 */
export function campaignEmail(
  language: Language,
  {
    content,
    imageUrls,
    unsubscribeUrl,
    test,
  }: {
    content: LanguageContent;
    imageUrls: ReadonlyMap<string, string>;
    unsubscribeUrl?: string;
    test?: boolean;
  },
): EmailContent {
  const t = emailTexts(language).campaign;
  const blocks: EmailBlock[] = [];
  for (const block of content.blocks) {
    if (block.type === "image") {
      const url = imageUrls.get(block.storageId);
      if (url) blocks.push({ type: "image", url, alt: block.alt, link: block.link || undefined });
    } else {
      blocks.push(block);
    }
  }
  const firstText = content.blocks.find((b) => b.type === "text");
  const preheader = firstText && firstText.type === "text" ? firstText.text.replace(/\s+/g, " ").trim().slice(0, 110) : content.subject;
  const { html, text } = renderEmail({
    language,
    preheader,
    heading: content.subject,
    paragraphs: [],
    blocks,
    unsubscribe: unsubscribeUrl ? { note: t.unsubscribeNote, label: t.unsubscribe, url: unsubscribeUrl } : undefined,
  });
  return { subject: test ? `${t.testPrefix} ${content.subject}` : content.subject, html, text };
}

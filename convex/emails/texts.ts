import en from "../../messages/en.json";
import fr from "../../messages/fr.json";
import { applyBrand } from "../lib/brand";
import type { Language } from "../lib/catalog";

/**
 * Email texts come from the app's translation files (`Emails.*` in
 * messages/en.json and fr.json), like every other text, so the i18n test
 * keeps both languages complete. Emails are built on the server, so they
 * use the recipient's language, never the sender's.
 */
export type EmailTexts = typeof en.Emails;

const TEXTS = { en: applyBrand(en.Emails), fr: applyBrand(fr.Emails) };

export function emailTexts(language: Language): EmailTexts {
  return language === "fr" ? TEXTS.fr : TEXTS.en;
}

/** Fills `{name}` placeholders; unknown ones are left as they are. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

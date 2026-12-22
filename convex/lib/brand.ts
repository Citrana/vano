/**
 * The product's name: the ONE place it is written (CLAUDE.md "Brand").
 * Texts use the `{brand}` / `{domain}` placeholders in messages/*.json,
 * filled by `applyBrand` where messages are loaded; code imports these
 * constants. Never type the name in a component, email or metadata.
 */
export const BRAND_NAME = "Shopvano";
/** The logo wordmark: lowercase, followed by `BRAND_DOT` in coral. */
export const BRAND_WORDMARK = "shopvano";
export const BRAND_DOT = ".";
export const BRAND_DOMAIN = "shopvano.com";

const PLACEHOLDERS: Record<string, string> = { brand: BRAND_NAME, domain: BRAND_DOMAIN };

/** Fills `{brand}` and `{domain}` in one string. */
export function fillBrand(text: string): string {
  return text.replace(/\{(brand|domain)\}/g, (_, key: string) => PLACEHOLDERS[key]);
}

/** A copy of a messages tree with the brand placeholders filled. Pure. */
export function applyBrand<T>(messages: T): T {
  if (typeof messages === "string") return fillBrand(messages) as T;
  if (Array.isArray(messages)) return messages.map(applyBrand) as T;
  if (typeof messages === "object" && messages !== null) {
    return Object.fromEntries(Object.entries(messages).map(([k, v]) => [k, applyBrand(v)])) as T;
  }
  return messages;
}

/**
 * A copy of stored data (the plan config's texts) with the old name
 * replaced by the current one. Used only by `migrations:brandRenameV1`.
 */
export function renameOldBrand<T>(data: T): T {
  if (typeof data === "string") return data.replace(/\bVano\b/g, BRAND_NAME) as T;
  if (Array.isArray(data)) return data.map(renameOldBrand) as T;
  if (typeof data === "object" && data !== null) {
    return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, renameOldBrand(v)])) as T;
  }
  return data;
}

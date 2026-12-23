import { BRAND_DOMAIN } from "./brand";

/**
 * Where people write for help: the ONE place the support address and its
 * `mailto:` link are built (CLAUDE.md "Marketing site"). The UI reads
 * `NEXT_PUBLIC_CONTACT_EMAIL` (`site-config.ts`), emails read the Convex
 * env var `CONTACT_EMAIL`; both fall back to the default here.
 */
export const DEFAULT_SUPPORT_EMAIL = `support@${BRAND_DOMAIN}`;

/** The address when `raw` is a valid email, else the default. Pure. */
export function parseSupportEmail(raw: string | undefined): string {
  const value = raw?.trim();
  return value && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value : DEFAULT_SUPPORT_EMAIL;
}

/** `mailto:` link with a prefilled subject (encoded, so accents and spaces are safe). */
export function supportMailto(email: string, subject: string): string {
  return subject.trim() === "" ? `mailto:${email}` : `mailto:${email}?subject=${encodeURIComponent(subject)}`;
}

/** Support address for emails, from the Convex env var `CONTACT_EMAIL`. */
export function supportEmail(): string {
  return parseSupportEmail(process.env.CONTACT_EMAIL);
}

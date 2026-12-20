/**
 * English-first namespaces (CLAUDE.md "Internationalization"): shop
 * template texts (names, picker, options, template page words) ship in
 * English only for now. French falls back to English for any key it
 * doesn't have (`withFallback`), so French can be added later key by key.
 */
export const ENGLISH_FIRST_NAMESPACES = ["ShopTemplates", "TemplateShop"] as const

type Messages = { [key: string]: string | Messages }

const isObject = (value: unknown): value is Messages => typeof value === "object" && value !== null && !Array.isArray(value)

/** `base` with `override` on top, deeply: a key missing from `override` keeps `base`'s value. Pure. */
export function withFallback<T extends object>(base: T, override: object): T {
  const result: Messages = { ...(base as Messages) }
  for (const [key, value] of Object.entries(override as Messages)) {
    const current = result[key]
    result[key] = isObject(current) && isObject(value) ? withFallback(current, value) : value
  }
  return result as T
}

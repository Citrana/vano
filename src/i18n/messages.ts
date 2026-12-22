import type { Language } from "../../convex/lib/catalog"
import { applyBrand } from "../../convex/lib/brand"
import { withFallback } from "./fallback"

/** The app's messages. French falls back to English for keys it doesn't have yet (`ENGLISH_FIRST_NAMESPACES`). */
export async function loadMessages(locale: Language) {
  const en = (await import("../../messages/en.json")).default
  if (locale !== "fr") return applyBrand(en)
  return applyBrand(withFallback(en, (await import("../../messages/fr.json")).default))
}

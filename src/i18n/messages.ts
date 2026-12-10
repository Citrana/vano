import type { Language } from "../../convex/lib/catalog"
import { withFallback } from "./fallback"

/** The app's messages. French falls back to English for keys it doesn't have yet (`ENGLISH_FIRST_NAMESPACES`). */
export async function loadMessages(locale: Language) {
  const en = (await import("../../messages/en.json")).default
  if (locale !== "fr") return en
  return withFallback(en, (await import("../../messages/fr.json")).default)
}

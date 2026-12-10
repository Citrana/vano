import { waChatLink, waShareLink } from "../../lib/whatsapp"
import type { TemplateMode } from "./types"

/**
 * A template's "WhatsApp" / chat link (header, footer, Contact). In `demo`
 * mode (sample shops: no real number) it opens WhatsApp to share with any
 * contact, so the preview looks like a real shop without inventing one.
 * Null = the shop has no number.
 */
export function shopChatLink(whatsappNumber: string | undefined, mode: TemplateMode): string | null {
  if (mode === "demo") return waShareLink("")
  return whatsappNumber ? waChatLink(whatsappNumber, "") : null
}

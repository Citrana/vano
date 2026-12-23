import { describe, expect, test } from "vitest"
import { contactEmail, parseEmail, parseWhatsapp, supportHref, talkHref } from "./site-config"

describe("site config", () => {
  test("WhatsApp number in international format", () => {
    expect(parseWhatsapp("+254 712 345 678")).toBe("+254712345678")
  })
  test("email", () => {
    expect(parseEmail(" hello@vano.app ")).toBe("hello@vano.app")
  })
  test("unset or invalid values are hidden", () => {
    expect(parseWhatsapp(undefined)).toBeNull()
    expect(parseWhatsapp("12")).toBeNull()
    expect(parseEmail("")).toBeNull()
    expect(parseEmail("not an email@")).toBeNull()
  })
  test("support email is never empty and links carry a subject", () => {
    expect(contactEmail).toMatch(/@/)
    expect(supportHref("Help me")).toBe(`mailto:${contactEmail}?subject=Help%20me`)
  })
  test("Talk to us falls back to a plain mailto", () => {
    if (!process.env.NEXT_PUBLIC_CONTACT_WHATSAPP) expect(talkHref("Hi")).toBe(`mailto:${contactEmail}`)
  })
})

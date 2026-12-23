import { describe, expect, it } from "vitest"
import en from "../../../../messages/en.json"
import fr from "../../../../messages/fr.json"
import { MARKETING_LINKS } from "./links"

describe("MARKETING_LINKS", () => {
  it("starts with Home", () => {
    expect(MARKETING_LINKS[0]).toEqual({ href: "/", key: "navHome" })
  })

  it("has a label in English and French for every link", () => {
    for (const { key } of MARKETING_LINKS) {
      expect((en.Marketing as Record<string, string>)[key]).toBeTruthy()
      expect((fr.Marketing as Record<string, string>)[key]).toBeTruthy()
    }
  })
})

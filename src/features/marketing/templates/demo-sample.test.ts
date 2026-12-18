import { describe, expect, test } from "vitest"
import { DEMO_PRODUCT_IDS } from "../demo/demo-shop"
import { sampleProductPage, sampleShopPage } from "./preview-model"
import { DEMO_LOOK, DEMO_SAMPLE } from "./samples"

const page = sampleShopPage(DEMO_SAMPLE, "demo")

describe("the /demo sample shop", () => {
  test("uses the Aura template and the demo shop's own link", () => {
    expect(page.shop.look.template).toBe("aura")
    expect(page.shop.slug).toBe("demo")
    expect(page.shop.currency).toBe("KES")
  })

  test("keeps every demo product", () => {
    expect(page.products.map((p) => p._id)).toEqual([...DEMO_PRODUCT_IDS])
  })

  test("fills every Aura block", () => {
    // Stored cards (the photo URLs only exist in the bundler, not here): all three slots, each with a title and a link.
    const cards = DEMO_LOOK.overrides?.heroCards
    for (const slot of ["large", "top", "bottom"] as const) {
      expect(cards?.[slot]?.title).toBeTruthy()
      expect(cards?.[slot]?.target).toBeTruthy()
    }
    expect(page.products.some((p) => p.featured)).toBe(true)
    expect(page.products.some((p) => p.sale)).toBe(true)
    expect(page.products.some((p) => p.backInStock)).toBe(true)
    expect(page.products.some((p) => p.createdAt > Date.now() - 14 * 86_400_000)).toBe(true)
    expect(page.products.some((p) => p.sale?.percent)).toBe(true)
    expect(page.shop.categories.length).toBeGreaterThanOrEqual(2)
    expect(page.shop.look.highlights.length).toBeGreaterThan(0)
    expect(page.shop.openingHours).toBeTruthy()
    expect(page.shop.deliveryAreas).toBeTruthy()
  })

  test("has no phone number or social handle", () => {
    expect(page.shop.whatsappNumber).toBe("")
    expect(Object.values(page.shop.socials).every((v) => !v)).toBe(true)
  })

  test("every product has a page; an unknown one has none", () => {
    for (const id of DEMO_PRODUCT_IDS) {
      const product = sampleProductPage(DEMO_SAMPLE, "demo", id)
      expect(product).not.toBeNull()
      expect(product!.shop.slug).toBe("demo")
    }
    expect(sampleProductPage(DEMO_SAMPLE, "demo", "nope")).toBeNull()
  })
})

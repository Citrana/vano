import { buildShopSections, DEFAULT_SECTIONS } from "../../../../convex/lib/looks/sections"
import { describe, expect, test } from "vitest"
import { categoryTiles, heroItems, offerSpotlight, homeSections, mapLink, promoTiles } from "./metro-rules"

describe("Metro category tiles", () => {
  test("biggest categories first, newest photo, at most three, only with a photo", () => {
    const tiles = categoryTiles([
      { category: "shoes", coverUrl: "s1" },
      { category: "clothes", coverUrl: null },
      { category: "clothes", coverUrl: "c2" },
      { category: "clothes", coverUrl: "c3" },
      { category: "bags", coverUrl: null },
      { category: "underwear", coverUrl: "u1" },
      { category: "accessories", coverUrl: "a1" },
    ])
    expect(tiles).toEqual([
      { category: "clothes", coverUrl: "c2" },
      { category: "shoes", coverUrl: "s1" },
      { category: "underwear", coverUrl: "u1" },
    ])
  })

  test("no products, no tiles", () => {
    expect(categoryTiles([])).toEqual([])
  })
})

describe("Metro offer spotlight", () => {
  const sale = (original: number, price: number) => ({ original, price })
  test("the biggest saving wins, sold out never", () => {
    const products = [
      { id: "a", soldOut: false, sale: sale(1000, 800) },
      { id: "b", soldOut: true, sale: sale(5000, 1000) },
      { id: "c", soldOut: false, sale: sale(3000, 2000) },
      { id: "d", soldOut: false, sale: null },
    ]
    expect(offerSpotlight(products)?.id).toBe("c")
  })

  test("ties keep the first (newest); nothing on sale = null", () => {
    expect(offerSpotlight([{ id: "a", soldOut: false, sale: sale(10, 5) }, { id: "b", soldOut: false, sale: sale(20, 15) }])?.id).toBe("a")
    expect(offerSpotlight([{ id: "a", soldOut: false, sale: null }])).toBeNull()
  })
})

describe("Metro hero items", () => {
  const none = { kind: "none" }
  const event = { kind: "event" }
  const photo = { kind: "photo" }
  const gradient = { kind: "gradient", text: null }
  const kinds = (banner: { kind: string; text?: unknown }, coveredBanner: { kind: string; text?: unknown } | null, slides: string[]) =>
    heroItems({ banner, coveredBanner, slides }).map((item) => item.kind)

  test("the event banner, then the slides, then the shop's banner, all together", () => {
    expect(kinds(event, photo, ["a", "b"])).toEqual(["event", "slide", "slide", "banner"])
    expect(kinds(event, { kind: "artwork" }, [])).toEqual(["event", "banner"])
    expect(kinds(photo, null, ["a"])).toEqual(["slide", "banner"])
  })
  test("a bare gradient isn't added as a slide; with text it is", () => {
    expect(kinds(event, gradient, [])).toEqual(["event"])
    expect(kinds(event, { kind: "gradient", text: { value: "New in" } }, [])).toEqual(["event", "banner"])
    expect(kinds(gradient, null, ["a"])).toEqual(["slide"])
  })
  test("a lone banner shows whatever its kind; nothing = no items", () => {
    expect(kinds(gradient, null, [])).toEqual(["banner"])
    expect(kinds(event, none, [])).toEqual(["event"])
    expect(kinds(none, null, [])).toEqual([])
  })
})

describe("Metro promo tiles", () => {
  const products = [
    { category: "shoes" as const, coverUrl: "s1" },
    { category: "shoes" as const, coverUrl: "s2" },
    { category: "bags" as const, coverUrl: "b1" },
    { category: "clothes" as const, coverUrl: "c1" },
  ]
  test("offers first (with their discount), then categories not already offered, at most 3", () => {
    const tiles = promoTiles("/amani", [{ name: "Shoes week", percent: 30, coverUrl: "s1", link: { kind: "category", category: "shoes" } }], products)
    expect(tiles.map((t) => [t.kind, t.href])).toEqual([
      ["offer", "/amani?cat=shoes#products"],
      ["category", "/amani?cat=bags#products"],
      ["category", "/amani?cat=clothes#products"],
    ])
    expect(tiles[0]).toMatchObject({ percent: 30, name: "Shoes week" })
  })
  test("a shop-wide offer links to the sale; no offers and no photos = no tiles", () => {
    expect(promoTiles("/amani", [{ name: "", percent: 20, coverUrl: null, link: { kind: "sale" } }], [])[0].href).toBe("/amani?sale=1#products")
    expect(promoTiles("/amani", [], [{ category: "shoes", coverUrl: null }])).toEqual([])
  })
})

describe("Metro home sections", () => {
  const product = (featured: boolean) => ({ category: "clothes" as const, soldOut: false, featured })
  const facet = { ...DEFAULT_SECTIONS, order: DEFAULT_SECTIONS.order.map((e) => ({ ...e, on: e.id === "all" || e.id === "featured" })) }
  test("'All products' is left to the Shop page", () => {
    expect(buildShopSections(homeSections(facet), [product(true), product(false)]).map((s) => s.id)).toEqual(["featured"])
  })
  test("but shows when nothing else would", () => {
    expect(buildShopSections(homeSections(facet), [product(false)]).map((s) => s.id)).toEqual(["all"])
  })
})

describe("Metro contact page", () => {
  test("the map link searches the city and country", () => {
    expect(mapLink("Nairobi", "Kenya")).toBe("https://www.google.com/maps/search/?api=1&query=Nairobi%2C%20Kenya")
  })
})

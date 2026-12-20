import { describe, expect, test } from "vitest"
import type { Category } from "../../../../convex/lib/catalog"
import type { PromoBannerSlot } from "../../../../convex/lib/looks/promoBanners"
import type { ResolvedPromoBanner } from "../../../../convex/lib/looks/resolve"
import { bannerCards, columnProducts, emberCards, emberTiles } from "./ember-rules"

const product = (name: string, extra: Partial<{ featured: boolean; fewLeft: boolean; soldOut: boolean; sale: unknown }> = {}) => ({
  name,
  soldOut: false,
  ...extra,
}) as { name: string; soldOut: boolean; featured?: boolean; fewLeft?: boolean; sale?: never }

const names = (list: { name: string }[]) => list.map((p) => p.name)

describe("bannerCards", () => {
  test("Featured first, then the newest, never sold out, two at most", () => {
    const products = [product("new"), product("gone", { featured: true, soldOut: true }), product("star", { featured: true })]
    expect(names(bannerCards(products))).toEqual(["star", "new"])
  })
})

describe("columnProducts", () => {
  test("empty columns aren't returned", () => {
    expect(columnProducts([])).toEqual([])
    expect(columnProducts([product("a")]).map((c) => c.key)).toEqual(["new"])
  })

  test("on sale, newest and last pieces, three each, without sold out products", () => {
    const products = [
      product("a"),
      product("b", { sale: { price: 1 } }),
      product("c", { fewLeft: true }),
      product("d"),
      product("gone", { fewLeft: true, soldOut: true }),
    ]
    const columns = Object.fromEntries(columnProducts(products).map((c) => [c.key, names(c.items)]))
    expect(columns).toEqual({ offers: ["b"], new: ["a", "b", "c"], last: ["c"] })
  })
})

const own = (slot: PromoBannerSlot, extra: Partial<ResolvedPromoBanner<string>> = {}): ResolvedPromoBanner<string> => ({
  slot,
  image: null,
  focusX: 50,
  focusY: 50,
  title: null,
  target: null,
  ...extra,
})
const item = (category: Category, coverUrl: string) => ({ category, coverUrl })
const shop = [item("clothes", "dress"), item("shoes", "heel"), item("clothes", "shirt"), item("bags", "bag")]
const category = (value: Category) => ({ kind: "category" as const, category: value })
const shown = (tiles: ReturnType<typeof emberTiles>) => tiles.map((t) => [t.target.kind === "category" ? t.target.category : t.target.kind, t.image, t.title])

describe("emberTiles", () => {
  test("untouched: the categories, biggest first; a single category shows nothing", () => {
    expect(shown(emberTiles([], shop, false))).toEqual([["clothes", "dress", null], ["shoes", "heel", null], ["bags", "bag", null]])
    expect(emberTiles([], [item("clothes", "dress")], false)).toEqual([])
  })

  test("a title or photo alone keeps the automatic category", () => {
    const tiles = emberTiles([own("tile1", { title: "Dresses" }), own("tile2", { image: "mine" })], shop, false)
    expect(shown(tiles)).toEqual([["clothes", "dress", "Dresses"], ["shoes", "mine", null], ["bags", "bag", null]])
  })

  test("a linked category isn't repeated by an automatic tile, and takes that category's photo", () => {
    expect(shown(emberTiles([own("tile3", { target: category("clothes") })], shop, false))).toEqual([
      ["shoes", "heel", null],
      ["bags", "bag", null],
      ["clothes", "dress", null],
    ])
  })

  test("every tile may open the same category", () => {
    const banners = (["tile1", "tile2", "tile3"] as const).map((slot) => own(slot, { target: category("shoes") }))
    expect(shown(emberTiles(banners, shop, false))).toEqual([["shoes", "heel", null], ["shoes", "heel", null], ["shoes", "heel", null]])
  })

  test("a sale link opens all products while no sale runs; a tile with nothing to show is left out", () => {
    expect(emberTiles([own("tile1", { image: "mine", target: { kind: "sale" } })], [], false)[0].target).toEqual({ kind: "all" })
    expect(emberTiles([own("tile1", { target: category("underwear") })], [], false)).toEqual([])
  })
})

describe("emberCards", () => {
  test("the seller's cards, products where there's none", () => {
    const products = [product("a"), product("b")]
    const cards = emberCards([own("card2", { image: "mine", target: { kind: "all" } })], products)
    expect(cards.map((c) => (c.kind === "own" ? c.slot : c.product.name))).toEqual(["a", "card2"])
  })
})

import { describe, expect, test } from "vitest"
import type { Category } from "../../../../convex/lib/catalog"
import type { ResolvedPromoBanner } from "../../../../convex/lib/looks/resolve"
import type { PublicSale } from "../../../../convex/lib/sales/active"
import type { SpotlightProduct } from "../types"
import { biggestSaving, categoryCounts, liveTarget, pairBanners, productTabs, relatedProducts, saving, sideCard, TABS_MAX } from "./volt-rules"

const sale = (original: number, price: number) => ({ original, price, percent: Math.round(((original - price) / original) * 100) }) as PublicSale

type P = Parameters<typeof productTabs>[0][number]
const product = (id: string, extra: Partial<P> = {}): P => ({ _id: id, name: id, price: 1000, category: "phones", soldOut: false, coverUrl: `/${id}.png`, ...extra })

describe("sideCard", () => {
  const picked: SpotlightProduct = { _id: "b", name: "Pick", description: null, price: 500, coverUrl: "/b.png", soldOut: false, sale: null }

  test("the seller's pick wins, with their title and its category", () => {
    const products = [product("a", { sale: sale(1000, 700) }), product("b", { category: "audio" })]
    expect(sideCard(picked, "Deal of the week", products)).toMatchObject({ id: "b", tag: "Deal of the week", category: "audio", sale: null })
  })

  test("without a pick: the biggest saving, never a sold-out or photo-less product", () => {
    const products = [
      product("small", { sale: sale(1000, 900) }),
      product("big", { sale: sale(1000, 500) }),
      product("gone", { sale: sale(1000, 100), soldOut: true }),
      product("bare", { sale: sale(1000, 100), coverUrl: null }),
    ]
    expect(sideCard(null, null, products)?.id).toBe("big")
  })

  test("a pick that is sold out or has no photo falls back to the automatic one", () => {
    const products = [product("a", { sale: sale(100, 80) })]
    expect(sideCard({ ...picked, soldOut: true }, null, products)?.id).toBe("a")
    expect(sideCard({ ...picked, coverUrl: null }, null, products)?.id).toBe("a")
  })

  test("nothing on sale and nothing picked = no card", () => {
    expect(sideCard(undefined, null, [product("a")])).toBeNull()
    expect(sideCard(undefined, null, [])).toBeNull()
  })

  test("biggestSaving ties go to the first (newest)", () => {
    expect(biggestSaving([product("x", { sale: sale(100, 50) }), product("y", { sale: sale(100, 50) })])?._id).toBe("x")
  })
})

describe("productTabs", () => {
  test("only tabs with products, All first, each capped", () => {
    const many = Array.from({ length: TABS_MAX + 3 }, (_, i) => product(`p${i}`))
    expect(productTabs(many).map((t) => [t.key, t.items.length])).toEqual([["all", TABS_MAX]])
  })

  test("New, Featured and On sale tabs appear when something qualifies", () => {
    const products = [product("a", { isNew: true }), product("b", { featured: true }), product("c", { sale: sale(10, 5) }), product("d")]
    const tabs = productTabs(products)
    expect(tabs.map((t) => t.key)).toEqual(["all", "new", "featured", "sale"])
    expect(tabs[0].items).toHaveLength(4)
    expect(tabs[1].items.map((p) => p._id)).toEqual(["a"])
  })

  test("no products = no tabs", () => {
    expect(productTabs([])).toEqual([])
  })
})

describe("pairBanners", () => {
  const banner = (slot: ResolvedPromoBanner<string>["slot"], image: string | null = "/x.png"): ResolvedPromoBanner<string> => ({ slot, image, focusX: 50, focusY: 50, title: null, target: { kind: "all" } })

  test("both of the seller's banners, in order", () => {
    expect(pairBanners([banner("bannerRight"), banner("bannerLeft")], null).map((b) => (b.kind === "own" ? b.slot : "sale"))).toEqual(["bannerLeft", "bannerRight"])
  })

  test("the right banner is the running sale when the seller set none; never without a sale", () => {
    expect(pairBanners([banner("bannerLeft")], { percent: 30 })).toMatchObject([{ kind: "own" }, { kind: "sale", percent: 30 }])
    expect(pairBanners([banner("bannerLeft")], null)).toHaveLength(1)
    expect(pairBanners([], null)).toEqual([])
  })

  test("the seller's right banner beats the automatic sale; a banner without a photo isn't one", () => {
    expect(pairBanners([banner("bannerRight")], { percent: 30 }).map((b) => b.kind)).toEqual(["own"])
    expect(pairBanners([banner("bannerLeft", null)], null)).toEqual([])
  })

  test("the other templates' slots are ignored", () => {
    expect(pairBanners([banner("square"), banner("wide")], null)).toEqual([])
  })
})

describe("small rules", () => {
  test("liveTarget turns a sale link into all products while no sale runs", () => {
    expect(liveTarget({ kind: "sale" }, false)).toEqual({ kind: "all" })
    expect(liveTarget({ kind: "sale" }, true)).toEqual({ kind: "sale" })
    expect(liveTarget({ kind: "category", category: "audio" }, false)).toEqual({ kind: "category", category: "audio" })
  })

  test("categoryCounts counts per category in the shop's order, skipping empty ones", () => {
    const cats: Category[] = ["audio", "phones", "cameras"]
    expect(categoryCounts(cats, [product("a"), product("b", { category: "audio" }), product("c")])).toEqual([
      { category: "audio", count: 1 },
      { category: "phones", count: 2 },
    ])
  })

  test("relatedProducts: same category, not itself, available first, capped", () => {
    const list = [product("a"), product("b", { soldOut: true }), product("c"), product("d", { category: "audio" }), product("e"), product("f"), product("g")]
    expect(relatedProducts(list, { _id: "a", category: "phones" }, 3).map((p) => p._id)).toEqual(["c", "e", "f"])
    expect(relatedProducts(list, { _id: "d", category: "audio" })).toEqual([])
  })

  test("saving is never negative", () => {
    expect(saving({ original: 1250, price: 1050 })).toBe(200)
    expect(saving({ original: 100, price: 120 })).toBe(0)
  })
})

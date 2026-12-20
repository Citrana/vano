import { describe, expect, test } from "vitest"
import type { Id } from "../../../convex/_generated/dataModel"
import { FREE_LOOK } from "../../../convex/lib/looks/presets"
import { resolveLook } from "../../../convex/lib/looks/resolve"
import { withTemplate } from "../../../convex/lib/templates/registry"
import { withExampleHero, type HeroExamples } from "./example-hero"

const target = { kind: "all" as const }
const example = (slot: "large" | "top" | "bottom") => ({ slot, image: `/${slot}.webp`, title: `Example ${slot}`, badge: null, buttonLabel: null, target })
const examples: HeroExamples = {
  cards: [example("large"), example("top"), example("bottom")],
  slide: { image: "/slide.webp", focusX: 50, focusY: 50, tag: null, title: "Example slide", subtitle: null, button: null },
}
const aura = resolveLook(withTemplate(FREE_LOOK, "aura"))
const urlOf = (id: string) => `/stored/${id}`

describe("withExampleHero", () => {
  test("Aura with no cards shows three examples", () => {
    const result = withExampleHero(aura, undefined, urlOf, examples)
    expect(result.example).toBe("cards")
    expect(result.look.heroCards.map((c) => c.title)).toEqual(["Example large", "Example top", "Example bottom"])
  })

  test("a filled card is kept; one without a title or a known photo is an example", () => {
    const own = {
      large: { imageId: "a" as Id<"_storage">, title: "Mine", target },
      top: { imageId: "b" as Id<"_storage">, target },
      bottom: { imageId: "gone" as Id<"_storage">, title: "Lost photo", target },
    }
    const result = withExampleHero(aura, own, (id) => (id === "gone" ? null : urlOf(id)), examples)
    expect(result.look.heroCards.map((c) => c.title)).toEqual(["Mine", "Example top", "Example bottom"])
    expect(result.look.heroCards[0].image).toBe("/stored/a")
  })

  test("Metro with no slides gets one example slide", () => {
    const result = withExampleHero(resolveLook(withTemplate(FREE_LOOK, "metro")), undefined, urlOf, examples)
    expect(result.example).toBe("slide")
    expect(result.look.slides).toEqual([examples.slide])
  })

  test("nothing is added to a filled hero or to Classic", () => {
    const filled = { ...aura, heroCards: [example("large"), example("top"), example("bottom")] }
    expect(withExampleHero(filled, undefined, urlOf, examples)).toEqual({ look: filled, example: null })
    const classic = resolveLook(FREE_LOOK)
    expect(withExampleHero(classic, undefined, urlOf, examples)).toEqual({ look: classic, example: null })
  })
})

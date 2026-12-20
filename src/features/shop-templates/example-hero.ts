/**
 * What the template switch preview and onboarding draw in the hero places
 * the seller hasn't filled yet (CLAUDE.md "Shop templates"), so a template
 * looks like itself before its photos are added. Examples are labelled as
 * such, drawn in those previews only, and never saved or shown to
 * customers. Pure, tested.
 */

import { HERO_CARD_SLOTS, heroCardComplete, type HeroCardsFacet } from "../../../convex/lib/looks/heroCards"
import type { ResolvedHeroCard, ResolvedLook, ResolvedSlide } from "../../../convex/lib/looks/resolve"
import { TEMPLATES } from "../../../convex/lib/templates/registry"

export type HeroExamples = {
  /** One per slot, in `HERO_CARD_SLOTS` order. */
  cards: ResolvedHeroCard<string>[]
  slide: ResolvedSlide<string>
}

/**
 * `look` with examples in its empty hero places. `ownCards` are the draft's
 * saved cards (`look.heroCards` is empty until all three are filled), whose
 * photos `urlOf` finds. `example` says what was filled in (null = nothing).
 */
export function withExampleHero(
  look: ResolvedLook<string>,
  ownCards: HeroCardsFacet | undefined,
  urlOf: (imageId: string) => string | null | undefined,
  examples: HeroExamples,
): { look: ResolvedLook<string>; example: "cards" | "slide" | null } {
  const { hero } = TEMPLATES[look.template]
  if (hero === "slider" && look.slides.length === 0) {
    return { look: { ...look, slides: [examples.slide] }, example: "slide" }
  }
  if (hero !== "cards" || look.heroCards.length > 0) return { look, example: null }
  const heroCards = HERO_CARD_SLOTS.map((slot, i): ResolvedHeroCard<string> => {
    const card = ownCards?.[slot]
    const image = card && heroCardComplete(card) ? urlOf(card.imageId!) : null
    return card && image
      ? { slot, image, title: card.title!, badge: card.badge ?? null, buttonLabel: card.buttonLabel ?? null, target: card.target }
      : examples.cards[i]
  })
  return { look: { ...look, heroCards }, example: "cards" }
}

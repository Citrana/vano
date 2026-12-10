import { v, type Infer } from "convex/values";
import { slideTargetValidator, type SlideTarget } from "./slides";
import { cleanLine } from "./text";

/**
 * Hero cards (CLAUDE.md "Shop templates"): an optional `heroCards` facet of
 * the look, shown by templates whose declaration has `hero: "cards"`: one
 * large card and two small ones, in `HERO_CARD_SLOTS` order. Each has a
 * photo, a title and a link that stays inside the shop; the large card may
 * also carry a short badge line and its own button wording.
 *
 * A draft may be half filled; publishing needs all three complete
 * (`heroCardsComplete`). Until then the page shows the shop's banner. Pure.
 *
 * Photos are look photos: claimed and deleted with `claimImages` /
 * `deleteFilesNotIn` through `lookImageIds` (clean.ts).
 */

export const HERO_CARD_SLOTS = ["large", "top", "bottom"] as const;
export type HeroCardSlot = (typeof HERO_CARD_SLOTS)[number];

export const HERO_TITLE_MAX = 60;
export const HERO_BADGE_MAX = 40;
export const HERO_BUTTON_MAX = 24;

export const heroCardValidator = v.object({
  imageId: v.optional(v.id("_storage")),
  title: v.optional(v.string()),
  /** Large card only: the short line in the pill above the title. */
  badge: v.optional(v.string()),
  /** Large card only: the button's wording; missing = the template's. */
  buttonLabel: v.optional(v.string()),
  target: slideTargetValidator,
});
export type HeroCard = Infer<typeof heroCardValidator>;

export const heroCardsFacetValidator = v.object({
  large: v.optional(heroCardValidator),
  top: v.optional(heroCardValidator),
  bottom: v.optional(heroCardValidator),
});
export type HeroCardsFacet = Infer<typeof heroCardsFacetValidator>;

/** An optional one-line text: empty → undefined, too long → null. */
function optionalLine(value: string | undefined, max: number): string | undefined | null {
  if (value === undefined) return undefined;
  const line = cleanLine(value);
  if (line.length === 0) return undefined;
  return line.length > max ? null : line;
}

/** Checks texts and photos. Null = a value out of range; an empty facet = `{}`. */
export function cleanHeroCards(cards: HeroCardsFacet): HeroCardsFacet | null {
  const cleaned: HeroCardsFacet = {};
  const photos = new Set<string>();
  for (const slot of HERO_CARD_SLOTS) {
    const card = cards[slot];
    if (!card) continue;
    const large = slot === "large";
    const title = optionalLine(card.title, HERO_TITLE_MAX);
    const badge = large ? optionalLine(card.badge, HERO_BADGE_MAX) : undefined;
    const buttonLabel = large ? optionalLine(card.buttonLabel, HERO_BUTTON_MAX) : undefined;
    if (title === null || badge === null || buttonLabel === null) return null;
    if (card.imageId) {
      if (photos.has(card.imageId)) return null;
      photos.add(card.imageId);
    }
    cleaned[slot] = {
      target: card.target,
      ...(card.imageId ? { imageId: card.imageId } : {}),
      ...(title ? { title } : {}),
      ...(badge ? { badge } : {}),
      ...(buttonLabel ? { buttonLabel } : {}),
    };
  }
  return cleaned;
}

/** A card the page can draw: it has its photo and its title. */
export const heroCardComplete = (card: HeroCard | undefined) => Boolean(card?.imageId && card.title?.trim());

/** All three cards are filled: what publishing needs, and what the page shows. */
export function heroCardsComplete(cards: HeroCardsFacet | undefined): boolean {
  return HERO_CARD_SLOTS.every((slot) => heroCardComplete(cards?.[slot]));
}

/**
 * The cheapest price a customer would pay among what a card links to (on
 * sale = the sale price); sold-out products don't count. Null = nothing there.
 */
export function startingPrice<P extends { price: number; category: string; soldOut: boolean; sale?: { price: number } | null }>(
  products: readonly P[],
  target: SlideTarget,
): number | null {
  let lowest: number | null = null;
  for (const p of products) {
    if (p.soldOut) continue;
    if (target.kind === "sale" && !p.sale) continue;
    if (target.kind === "category" && p.category !== target.category) continue;
    const price = p.sale ? p.sale.price : p.price;
    if (lowest === null || price < lowest) lowest = price;
  }
  return lowest;
}

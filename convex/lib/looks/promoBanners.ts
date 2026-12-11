import { v, type Infer } from "convex/values";
import { FOCUS_MAX, FOCUS_MIN } from "./banners";
import { slideTargetValidator } from "./slides";
import { cleanLine } from "./text";

/**
 * Home cards (CLAUDE.md "Shop templates"): an optional `promoBanners` facet
 * of the look, for templates with `categoryTiles` / `banners` sections
 * (Ember, Volt: `homeCards` in its declaration says which groups it uses). Each slot is the seller's own card with a link that stays inside
 * the shop:
 * - `tile1`–`tile3`: the category tiles. Photo, title and link are each
 *   optional; what's missing stays automatic.
 * - `square`, `wide`: the two banners; shown only with a photo.
 * - `card1`, `card2`: the small cards; without a photo a product shows.
 * Any number of cards may open the same place. Pure.
 *
 * Photos are look photos: claimed and deleted with `claimImages` /
 * `deleteFilesNotIn` through `lookImageIds` (clean.ts).
 */

export const PROMO_TILE_SLOTS = ["tile1", "tile2", "tile3"] as const;
export const PROMO_CARD_SLOTS = ["card1", "card2"] as const;
/** Volt's two side-by-side banners (a photo and a link each, both needed). */
export const PROMO_PAIR_SLOTS = ["bannerLeft", "bannerRight"] as const;
export const PROMO_BANNER_SLOTS = [...PROMO_TILE_SLOTS, "square", "card1", "card2", "wide", ...PROMO_PAIR_SLOTS] as const;
export type PromoBannerSlot = (typeof PROMO_BANNER_SLOTS)[number];

export const isTileSlot = (slot: PromoBannerSlot) => (PROMO_TILE_SLOTS as readonly PromoBannerSlot[]).includes(slot);

export const PROMO_BANNER_TITLE_MAX = 40;

export const promoBannerValidator = v.object({
  /** Missing only on a tile: the photo stays automatic. */
  imageId: v.optional(v.id("_storage")),
  /** Focal point, percent of width / height (the photo fills the card). */
  focusX: v.number(),
  focusY: v.number(),
  title: v.optional(v.string()),
  /** Missing only on a tile: the category stays automatic. */
  target: v.optional(slideTargetValidator),
});
export type PromoBanner = Infer<typeof promoBannerValidator>;

export const promoBannersFacetValidator = v.object({
  tile1: v.optional(promoBannerValidator),
  tile2: v.optional(promoBannerValidator),
  tile3: v.optional(promoBannerValidator),
  square: v.optional(promoBannerValidator),
  card1: v.optional(promoBannerValidator),
  card2: v.optional(promoBannerValidator),
  wide: v.optional(promoBannerValidator),
  bannerLeft: v.optional(promoBannerValidator),
  bannerRight: v.optional(promoBannerValidator),
});
export type PromoBannersFacet = Infer<typeof promoBannersFacetValidator>;

const inRange = (n: number) => Number.isFinite(n) && n >= FOCUS_MIN && n <= FOCUS_MAX;

/**
 * Checks texts, focus points and photos. Null = a value out of range, or a
 * banner / small card without its photo or link; none = `{}`. A tile that
 * sets nothing is dropped.
 */
export function cleanPromoBanners(banners: PromoBannersFacet): PromoBannersFacet | null {
  const cleaned: PromoBannersFacet = {};
  const photos = new Set<string>();
  for (const slot of PROMO_BANNER_SLOTS) {
    const banner = banners[slot];
    if (!banner) continue;
    const { imageId, target } = banner;
    if (!isTileSlot(slot) && (!imageId || !target)) return null;
    if (!inRange(banner.focusX) || !inRange(banner.focusY) || (imageId && photos.has(imageId))) return null;
    const title = banner.title === undefined ? "" : cleanLine(banner.title);
    if (title.length > PROMO_BANNER_TITLE_MAX) return null;
    if (!imageId && !target && !title) continue;
    if (imageId) photos.add(imageId);
    cleaned[slot] = {
      focusX: banner.focusX,
      focusY: banner.focusY,
      ...(imageId ? { imageId } : {}),
      ...(target ? { target } : {}),
      ...(title ? { title } : {}),
    };
  }
  return cleaned;
}

import { v, type Infer } from "convex/values";
import { cleanLine } from "./text";

/**
 * Spotlight (CLAUDE.md "Shop templates"): an optional `spotlight` facet of
 * the look, for templates that declare a spotlight section (Metro's
 * "product of the year" band). The seller picks one of their products and
 * may give the band a title; the text shown is the product's own
 * description. Saving checks the product is the shop's
 * (`shopLooks.saveDraft`); a hidden or deleted product hides the band. Pure.
 */

export const SPOTLIGHT_TITLE_MAX = 40;

export const spotlightFacetValidator = v.object({
  productId: v.id("products"),
  /** Missing = the template's default ("Spotlight"). */
  title: v.optional(v.string()),
});
export type SpotlightFacet = Infer<typeof spotlightFacetValidator>;

/** The title cleaned (empty → default); null = too long. */
export function cleanSpotlight(spotlight: SpotlightFacet): SpotlightFacet | null {
  if (spotlight.title === undefined) return { productId: spotlight.productId };
  const title = cleanLine(spotlight.title);
  if (title.length > SPOTLIGHT_TITLE_MAX) return null;
  return title.length > 0 ? { productId: spotlight.productId, title } : { productId: spotlight.productId };
}

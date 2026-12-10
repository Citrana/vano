import { v, type Infer } from "convex/values";
import { categoryValidator } from "../catalog";
import { FOCUS_MAX, FOCUS_MIN } from "./banners";
import { cleanLine } from "./text";

/**
 * Hero slides (CLAUDE.md "Shop templates"): an optional `slides` facet of
 * the look, shown by templates whose declaration has `hero: "slider"`
 * (`convex/lib/templates/registry.ts`). Each slide is a photo with
 * optional texts and a button that stays inside the shop (all products,
 * the running sale, or a category). One slide shows as a static banner;
 * none falls back to the look's normal banner. Templates without a slider
 * keep the facet stored but never show it. Pure.
 *
 * Photos are banner photos: claimed and deleted with `claimImages` /
 * `deleteFilesNotIn` through `lookImageIds` (clean.ts).
 */

/** Hard cap on stored slides (a template shows at most its own `maxSlides`). */
export const SLIDES_MAX = 3;
export const SLIDE_TAG_MAX = 24;
export const SLIDE_TITLE_MAX = 60;
export const SLIDE_SUBTITLE_MAX = 120;
export const SLIDE_BUTTON_MAX = 24;

export const slideTargetValidator = v.union(
  v.object({ kind: v.literal("all") }),
  v.object({ kind: v.literal("sale") }),
  v.object({ kind: v.literal("category"), category: categoryValidator }),
);
export type SlideTarget = Infer<typeof slideTargetValidator>;

export const slideValidator = v.object({
  imageId: v.id("_storage"),
  /** Focal point, percent of width / height (the photo fills the slide). */
  focusX: v.number(),
  focusY: v.number(),
  tag: v.optional(v.string()),
  title: v.optional(v.string()),
  subtitle: v.optional(v.string()),
  /** The slide's button; missing = no button. */
  button: v.optional(
    v.object({
      target: slideTargetValidator,
      /** Missing = the template's default wording ("Shop now"). */
      label: v.optional(v.string()),
    }),
  ),
});
export type Slide = Infer<typeof slideValidator>;

export const slidesFacetValidator = v.array(slideValidator);
export type SlidesFacet = Infer<typeof slidesFacetValidator>;

const inRange = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max;

/** An optional one-line text: empty → undefined, too long → null. */
function optionalLine(value: string | undefined, max: number): string | undefined | null {
  if (value === undefined) return undefined;
  const line = cleanLine(value);
  if (line.length === 0) return undefined;
  return line.length > max ? null : line;
}

/** Checks the slides' texts, focus points and count. Null = a value out of range. */
export function cleanSlides(slides: SlidesFacet): SlidesFacet | null {
  if (slides.length > SLIDES_MAX) return null;
  const ids = new Set<string>();
  const cleaned: SlidesFacet = [];
  for (const slide of slides) {
    if (ids.has(slide.imageId)) return null;
    ids.add(slide.imageId);
    if (!inRange(slide.focusX, FOCUS_MIN, FOCUS_MAX) || !inRange(slide.focusY, FOCUS_MIN, FOCUS_MAX)) return null;
    const tag = optionalLine(slide.tag, SLIDE_TAG_MAX);
    const title = optionalLine(slide.title, SLIDE_TITLE_MAX);
    const subtitle = optionalLine(slide.subtitle, SLIDE_SUBTITLE_MAX);
    if (tag === null || title === null || subtitle === null) return null;
    let button: Slide["button"];
    if (slide.button) {
      const label = optionalLine(slide.button.label, SLIDE_BUTTON_MAX);
      if (label === null) return null;
      button = { target: slide.button.target, ...(label ? { label } : {}) };
    }
    cleaned.push({
      imageId: slide.imageId,
      focusX: slide.focusX,
      focusY: slide.focusY,
      ...(tag ? { tag } : {}),
      ...(title ? { title } : {}),
      ...(subtitle ? { subtitle } : {}),
      ...(button ? { button } : {}),
    });
  }
  return cleaned;
}

/**
 * The link a slide's button opens, inside the shop: `base` is where the
 * template lists products (`catalogPath`), `#products` its product list.
 */
export function slideHref(base: string, target: SlideTarget): string {
  switch (target.kind) {
    case "all":
      return `${base}#products`;
    case "sale":
      return `${base}?sale=1#products`;
    case "category":
      return `${base}?cat=${encodeURIComponent(target.category)}#products`;
  }
}

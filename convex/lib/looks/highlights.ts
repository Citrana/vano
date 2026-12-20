import { v, type Infer } from "convex/values";
import { cleanLine } from "./text";

/**
 * Highlights (CLAUDE.md "Shop templates"): an optional `highlights` facet
 * of the look, a short trust strip under the hero for templates whose
 * declaration has `highlights: true` (Metro). Up to HIGHLIGHTS_MAX tiles,
 * each an icon from a fixed list, a title and an optional line, written by
 * the seller (never invented). Hidden when empty. Pure.
 */

export const HIGHLIGHTS_MAX = 4;
export const HIGHLIGHT_TITLE_MAX = 30;
export const HIGHLIGHT_TEXT_MAX = 60;

export const HIGHLIGHT_ICONS = [
  "truck",
  "shield",
  "returns",
  "chat",
  "clock",
  "pin",
  "tag",
  "sparkle",
  "heart",
  "gift",
  "star",
  "ruler",
] as const;
export type HighlightIcon = (typeof HIGHLIGHT_ICONS)[number];
export const highlightIconValidator = v.union(
  v.literal("truck"),
  v.literal("shield"),
  v.literal("returns"),
  v.literal("chat"),
  v.literal("clock"),
  v.literal("pin"),
  v.literal("tag"),
  v.literal("sparkle"),
  v.literal("heart"),
  v.literal("gift"),
  v.literal("star"),
  v.literal("ruler"),
);

export const highlightValidator = v.object({
  icon: highlightIconValidator,
  title: v.string(),
  text: v.optional(v.string()),
});
export type Highlight = Infer<typeof highlightValidator>;

export const highlightsFacetValidator = v.array(highlightValidator);
export type HighlightsFacet = Infer<typeof highlightsFacetValidator>;

/**
 * Checks the tiles: a title of 1–HIGHLIGHT_TITLE_MAX chars, an optional
 * line, at most HIGHLIGHTS_MAX tiles. Null = a value out of range.
 */
export function cleanHighlights(highlights: HighlightsFacet): HighlightsFacet | null {
  if (highlights.length > HIGHLIGHTS_MAX) return null;
  const cleaned: HighlightsFacet = [];
  for (const item of highlights) {
    const title = cleanLine(item.title);
    if (title.length === 0 || title.length > HIGHLIGHT_TITLE_MAX) return null;
    const text = item.text === undefined ? "" : cleanLine(item.text);
    if (text.length > HIGHLIGHT_TEXT_MAX) return null;
    cleaned.push({ icon: item.icon, title, ...(text ? { text } : {}) });
  }
  return cleaned;
}

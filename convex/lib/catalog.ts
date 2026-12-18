import { v, type Infer } from "convex/values";

/**
 * Catalogue constants shared by the server and the UI (CLAUDE.md "Shared
 * validation"). Labels are translated in `messages/*.json` under
 * `Categories.<key>` / `Languages.<key>`.
 */

export const CATEGORY_KEYS = [
  "clothes",
  "shoes",
  "bags",
  "underwear",
  "accessories",
  "phones",
  "computers",
  "audio",
  "cameras",
  "tv",
  "home",
  "beauty",
  "jewelry",
  "furniture",
  "appliances",
  "kids",
  "sports",
  "food",
  "books",
  "other",
] as const;

export const categoryValidator = v.union(
  v.literal("clothes"),
  v.literal("shoes"),
  v.literal("bags"),
  v.literal("underwear"),
  v.literal("accessories"),
  v.literal("phones"),
  v.literal("computers"),
  v.literal("audio"),
  v.literal("cameras"),
  v.literal("tv"),
  v.literal("home"),
  v.literal("beauty"),
  v.literal("jewelry"),
  v.literal("furniture"),
  v.literal("appliances"),
  v.literal("kids"),
  v.literal("sports"),
  v.literal("food"),
  v.literal("books"),
  v.literal("other"),
);
export type Category = Infer<typeof categoryValidator>;

/** How the category picker groups the keys (each key in exactly one group). Headings: `Categories.groups.<key>`. */
export const CATEGORY_GROUPS: readonly { key: "fashion" | "electronics" | "home" | "more"; categories: readonly Category[] }[] = [
  { key: "fashion", categories: ["clothes", "shoes", "bags", "underwear", "accessories", "jewelry"] },
  { key: "electronics", categories: ["phones", "computers", "audio", "cameras", "tv", "appliances"] },
  { key: "home", categories: ["home", "furniture", "kids", "beauty"] },
  { key: "more", categories: ["sports", "food", "books", "other"] },
];

/** A product's condition (optional; shown as a small badge, a shop filter). Labels: `Conditions.<key>`. */
export const CONDITION_KEYS = ["new", "thrift"] as const;
export const conditionValidator = v.union(v.literal("new"), v.literal("thrift"));
export type Condition = Infer<typeof conditionValidator>;

/** Who a product is for (optional; a shop filter). Labels: `Audiences.<key>`. */
export const AUDIENCE_KEYS = ["women", "men", "kids"] as const;
export const audienceValidator = v.union(v.literal("women"), v.literal("men"), v.literal("kids"));
export type Audience = Infer<typeof audienceValidator>;

export const LANGUAGES = ["en", "fr"] as const;
export const languageValidator = v.union(v.literal("en"), v.literal("fr"));
export type Language = Infer<typeof languageValidator>;

export function isLanguage(value: unknown): value is Language {
  return value === "en" || value === "fr";
}

export const LIMITS = {
  passwordMin: 8,
  shopNameMin: 2,
  shopNameMax: 60,
  shopDescriptionMax: 300,
  cityMax: 60,
  productNameMin: 2,
  productNameMax: 80,
  productDescriptionMax: 1000,
  minImages: 1,
  maxImages: 6,
  maxTags: 20,
  tagMax: 20,
  maxProducts: 200,
} as const;

/** Trims, drops empties and case-insensitive duplicates (keeps first spelling). */
export function cleanTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim().replace(/\s+/g, " ");
    const key = tag.toLowerCase();
    if (tag === "" || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  return out;
}

/** "tooMany" | "tooLong" | null, for already-cleaned tags. */
export function tagsProblem(tags: readonly string[]): "tooMany" | "tooLong" | null {
  if (tags.length > LIMITS.maxTags) return "tooMany";
  if (tags.some((tag) => tag.length > LIMITS.tagMax)) return "tooLong";
  return null;
}

/** Colours (and sizes) shown on a product card; the rest is "+N". */
export const CARD_TAGS_MAX = 4;

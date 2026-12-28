import { v, type Infer, type Validator, type VLiteral } from "convex/values";

/**
 * Catalogue constants shared by the server and the UI (CLAUDE.md "Shared
 * validation"). Labels are translated in `messages/*.json` under
 * `Categories.<key>` / `Languages.<key>`.
 */

/**
 * THE category list (CLAUDE.md "Categories"): one fixed table every part of
 * the app reads — product form, schema, filters, Look sections, templates,
 * product codes. Order here is the display order everywhere (groups, then
 * the order inside a group). Keys are stable ids: never rename or remove one
 * in use. Names: `Categories.<key>` / headings `Categories.groups.<group>`.
 * `hasSizes` only sets the default of the product form's "Doesn't apply"
 * switch for sizes; `codePrefix` feeds `suggestProductCode`.
 */
export const CATEGORY_GROUP_KEYS = ["fashion", "electronics", "beauty", "home", "others"] as const;
export type CategoryGroupKey = (typeof CATEGORY_GROUP_KEYS)[number];

export const CATEGORIES = [
  { key: "clothes", group: "fashion", hasSizes: true, codePrefix: "CLO" },
  { key: "shoes", group: "fashion", hasSizes: true, codePrefix: "SHO" },
  { key: "bags", group: "fashion", hasSizes: false, codePrefix: "BAG" },
  { key: "underwear", group: "fashion", hasSizes: true, codePrefix: "UND" },
  { key: "accessories", group: "fashion", hasSizes: false, codePrefix: "ACC" },
  { key: "jewelry", group: "fashion", hasSizes: false, codePrefix: "JEW" },
  { key: "traditional", group: "fashion", hasSizes: true, codePrefix: "TRA" },
  { key: "fabrics", group: "fashion", hasSizes: false, codePrefix: "FAB" },
  { key: "sportswear", group: "fashion", hasSizes: true, codePrefix: "SPW" },
  { key: "phones", group: "electronics", hasSizes: false, codePrefix: "PHO" },
  { key: "phoneAccessories", group: "electronics", hasSizes: false, codePrefix: "PAC" },
  { key: "computers", group: "electronics", hasSizes: false, codePrefix: "COM" },
  { key: "audio", group: "electronics", hasSizes: false, codePrefix: "AUD" },
  { key: "cameras", group: "electronics", hasSizes: false, codePrefix: "CAM" },
  { key: "tv", group: "electronics", hasSizes: false, codePrefix: "TVG" },
  { key: "appliances", group: "electronics", hasSizes: false, codePrefix: "APP" },
  { key: "power", group: "electronics", hasSizes: false, codePrefix: "PWR" },
  { key: "beauty", group: "beauty", hasSizes: false, codePrefix: "BEA" },
  { key: "skincare", group: "beauty", hasSizes: false, codePrefix: "SKN" },
  { key: "hair", group: "beauty", hasSizes: false, codePrefix: "HAI" },
  { key: "wigs", group: "beauty", hasSizes: false, codePrefix: "WIG" },
  { key: "fragrance", group: "beauty", hasSizes: false, codePrefix: "FRA" },
  { key: "bodycare", group: "beauty", hasSizes: false, codePrefix: "BOD" },
  { key: "home", group: "home", hasSizes: false, codePrefix: "HOM" },
  { key: "furniture", group: "home", hasSizes: false, codePrefix: "FUR" },
  { key: "bedding", group: "home", hasSizes: false, codePrefix: "BED" },
  { key: "lighting", group: "home", hasSizes: false, codePrefix: "LIT" },
  { key: "kids", group: "others", hasSizes: true, codePrefix: "KID" },
  { key: "sports", group: "others", hasSizes: false, codePrefix: "SPO" },
  { key: "food", group: "others", hasSizes: false, codePrefix: "FOO" },
  { key: "books", group: "others", hasSizes: false, codePrefix: "BOO" },
  { key: "toys", group: "others", hasSizes: false, codePrefix: "TOY" },
  { key: "health", group: "others", hasSizes: false, codePrefix: "HLT" },
  { key: "pets", group: "others", hasSizes: false, codePrefix: "PET" },
  { key: "other", group: "others", hasSizes: false, codePrefix: "OTH" },
] as const satisfies readonly { key: string; group: CategoryGroupKey; hasSizes: boolean; codePrefix: string }[];

export type Category = (typeof CATEGORIES)[number]["key"];
export const CATEGORY_KEYS = CATEGORIES.map((c) => c.key) as readonly Category[] as readonly [Category, ...Category[]];

export const categoryValidator = v.union(
  ...(CATEGORY_KEYS.map((key) => v.literal(key)) as unknown as [VLiteral<Category>, VLiteral<Category>, ...VLiteral<Category>[]]),
) as unknown as Validator<Category, "required", never>;

/** How the category picker groups the keys (each key in exactly one group). Headings: `Categories.groups.<key>`. */
export const CATEGORY_GROUPS: readonly { key: CategoryGroupKey; categories: readonly Category[] }[] = CATEGORY_GROUP_KEYS.map((key) => ({
  key,
  categories: CATEGORIES.filter((c) => c.group === key).map((c) => c.key),
}));

export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && (CATEGORY_KEYS as readonly string[]).includes(value);
}

/** Whether sizes usually apply to a category (default of the "Doesn't apply" switch). */
export function categoryHasSizes(category: Category): boolean {
  return CATEGORIES.find((c) => c.key === category)?.hasSizes ?? false;
}

/** The categories with at least one product, in the central list's order. */
export function usedCategoriesOf(products: readonly { category: Category }[]): Category[] {
  const used = new Set(products.map((p) => p.category));
  return CATEGORY_KEYS.filter((key) => used.has(key));
}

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

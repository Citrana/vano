import { v, type Infer } from "convex/values";
import { CATEGORY_KEYS, categoryValidator, type Category } from "../catalog";

/**
 * The shop page's sections and product layout (CLAUDE.md "Shop looks"):
 * an optional `sections` facet of the look. Pure; the editor, the public
 * page, the preview, the demo and `shopLooks.publish` use the same rules.
 *
 * A missing facet = `DEFAULT_SECTIONS` (today's page: every product in a
 * 2-column grid, plus the About and contact block). Free publishes only
 * that (`isFreeSections`, the About switch is free); the rest needs the
 * `featuredSections` plan feature. On a downgrade the page shows
 * `freeSectionsOf(saved)`; the saved choice is kept.
 */

export const SECTION_IDS = ["sale", "newArrivals", "featured", "backInStock", "category", "all", "promoTiles", "spotlight", "categoryTiles", "banners", "productColumns", "productTabs"] as const;
export type SectionId = (typeof SECTION_IDS)[number];
/**
 * Sections only some templates draw (CLAUDE.md "Shop templates"): a
 * template lists them in its declaration (`sectionIds`). They hold no
 * product list of their own (`buildShopSections` skips them; the template
 * draws them), and stay stored, hidden, while another template is used.
 */
export const TEMPLATE_SECTION_IDS = ["promoTiles", "spotlight", "categoryTiles", "banners", "productColumns", "productTabs"] as const satisfies readonly SectionId[];
export type TemplateSectionId = (typeof TEMPLATE_SECTION_IDS)[number];
export const isTemplateSectionId = (id: SectionId): id is TemplateSectionId => (TEMPLATE_SECTION_IDS as readonly SectionId[]).includes(id);
/** Sections that appear once (category sections appear once per category). */
export const BUILT_IN_SECTIONS = ["sale", "newArrivals", "featured", "backInStock", "all"] as const satisfies readonly SectionId[];

export const sectionIdValidator = v.union(
  v.literal("sale"),
  v.literal("newArrivals"),
  v.literal("featured"),
  v.literal("backInStock"),
  v.literal("category"),
  v.literal("all"),
  v.literal("promoTiles"),
  v.literal("spotlight"),
  v.literal("categoryTiles"),
  v.literal("banners"),
  v.literal("productColumns"),
  v.literal("productTabs"),
);

export const sectionEntryValidator = v.object({
  id: sectionIdValidator,
  on: v.boolean(),
  /** Only (and always) for `id: "category"`. */
  category: v.optional(categoryValidator),
});
export type SectionEntry = Infer<typeof sectionEntryValidator>;

export const PRODUCT_LAYOUTS = ["grid2", "grid3", "large"] as const;
export const productLayoutValidator = v.union(v.literal("grid2"), v.literal("grid3"), v.literal("large"));
export type ProductLayout = Infer<typeof productLayoutValidator>;
export const FREE_LAYOUT: ProductLayout = "grid2";

/**
 * The shop's customer filters (`filterAccess` in `filters.ts`): "auto"
 * (full filters from FULL_FILTERS_MIN_PRODUCTS products, else sort and
 * Sale), "on" (always) or "off" (no filter row). Free on every plan.
 */
export const FILTER_MODES = ["auto", "on", "off"] as const;
export const filterModeValidator = v.union(v.literal("auto"), v.literal("on"), v.literal("off"));
export type FilterMode = Infer<typeof filterModeValidator>;

export const sectionsFacetValidator = v.object({
  /** The page's sections, top to bottom. */
  order: v.array(sectionEntryValidator),
  layout: productLayoutValidator,
  /** Show the About and contact block (its filled parts, from Shop settings). */
  about: v.boolean(),
  /** The customer filters; missing = "auto". */
  filters: v.optional(filterModeValidator),
});
export type SectionsFacet = Infer<typeof sectionsFacetValidator>;

/** How many products "New arrivals" shows: the newest visible ones. */
export const NEW_ARRIVALS_COUNT = 8;
/** At most this many products in a section: few enough to read as a highlight. */
export const SECTION_MAX_PRODUCTS = 12;
const MAX_ENTRIES = BUILT_IN_SECTIONS.length + TEMPLATE_SECTION_IDS.length + CATEGORY_KEYS.length;

export const DEFAULT_SECTIONS: SectionsFacet = {
  order: [
    { id: "sale", on: false },
    { id: "newArrivals", on: false },
    { id: "featured", on: false },
    { id: "backInStock", on: false },
    { id: "all", on: true },
  ],
  layout: FREE_LAYOUT,
  about: true,
};

/** One key per entry: the id, or `category:<key>`. */
export function sectionKey(entry: Pick<SectionEntry, "id" | "category">): string {
  return entry.id === "category" ? `category:${entry.category}` : entry.id;
}

/**
 * Value checks: a category entry names a category, others don't; no
 * duplicates; "All products" is always in the list (appended, on, when
 * missing) so a shop can always show everything. Null = refused.
 */
export function cleanSections(facet: SectionsFacet): SectionsFacet | null {
  if (facet.order.length > MAX_ENTRIES) return null;
  const seen = new Set<string>();
  const order: SectionEntry[] = [];
  for (const entry of facet.order) {
    if ((entry.id === "category") !== (entry.category !== undefined)) return null;
    const key = sectionKey(entry);
    if (seen.has(key)) return null;
    seen.add(key);
    order.push(entry.id === "category" ? { id: "category", on: entry.on, category: entry.category } : { id: entry.id, on: entry.on });
  }
  if (!seen.has("all")) order.push({ id: "all", on: true });
  const clean: SectionsFacet = { order, layout: facet.layout, about: facet.about };
  if (facet.filters !== undefined && facet.filters !== "auto") clean.filters = facet.filters;
  return clean;
}

/** The sections a page uses: the facet, else the default. */
export function sectionsOf(facet: SectionsFacet | undefined): SectionsFacet {
  return facet ?? DEFAULT_SECTIONS;
}

/**
 * The editor's rows: the saved order, then any built-in section it
 * doesn't list yet (off), so every option can be switched on. `extra` are
 * the template-only sections the current template draws
 * (`TemplateDeclaration.sectionIds`); other template-only entries are left
 * out of the rows (kept in storage by `withHiddenRows`).
 */
export function sectionRows(facet: SectionsFacet, extra: readonly TemplateSectionId[] = []): SectionEntry[] {
  const shown = facet.order.filter((e) => !isTemplateSectionId(e.id) || extra.includes(e.id));
  const listed = new Set(shown.map(sectionKey));
  const missing = [...BUILT_IN_SECTIONS, ...extra].filter((id) => !listed.has(id));
  return [...shown, ...missing.map((id) => ({ id, on: false }))];
}

/** The rows the editor wrote, plus the saved template-only entries it didn't show (another template's), so nothing is lost. */
export function withHiddenRows(rows: readonly SectionEntry[], base: SectionsFacet, extra: readonly TemplateSectionId[] = []): SectionEntry[] {
  return [...rows, ...base.order.filter((e) => isTemplateSectionId(e.id) && !extra.includes(e.id))];
}

/** What Free publishes: every product in 2 columns. The About switch and the filters setting are free. */
export function isFreeSections(facet: SectionsFacet | undefined): boolean {
  if (!facet) return true;
  return facet.layout === FREE_LAYOUT && facet.order.every((entry) => !entry.on || entry.id === "all");
}

/** What a Free shop shows for its saved sections: the default, with its About and filters choices. */
export function freeSectionsOf(facet: SectionsFacet): SectionsFacet {
  const free: SectionsFacet = { ...DEFAULT_SECTIONS, about: facet.about };
  if (facet.filters !== undefined) free.filters = facet.filters;
  return free;
}

/** What a product needs for the section rules (public cards and previews). */
export type SectionProduct = {
  category: Category;
  soldOut: boolean;
  sale?: unknown;
  featured?: boolean;
  backInStock?: boolean;
};

export type BuiltSection<P> = {
  key: string;
  id: SectionId;
  category?: Category;
  products: P[];
};

function sectionProducts<P extends SectionProduct>(entry: SectionEntry, products: readonly P[]): P[] {
  switch (entry.id) {
    case "promoTiles":
    case "spotlight":
    case "categoryTiles":
    case "banners":
    case "productColumns":
    case "productTabs":
      // Drawn by the template from its own data (TEMPLATE_SECTION_IDS).
      return [];
    case "all":
      return [...products];
    case "sale":
      return products.filter((p) => p.sale).slice(0, SECTION_MAX_PRODUCTS);
    case "newArrivals":
      return products.slice(0, NEW_ARRIVALS_COUNT);
    case "featured":
      return products.filter((p) => p.featured).slice(0, SECTION_MAX_PRODUCTS);
    case "backInStock":
      return products.filter((p) => p.backInStock && !p.soldOut).slice(0, SECTION_MAX_PRODUCTS);
    case "category":
      return products.filter((p) => p.category === entry.category);
  }
}

const sameIds = <P>(a: readonly P[], b: readonly P[]) => a.length === b.length && a.every((p, i) => p === b[i]);

/**
 * The page's sections, in order, each with its products (`products` is
 * the visible list, newest first). Never shows a section that is off or
 * empty (the Sale section is empty unless a sale is live), nor one that
 * would only repeat the whole "All products" list shown below or above.
 * If nothing is left while the shop has products, "All products" shows.
 */
export function buildShopSections<P extends SectionProduct>(facet: SectionsFacet, products: readonly P[]): BuiltSection<P>[] {
  const all = facet.order.find((e) => e.id === "all")?.on ? products : null;
  const built: BuiltSection<P>[] = [];
  for (const entry of facet.order) {
    if (!entry.on || isTemplateSectionId(entry.id)) continue;
    const items = sectionProducts(entry, products);
    if (items.length === 0) continue;
    if (entry.id !== "all" && all && sameIds(items, all)) continue;
    built.push({ key: sectionKey(entry), id: entry.id, category: entry.category, products: items });
  }
  if (built.length === 0 && products.length > 0) built.push({ key: "all", id: "all", products: [...products] });
  return built;
}

/** Whether the page shows this section (e.g. the Sale section, which then carries the countdown). */
export function showsSection<P extends SectionProduct>(facet: SectionsFacet, products: readonly P[], id: SectionId): boolean {
  return buildShopSections(facet, products).some((s) => s.id === id);
}

/** A product shows a "New" badge for this many days after it was added. */
export const NEW_BADGE_DAYS = 14;

/**
 * Whether a product is new at `now` (the "New" badge). Pure; the public
 * page computes it on the server (Convex queries never read the clock).
 */
export function isNewProduct(createdAt: number, now: number): boolean {
  return now - createdAt >= 0 && now - createdAt < NEW_BADGE_DAYS * 86_400_000;
}

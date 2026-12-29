import { v, type Infer } from "convex/values";
import type { Hex } from "../looks/color";
import { DEFAULT_SECTIONS, type ProductLayout, type SectionsFacet, type TemplateSectionId } from "../looks/sections";

/**
 * Shop templates (CLAUDE.md "Shop templates", docs/shop-templates.md). A
 * template decides the LAYOUT and DESIGN of the public shop page and
 * product page; the look (colours, banner, sections…) is its content and
 * every Shopvano feature works in every template through shared blocks.
 *
 * This file is the one list of template ids and each template's
 * DECLARATION: what it supports and which editor options it shows. Pure
 * data, shared by the server (publish, plan rules) and the client (the
 * editor, the picker, the registry of components in
 * `src/features/shop-templates/registry.tsx`).
 *
 * A look without `template` uses `classic` (today's page), so existing
 * shops never change. Switching template never deletes data: settings the
 * template doesn't use are kept and come back when the seller switches back.
 */

export const TEMPLATE_IDS = ["classic", "metro", "aura", "ember", "volt"] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];
export const templateIdValidator = v.union(v.literal("classic"), v.literal("metro"), v.literal("aura"), v.literal("ember"), v.literal("volt"));
export type TemplateIdValue = Infer<typeof templateIdValidator>;

/** Brand-like names for server-written texts (emails, activity); the app uses `ShopTemplates.names`. */
export const TEMPLATE_NAMES: Record<TemplateId, string> = { classic: "Classic", metro: "Metro", aura: "Aura", ember: "Ember", volt: "Volt" };

/** The template every plan has (Free); the others need the `allTemplates` plan feature. */
export const FREE_TEMPLATE: TemplateId = "classic";

/**
 * Editor sections a template can show (`LOOK_SECTIONS` keys in
 * `src/features/shop-looks/editor/sections.tsx`). "templates" (the picker)
 * and "announcement" (a link to the Offers page) show for every template.
 */
export const EDITOR_OPTIONS = [
  "looks",
  "colors",
  "buttons",
  "banner",
  "slides",
  "heroCards",
  "highlights",
  "profile",
  "events",
  "sections",
  "spotlight",
  "promoBanners",
] as const;
export type EditorOption = (typeof EDITOR_OPTIONS)[number];

/** The groups of home cards a template draws in its "Home cards" panel (`PROMO_BANNER_SLOTS`). */
export type HomeCardGroup = "tiles" | "mosaic" | "pair";

export const TEMPLATE_PAGE_IDS = ["shop", "about", "contact", "bundles"] as const;
export type TemplatePage = (typeof TEMPLATE_PAGE_IDS)[number];

export type TemplateDeclaration = {
  id: TemplateId;
  /**
   * How the shop's one image (`shops.logoId`) is shown: "avatar" = the
   * profile photo with the look's shape, border, size and decorations;
   * "logo" = the image uncropped, no frame, sized by the template
   * (initials / the name when there's none).
   */
  profile: "avatar" | "logo";
  /**
   * "banner" = the look's banner; "slider" = up to `maxSlides` slides, falling
   * back to the banner; "cards" = one large and two small hero cards the seller
   * fills (all three to publish), the banner until then.
   */
  hero: "banner" | "slider" | "cards";
  maxSlides: number;
  /** The trust strip under the hero (`highlights` facet). */
  highlights: boolean;
  /** "full" = accent + background; "accent" = accent only (the template keeps its background). */
  colors: "full" | "accent";
  /**
   * The template's own palette and button style, used instead of the
   * look's preset (null = the preset's, as Classic). Contrast checks use the
   * resolved colours either way.
   */
  base: null | { accent: Hex; background: Hex; card: Hex; radius: string; buttonShape: "rounded" | "pill" | "square" };
  /** Product layouts the seller can pick; empty = the template's own grid (layout option hidden). */
  layouts: readonly ProductLayout[];
  /** The editor options this template shows. */
  editable: readonly EditorOption[];
  /** The sections a seller starts from when picking this template without sections of their own. */
  defaultSections: SectionsFacet;
  /**
   * Template-only sections it draws (`TEMPLATE_SECTION_IDS`: promo tiles,
   * spotlight), ordered and switched with the others in the Sections tab.
   */
  sectionIds: readonly TemplateSectionId[];
  /**
   * Pages it has besides the home and product pages (its menu). A template
   * without one sends that address to the shop's home.
   */
  pages: readonly TemplatePage[];
  /** The "Home cards" groups it draws (needs `promoBanners` in `editable`). */
  homeCards?: readonly HomeCardGroup[];
  /** Its cards show the start of the description (the public product list carries it only then). */
  cardSummary?: boolean;
};

export const TEMPLATES: Record<TemplateId, TemplateDeclaration> = {
  classic: {
    id: "classic",
    profile: "avatar",
    hero: "banner",
    maxSlides: 0,
    highlights: false,
    colors: "full",
    base: null,
    layouts: ["grid2", "grid3", "large"],
    editable: ["looks", "colors", "buttons", "banner", "profile", "events", "sections"],
    defaultSections: DEFAULT_SECTIONS,
    sectionIds: [],
    pages: ["bundles"],
  },
  metro: {
    id: "metro",
    profile: "logo",
    hero: "slider",
    maxSlides: 3,
    highlights: true,
    colors: "accent",
    base: { accent: "#262626", background: "#ffffff", card: "#ffffff", radius: "0.75rem", buttonShape: "square" },
    layouts: [],
    // "buttons" shows only the order wording (the template keeps its own button style).
    editable: ["colors", "buttons", "banner", "slides", "highlights", "profile", "events", "sections", "spotlight"],
    // The original home page's order: promo tiles, New Arrivals, Featured
    // (its "bestsellers"), the spotlight band, Special Offers; then every product.
    defaultSections: {
      order: [
        { id: "promoTiles", on: true },
        { id: "newArrivals", on: true },
        { id: "featured", on: true },
        { id: "spotlight", on: true },
        { id: "sale", on: true },
        { id: "backInStock", on: false },
        { id: "all", on: true },
      ],
      layout: "grid2",
      about: true,
    },
    sectionIds: ["promoTiles", "spotlight"],
    pages: ["shop", "about", "contact", "bundles"],
  },
  aura: {
    id: "aura",
    profile: "logo",
    hero: "cards",
    maxSlides: 0,
    highlights: true,
    colors: "accent",
    // The original's indigo, one step darker so white text on it reads (4.5:1).
    base: { accent: "#4f46e5", background: "#ffffff", card: "#ffffff", radius: "0.5rem", buttonShape: "rounded" },
    layouts: [],
    // "buttons" shows only the order wording (the template keeps its own button style).
    editable: ["colors", "buttons", "banner", "heroCards", "highlights", "profile", "events", "sections"],
    // The original's order: latest, then its second shelf (Featured here, no
    // sales ranking exists), then offers and back in stock when there are any.
    defaultSections: {
      order: [
        { id: "newArrivals", on: true },
        { id: "featured", on: true },
        { id: "sale", on: true },
        { id: "backInStock", on: true },
        { id: "all", on: true },
      ],
      layout: "grid2",
      about: true,
    },
    sectionIds: [],
    pages: ["shop", "about", "contact", "bundles"],
  },
  ember: {
    id: "ember",
    profile: "logo",
    hero: "slider",
    maxSlides: 3,
    highlights: false,
    colors: "accent",
    // The original's orange-red (#ff4500), one step darker so white text on it reads (4.5:1).
    base: { accent: "#d33a00", background: "#ffffff", card: "#ffffff", radius: "0.3125rem", buttonShape: "rounded" },
    layouts: [],
    // "buttons" shows only the order wording (the template keeps its own button style).
    editable: ["colors", "buttons", "banner", "slides", "promoBanners", "profile", "events", "sections"],
    // The original home page's order: category tiles, the two banners with two
    // products, Recent Products, the tabbed shelf (Featured: no sales ranking
    // exists), the product columns; offers and the seller's categories between.
    defaultSections: {
      order: [
        { id: "categoryTiles", on: true },
        { id: "banners", on: true },
        { id: "newArrivals", on: true },
        { id: "featured", on: true },
        { id: "sale", on: true },
        { id: "backInStock", on: false },
        { id: "productColumns", on: true },
        { id: "all", on: true },
      ],
      layout: "grid2",
      about: true,
    },
    sectionIds: ["categoryTiles", "banners", "productColumns"],
    pages: ["shop", "about", "contact", "bundles"],
    cardSummary: true,
    homeCards: ["tiles", "mosaic"],
  },
  volt: {
    id: "volt",
    profile: "logo",
    hero: "slider",
    maxSlides: 3,
    highlights: true,
    colors: "accent",
    // The original orange (#f28b00) is a touch too light: chips and the logo border need 3:1 on white (the contrast check), so this is the nearest orange that passes. Text on it is derived (ink), since white does not read.
    base: { accent: "#da7d00", background: "#ffffff", card: "#ffffff", radius: "0.625rem", buttonShape: "pill" },
    layouts: [],
    // "buttons" shows only the order wording (the template keeps its own button style).
    // "spotlight" is the card beside the slider.
    editable: ["colors", "buttons", "banner", "slides", "highlights", "spotlight", "promoBanners", "profile", "events", "sections"],
    // The original home page's order: offer cards, the tabbed products, the two
    // banners, the product carousel (New Arrivals), the second shelf (Featured).
    defaultSections: {
      order: [
        { id: "promoTiles", on: true },
        { id: "productTabs", on: true },
        { id: "banners", on: true },
        { id: "newArrivals", on: true },
        { id: "featured", on: true },
        { id: "sale", on: true },
        { id: "backInStock", on: false },
        { id: "all", on: true },
      ],
      layout: "grid2",
      about: true,
    },
    sectionIds: ["promoTiles", "productTabs", "banners"],
    pages: ["shop", "about", "contact", "bundles"],
    homeCards: ["pair"],
  },
};

export function isTemplateId(value: unknown): value is TemplateId {
  return typeof value === "string" && (TEMPLATE_IDS as readonly string[]).includes(value);
}

/** A look's template (missing = Classic, today's page). */
export function templateOf(look: { template?: TemplateId }): TemplateId {
  return look.template ?? FREE_TEMPLATE;
}

export function templateDeclaration(look: { template?: TemplateId }): TemplateDeclaration {
  return TEMPLATES[templateOf(look)];
}

/**
 * Whether a shop may have `template` in its look. Classic is on every plan;
 * the others need `allTemplates`, except the template the shop already has
 * live: a shop keeps what it published when its plan ends (CLAUDE.md "Shop
 * templates"), the plan only gates choosing a different one.
 */
export function canUseTemplate(entitled: boolean, live: TemplateId, template: TemplateId): boolean {
  return template === FREE_TEMPLATE || entitled || template === live;
}

/** Whether publishing this look needs the `allTemplates` plan feature. */
export function needsTemplatePlan(look: { template?: TemplateId }): boolean {
  return templateOf(look) !== FREE_TEMPLATE;
}

/**
 * Where a template lists every product and applies filter links (`?cat=…`,
 * `?sale=1`): its Shop page, else the shop's home.
 */
export function catalogPath(template: TemplateId, slug: string): string {
  return TEMPLATES[template].pages.includes("shop") ? `/${slug}/shop` : `/${slug}`;
}

/** Whether a template shows an editor option. */
export function templateEdits(template: TemplateId, option: EditorOption): boolean {
  return TEMPLATES[template].editable.includes(option);
}

/**
 * The look switched to another template (CLAUDE.md "Shop templates").
 * Nothing is deleted: every saved setting stays, the ones the template
 * doesn't use are simply not shown. A seller who never arranged their
 * sections starts from the template's own (its design is the default);
 * Classic is stored as no template at all.
 */
export function withTemplate<L extends { template?: TemplateId; overrides: { sections?: SectionsFacet } }>(look: L, id: TemplateId): L {
  const next = { ...look, overrides: { ...look.overrides } };
  if (id === FREE_TEMPLATE) delete next.template;
  else next.template = id;
  if (!look.overrides.sections && TEMPLATES[id].defaultSections !== DEFAULT_SECTIONS) {
    next.overrides.sections = TEMPLATES[id].defaultSections;
  }
  return next;
}

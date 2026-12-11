import { bestOn, contrast, isDark, mix, type Hex } from "./color";
import { gradientCss, GRADIENTS, type ArtworkId, type BannerAlign, type BannerHeight } from "./banners";
import { DESIGN_DECORATION, type ButtonDecoration, type ButtonDesign, type OrderLabel } from "./buttonDesigns";
import { EVENT_PALETTES, type EventFontId, type EventPalette, type EventPaletteId, type EventTemplateId } from "./events";
import type { AnnouncementFacet, AnnouncementLink, AnnouncementTone, PromoIcon, PromoStyle } from "./announcement";
import { PRESETS } from "./presets";
import { sectionsOf, type SectionsFacet } from "./sections";
import {
  BORDER_UNITS,
  DEFAULT_PROFILE,
  type ProfileBorderStyle,
  type ProfileColorToken,
  type ProfileCorner,
  type ProfileDecorationId,
  type ProfileFacet,
  type ProfileOverlap,
  type ProfilePosition,
  type ProfileShape,
  type ProfileSize,
} from "./profile";
import type { BannerFacet, ButtonShape, ButtonsFacet, PresetId, StoredLook } from "./validators";
import type { Highlight } from "./highlights";
import type { SlideTarget } from "./slides";
import { HERO_CARD_SLOTS, heroCardsComplete, type HeroCardSlot, type HeroCardsFacet } from "./heroCards";
import { isTileSlot, PROMO_BANNER_SLOTS, type PromoBannerSlot } from "./promoBanners";
import { TEMPLATES, templateOf, type TemplateId } from "../templates/registry";

/**
 * Turns a stored look into what the page applies (CLAUDE.md "Shop looks"):
 * semantic CSS variables (the same tokens the old `[data-shop-theme]`
 * blocks re-mapped), the button style and a banner descriptor. Pure; the
 * same everywhere (public pages, editor preview, marketing, admin).
 *
 * Text colours are derived, never picked: the foreground is ink or cream,
 * whichever contrasts more with the background, and muted text is mixed
 * toward it until it reaches 4.5:1 on every surface.
 */

export const INK: Hex = "#1a1412";
export const CREAM: Hex = "#fff8f3";
export const WHITE: Hex = "#ffffff";

export const BUTTON_RADIUS: Record<ButtonShape, string> = {
  rounded: "0.625rem",
  pill: "9999px",
  square: "0.25rem",
};

export type ResolvedColors = {
  background: Hex;
  foreground: Hex;
  card: Hex;
  muted: Hex;
  mutedForeground: Hex;
  border: Hex;
  input: Hex;
  primary: Hex;
  primaryForeground: Hex;
  /** Selected chips and badges (bold fill). */
  chip: Hex;
  chipForeground: Hex;
  /** Soft fill: a tint of the chip colour with readable chip-coloured text. */
  chipSoft: Hex;
  chipSoftForeground: Hex;
  /** Prices: the accent when it's readable as text, else the foreground. */
  price: Hex;
};

export type ResolvedBannerText = { value: string; align: BannerAlign };

/** `Img` is the storage id on the server and a URL once public. */
export type ResolvedBanner<Img> =
  | { kind: "none" }
  | { kind: "photo"; image: Img; focusX: number; focusY: number; zoom: number; height: BannerHeight; text: ResolvedBannerText | null }
  | { kind: "gradient"; css: string; textColor: Hex; height: BannerHeight; text: ResolvedBannerText | null }
  | { kind: "artwork"; artworkId: ArtworkId; height: BannerHeight; text: ResolvedBannerText | null }
  | ResolvedEventBanner;

/** An event & promo banner, ready to draw (palette colours included). */
export type ResolvedEventBanner = {
  kind: "event";
  template: EventTemplateId;
  paletteId: EventPaletteId;
  palette: EventPalette;
  font: EventFontId;
  headline: string;
  subline: string | null;
  stickers: readonly string[];
  height: BannerHeight;
  /** Links to the shop's sale items while a sale runs (`promo.link`). */
  link?: "sale";
};

/** The buttons facet with every default filled in. */
export type ResolvedButtons = Pick<ButtonsFacet, "shape" | "fill" | "weight"> & {
  design: ButtonDesign;
  /** The icon shown (the seller's pick, else the design's own). */
  decoration: ButtonDecoration;
  label: OrderLabel;
};

export function resolveButtons(buttons: ButtonsFacet): ResolvedButtons {
  const design = buttons.design ?? "classic";
  return {
    shape: buttons.shape,
    fill: buttons.fill,
    weight: buttons.weight,
    design,
    decoration: buttons.decoration ?? DESIGN_DECORATION[design],
    label: buttons.label ?? "order",
  };
}

/**
 * The Glow design's gradient for a colour and its label: the colour on
 * top, then a tone that moves away from the label (darker under white
 * text, lighter under ink), so the label only gains contrast. The shine is
 * a thin highlight at the top edge (CSS), never behind the text.
 * `contrast.ts` checks the label on both stops.
 */
export function glowStops(color: Hex, label: Hex): [Hex, Hex] {
  const deeper = label === WHITE ? mix(color, "#000000", 0.16) : mix(color, WHITE, 0.22);
  return [color, deeper];
}

/** The profile photo, ready to draw (profile.ts; drawn by `ProfileAvatar`). */
export type ResolvedProfile = {
  shape: ProfileShape;
  size: ProfileSize;
  position: ProfilePosition;
  overlap: ProfileOverlap;
  corner: ProfileCorner;
  /**
   * Null = no border. `units` = band width in photo-box units (0–100).
   * `token` = a shop colour (drawn with its CSS variable, so it follows the
   * look scope); `color` is its value here, for the contrast check.
   */
  border: { units: number; style: ProfileBorderStyle; color: Hex; token: ProfileColorToken | null } | null;
  decoration: ProfileDecorationId | null;
  /** The ring between the photo and the banner (the page background). */
  halo: Hex;
  /** No photo: the shop's first letter on the chip colour (contrast-safe pair). */
  initialBg: Hex;
  initialFg: Hex;
};

/**
 * The Promo bar, ready to draw (announcement.ts). `background` is the
 * fill (the page background for "outline"), `foreground` the text,
 * `border` the outline, `gradientTo` the gradient's second stop. Every
 * pair the bar draws is checked by `lookProblems`.
 */
export type ResolvedAnnouncement = {
  text: string;
  link: AnnouncementLink | null;
  tone: AnnouncementTone;
  /** The seller picked the colours (not a shop colour tone). */
  custom: boolean;
  style: PromoStyle;
  icon: PromoIcon;
  title: string | null;
  countdown: boolean;
  closable: boolean;
  background: Hex;
  foreground: Hex;
  border: Hex | null;
  gradientTo: Hex | null;
};

/** A hero slide, ready to draw (slides.ts). `Img` is the storage id on the server, a URL once public. */
export type ResolvedSlide<Img> = {
  image: Img;
  focusX: number;
  focusY: number;
  tag: string | null;
  title: string | null;
  subtitle: string | null;
  button: { target: SlideTarget; label: string | null } | null;
};

/** A hero card, ready to draw (heroCards.ts). `Img` as in `ResolvedSlide`. */
export type ResolvedHeroCard<Img> = {
  slot: HeroCardSlot;
  image: Img;
  title: string;
  badge: string | null;
  buttonLabel: string | null;
  target: SlideTarget;
};

/** A home card, ready to draw (promoBanners.ts). `Img` as in `ResolvedSlide`; a tile may leave the photo and link automatic. */
export type ResolvedPromoBanner<Img> = {
  slot: PromoBannerSlot;
  image: Img | null;
  focusX: number;
  focusY: number;
  title: string | null;
  target: SlideTarget | null;
};

export type ResolvedLook<Img> = {
  /** The page's template (CLAUDE.md "Shop templates"); "classic" = today's page. */
  template: TemplateId;
  /** Hero slides, only for a template with a slider (at most its `maxSlides`); else empty. */
  slides: ResolvedSlide<Img>[];
  /** The three hero cards, only for a template that has them and once all are filled; else empty. */
  heroCards: ResolvedHeroCard<Img>[];
  /** The seller's home cards, only for a template with a `banners` section; else empty. */
  promoBanners: ResolvedPromoBanner<Img>[];
  /** The trust strip, only for a template that has one; else empty. */
  highlights: Highlight[];
  /**
   * The normal banner a live event banner covers, only for a template whose
   * hero is a slider or cards (it needs both, CLAUDE.md "Shop templates"); else null.
   */
  coveredBanner: ResolvedBanner<Img> | null;
  /** The spotlight band's product and title, only for a template that has one; else null. */
  spotlight: { productId: string; title: string | null } | null;
  preset: PresetId;
  dark: boolean;
  colors: ResolvedColors;
  buttons: ResolvedButtons;
  radius: string;
  banner: ResolvedBanner<Img>;
  profile: ResolvedProfile;
  /** The sections, their order and the product layout (default filled in). */
  sections: SectionsFacet;
  /** Null = no announcement bar (none, or not live / not in the plan: `shownLook`). */
  announcement: ResolvedAnnouncement | null;
};

/**
 * The gradient's second stop: the fill moved away from the text colour,
 * so the text contrasts at least as much there as on the first stop.
 */
export function promoGradientEnd(background: Hex, foreground: Hex): Hex {
  return isDark(foreground) ? mix(background, WHITE, 0.4) : mix(background, "#000000", 0.28);
}

/**
 * The Promo bar's colours. A tone uses shop colours with the derived text
 * colour; custom colours are the seller's pair. "outline" draws on the
 * page background: the bar colour becomes the border, the text is the
 * page text (tone) or the seller's text colour (custom).
 */
export function resolveAnnouncement(announcement: AnnouncementFacet | undefined, colors: ResolvedColors): ResolvedAnnouncement | null {
  if (!announcement) return null;
  const custom = announcement.colors !== undefined;
  const [fill, text]: [Hex, Hex] = announcement.colors
    ? [announcement.colors.background as Hex, announcement.colors.foreground as Hex]
    : announcement.tone === "accent"
      ? [colors.primary, colors.primaryForeground]
      : announcement.tone === "dark"
        ? [colors.foreground, colors.background]
        : [colors.chipSoft, colors.chipSoftForeground];
  const style = announcement.style ?? "solid";
  const outline = style === "outline";
  return {
    text: announcement.text,
    link: announcement.link ?? null,
    tone: announcement.tone,
    custom,
    style,
    icon: announcement.icon ?? "none",
    title: announcement.title ?? null,
    countdown: announcement.countdown !== false,
    closable: announcement.closable !== false,
    background: outline ? colors.background : fill,
    foreground: outline ? (custom ? text : colors.foreground) : text,
    border: outline ? fill : null,
    gradientTo: style === "gradient" ? promoGradientEnd(fill, text) : null,
  };
}

/** A profile facet with the look's colours applied. Theme border colours follow the look. */
export function resolveProfile(profile: ProfileFacet | undefined, colors: ResolvedColors): ResolvedProfile {
  const p = profile ?? DEFAULT_PROFILE;
  const color: Hex =
    p.borderColor.kind === "custom"
      ? (p.borderColor.hex as Hex)
      : p.borderColor.token === "accent"
        ? colors.primary
        : p.borderColor.token === "chip"
          ? colors.chip
          : colors.foreground;
  return {
    shape: p.shape,
    size: p.size,
    position: p.position,
    overlap: p.overlap,
    corner: p.corner,
    border:
      p.borderWidth === "none"
        ? null
        : {
            units: BORDER_UNITS[p.borderWidth],
            style: p.borderStyle,
            color,
            token: p.borderColor.kind === "theme" ? p.borderColor.token : null,
          },
    decoration: p.decoration?.id ?? null,
    halo: colors.background,
    initialBg: colors.chip,
    initialFg: colors.chipForeground,
  };
}

/** Mixes `from` toward `to` until it reaches `target` contrast on every surface. */
function readableOn(from: Hex, to: Hex, surfaces: readonly Hex[], target: number): Hex {
  for (let step = 0; step <= 20; step++) {
    const candidate = mix(from, to, step / 20);
    if (surfaces.every((s) => contrast(candidate, s) >= target)) return candidate;
  }
  return to;
}

/**
 * The base a look's colours start from: the preset's, or the template's own
 * palette (`TemplateDeclaration.base`). A template with `colors: "accent"`
 * keeps its background whatever the seller saved for another template.
 */
function colorBase(look: StoredLook): { accent: Hex; background: Hex; card: Hex | undefined; badge: Hex | undefined } {
  const template = TEMPLATES[templateOf(look)];
  const custom = look.overrides.colors;
  if (template.base) {
    return {
      accent: (custom?.accent ?? template.base.accent) as Hex,
      background: (template.colors === "full" ? (custom?.background ?? template.base.background) : template.base.background) as Hex,
      card: template.base.card,
      badge: undefined,
    };
  }
  const preset = PRESETS[look.preset];
  return {
    accent: (custom?.accent ?? preset.colors.accent) as Hex,
    background: (custom?.background ?? preset.colors.background) as Hex,
    card: custom ? undefined : (preset.colors.card as Hex | undefined),
    badge: custom ? undefined : (preset.colors.badge as Hex | undefined),
  };
}

export function resolveColors(look: StoredLook): ResolvedColors {
  const { accent, background, card: baseCard, badge } = colorBase(look);
  const dark = isDark(background);
  const foreground = bestOn(background, [INK, CREAM]);

  const card = baseCard ?? (dark ? mix(background, WHITE, 0.07) : WHITE);
  const muted = mix(background, foreground, dark ? 0.12 : 0.05);
  const border = mix(background, foreground, dark ? 0.18 : 0.12);
  const input = mix(background, foreground, dark ? 0.24 : 0.16);
  const mutedForeground = readableOn(mix(background, foreground, 0.6), foreground, [background, card, muted], 4.5);
  const chip = badge ?? accent;
  const chipSoft = mix(background, chip, dark ? 0.24 : 0.12);

  return {
    background,
    foreground,
    card,
    muted,
    mutedForeground,
    border,
    input,
    primary: accent,
    primaryForeground: bestOn(accent, [WHITE, INK]),
    chip,
    chipForeground: bestOn(chip, [WHITE, INK]),
    chipSoft,
    chipSoftForeground: readableOn(chip, foreground, [chipSoft], 4.5),
    price: contrast(accent, background) >= 4.5 && contrast(accent, card) >= 4.5 ? accent : foreground,
  };
}

/** All three cards, or none: a half-filled hero is never drawn. */
function resolveHeroCards(cards: HeroCardsFacet | undefined): ResolvedHeroCard<string>[] {
  if (!heroCardsComplete(cards)) return [];
  return HERO_CARD_SLOTS.map((slot) => {
    const card = cards![slot]!;
    return {
      slot,
      image: card.imageId!,
      title: card.title!,
      badge: card.badge ?? null,
      buttonLabel: card.buttonLabel ?? null,
      target: card.target,
    };
  });
}

function cleanText(text: { value: string; align: BannerAlign } | undefined): ResolvedBannerText | null {
  return text && text.value.length > 0 ? { value: text.value, align: text.align } : null;
}

/** The normal banner facet, ready to draw. */
function resolveBanner(banner: BannerFacet): ResolvedBanner<string> {
  switch (banner.kind) {
    case "none":
      return { kind: "none" };
    case "photo":
      return {
        kind: "photo",
        image: banner.imageId,
        focusX: banner.focusX,
        focusY: banner.focusY,
        zoom: banner.zoom,
        height: banner.height,
        text: cleanText(banner.text),
      };
    case "gradient":
      return {
        kind: "gradient",
        css: gradientCss(banner.gradientId),
        textColor: GRADIENTS[banner.gradientId].text,
        height: banner.height,
        text: cleanText(banner.text),
      };
    case "artwork":
      return { kind: "artwork", artworkId: banner.artworkId, height: banner.height, text: cleanText(banner.text) };
  }
}

/**
 * A look's event & promo banner (`overrides.promo`) wins over its normal
 * banner. Callers strip the promo (`withoutPromo`) when it isn't live or
 * the plan doesn't show it (store.ts `visibleLook`).
 */
export function resolveLook(look: StoredLook): ResolvedLook<string> {
  const preset = PRESETS[look.preset];
  const colors = resolveColors(look);
  const banner = look.overrides.banner ?? preset.banner;
  const promo = look.overrides.promo;
  const template = TEMPLATES[templateOf(look)];
  let resolvedBanner: ResolvedBanner<string>;
  if (promo) {
    resolvedBanner = {
      kind: "event",
      template: promo.design.template,
      paletteId: promo.design.palette,
      palette: EVENT_PALETTES[promo.design.palette],
      font: promo.design.font,
      headline: promo.design.headline,
      subline: promo.design.subline ?? null,
      stickers: promo.design.stickers,
      height: promo.height,
      link: promo.link,
    };
  } else resolvedBanner = resolveBanner(banner);
  // A template with its own button style keeps only the seller's order wording.
  const buttons = template.base
    ? resolveButtons({
        shape: template.base.buttonShape,
        fill: "solid",
        weight: "bold",
        label: look.overrides.buttons?.label,
      })
    : resolveButtons(look.overrides.buttons ?? preset.buttons);
  return {
    template: template.id,
    slides:
      template.hero === "slider"
        ? (look.overrides.slides ?? []).slice(0, template.maxSlides).map((slide) => ({
            image: slide.imageId,
            focusX: slide.focusX,
            focusY: slide.focusY,
            tag: slide.tag ?? null,
            title: slide.title ?? null,
            subtitle: slide.subtitle ?? null,
            button: slide.button ? { target: slide.button.target, label: slide.button.label ?? null } : null,
          }))
        : [],
    heroCards: template.hero === "cards" ? resolveHeroCards(look.overrides.heroCards) : [],
    promoBanners: template.sectionIds.includes("banners")
      ? PROMO_BANNER_SLOTS.flatMap((slot) => {
          const banner = look.overrides.promoBanners?.[slot];
          return banner
            ? [{ slot, image: (banner.imageId as string | undefined) ?? null, focusX: banner.focusX, focusY: banner.focusY, title: banner.title ?? null, target: banner.target ?? null }]
            : [];
        })
      : [],
    highlights: template.highlights ? (look.overrides.highlights ?? []) : [],
    spotlight:
      template.sectionIds.includes("spotlight") && look.overrides.spotlight
        ? { productId: look.overrides.spotlight.productId, title: look.overrides.spotlight.title ?? null }
        : null,
    preset: look.preset,
    dark: isDark(colors.background),
    colors,
    buttons,
    radius: template.base?.radius ?? preset.radius,
    banner: resolvedBanner,
    coveredBanner: promo && template.hero !== "banner" ? resolveBanner(banner) : null,
    profile: resolveProfile(look.overrides.profile, colors),
    sections: sectionsOf(look.overrides.sections),
    announcement: resolveAnnouncement(look.overrides.announcement, colors),
  };
}

/**
 * Swaps the photo references (storage id → URL): the banner photos, the hero
 * slides, the hero cards and the promo banners. A missing URL hides the banner / drops the slide
 * (or, for cards, the whole card hero).
 */
export function mapBannerImage<A, B>(look: ResolvedLook<A>, toB: (a: A) => B | null): ResolvedLook<B> {
  const slides = look.slides.flatMap((slide) => {
    const image = toB(slide.image);
    return image === null ? [] : [{ ...slide, image }];
  });
  // A missing photo drops the whole hero: cards only show complete.
  const heroCards = look.heroCards.flatMap((card) => {
    const image = toB(card.image);
    return image === null ? [] : [{ ...card, image }];
  });
  // A tile without its photo falls back to an automatic one; other cards need theirs.
  const promoBanners = look.promoBanners.flatMap((banner) => {
    const image = banner.image === null ? null : toB(banner.image);
    return image === null && !isTileSlot(banner.slot) ? [] : [{ ...banner, image }];
  });
  const mapBanner = (banner: ResolvedBanner<A>): ResolvedBanner<B> => {
    if (banner.kind !== "photo") return banner;
    const image = toB(banner.image);
    return image === null ? { kind: "none" } : { ...banner, image };
  };
  return { ...look, slides, promoBanners, heroCards: heroCards.length === look.heroCards.length ? heroCards : [], banner: mapBanner(look.banner), coveredBanner: look.coveredBanner && mapBanner(look.coveredBanner) };
}

/** The CSS variables a look scope sets (semantic shadcn tokens + button radius). */
export function lookCssVars(look: Pick<ResolvedLook<unknown>, "colors" | "buttons" | "radius">): Record<string, string> {
  const c = look.colors;
  return {
    "--background": c.background,
    "--foreground": c.foreground,
    "--card": c.card,
    "--card-foreground": c.foreground,
    "--popover": c.card,
    "--popover-foreground": c.foreground,
    "--muted": c.muted,
    "--muted-foreground": c.mutedForeground,
    "--secondary": c.muted,
    "--secondary-foreground": c.foreground,
    "--accent": c.muted,
    "--accent-foreground": c.foreground,
    "--border": c.border,
    "--input": c.input,
    "--primary": c.primary,
    "--primary-foreground": c.primaryForeground,
    "--ring": c.primary,
    "--chip": c.chip,
    "--chip-foreground": c.chipForeground,
    "--chip-soft": c.chipSoft,
    "--chip-soft-foreground": c.chipSoftForeground,
    "--shop-price": c.price,
    "--radius": look.radius,
    "--shop-btn-radius": BUTTON_RADIUS[look.buttons.shape],
    "--shop-btn-weight": look.buttons.weight === "bold" ? "650" : "500",
    ...(look.buttons.design === "glow"
      ? (() => {
          const [pFrom, pTo] = glowStops(c.primary, c.primaryForeground);
          const [cFrom, cTo] = glowStops(c.chip, c.chipForeground);
          return { "--shop-glow-from": pFrom, "--shop-glow-to": pTo, "--shop-chip-glow-from": cFrom, "--shop-chip-glow-to": cTo };
        })()
      : {}),
  };
}

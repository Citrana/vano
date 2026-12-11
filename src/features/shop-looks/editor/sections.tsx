"use client"

import {
  BadgeCheckIcon,
  CircleUserRoundIcon,
  GalleryHorizontalIcon,
  LayoutDashboardIcon,
  PanelsTopLeftIcon,
  StarIcon,
  ImageIcon,
  LayoutListIcon,
  LayoutTemplateIcon,
  MegaphoneIcon,
  PaletteIcon,
  SparklesIcon,
  SquareIcon,
  type LucideIcon,
} from "lucide-react"
import type { ReactNode } from "react"
import type { StaticImageData } from "next/image"
import type { LookOverrides, StoredLook } from "../../../../convex/lib/looks/validators"
import type { FeatureFlag } from "../../../../convex/lib/planFeatures"
import { templateDeclaration, templateOf, type EditorOption } from "../../../../convex/lib/templates/registry"
import { HeroCardsSection } from "@/features/shop-templates/editor/hero-cards-section"
import { HighlightsSection } from "@/features/shop-templates/editor/highlights-section"
import { PromoBannersSection } from "@/features/shop-templates/editor/promo-banners-section"
import { SlidesSection } from "@/features/shop-templates/editor/slides-section"
import { SpotlightSection, type SpotlightChoice } from "@/features/shop-templates/editor/spotlight-section"
import { TemplatesSection, type TemplatePreviewData } from "@/features/shop-templates/editor/templates-section"
import { PromoBarMoved } from "./promo-bar-moved"
import { BannerSection } from "./banner-section"
import { ButtonsSection } from "./buttons-section"
import { ColorsSection } from "./colors-section"
import { LooksSection } from "./looks-section"
import { ProfileSection, type ProfileShopInfo } from "./profile-section"
import { PromoSection } from "./promo-section"
import { SectionsSection } from "./sections-section"
import { facetChanged, presetChanged } from "./section-state"
import type { LookEditorState, MineLook } from "./use-look-editor"

export type SectionProps = {
  editor: LookEditorState
  mine: MineLook
  disabled: boolean
  /** Product photos for the Looks tiles. */
  tiles: readonly (StaticImageData | string)[]
  /** The shop's name and profile photo (Profile tiles, decoration suggestion). */
  shop: ProfileShopInfo
  /** What the previews draw (the template switch preview). */
  preview: TemplatePreviewData
  /** The shop's visible products (the Spotlight's choices). */
  products: readonly SpotlightChoice[]
}

export type LookSection = {
  /** `?section=<key>`; labels in `LookEditor.sections.<key>` / `<key>Hint`. */
  key: string
  icon: LucideIcon
  Panel: (props: SectionProps) => ReactNode
  /** The draft differs from what's live in this section's part. */
  changed: (draft: StoredLook, live: StoredLook) => boolean
  /** The seller's plan doesn't include this section (publishing it is refused). */
  locked: (mine: MineLook) => boolean
  /** The plan feature that unlocks it (names the plan in "Available on <plan>"). */
  lockedBy: FeatureFlag
  /** The override "Reset to preset" clears in this section, if any. */
  resets?: keyof LookOverrides
  /** Which banner the preview shows while this section is open. */
  previewBanner?: "event" | "normal"
  /**
   * The template option this section edits (CLAUDE.md "Shop templates"):
   * it shows only when the draft's template declares it. Missing = every template.
   */
  option?: EditorOption
}

/**
 * The "Shop look" sections, in order (CLAUDE.md "Shop looks"). A new
 * section (fonts, background, product cards, layout…) is one entry here,
 * its panel and its EN/FR labels: tabs, page address, dots, locks, the
 * phone sheet and the preview all read this list.
 */
export const LOOK_SECTIONS = [
  {
    key: "templates",
    icon: PanelsTopLeftIcon,
    Panel: ({ editor, mine, disabled, preview }) => <TemplatesSection editor={editor} mine={mine} disabled={disabled} preview={preview} />,
    changed: (draft, live) => templateOf(draft) !== templateOf(live),
    locked: (mine) => !mine.templatesEntitled,
    lockedBy: "allTemplates",
  },
  {
    key: "looks",
    option: "looks",
    icon: LayoutTemplateIcon,
    Panel: ({ editor, mine, disabled, tiles }) => (
      <LooksSection editor={editor} entitled={mine.entitled} disabled={disabled} tiles={tiles} />
    ),
    changed: presetChanged,
    locked: (mine) => !mine.entitled,
    lockedBy: "allLooks",
  },
  {
    key: "colors",
    option: "colors",
    icon: PaletteIcon,
    Panel: ({ editor, disabled }) => <ColorsSection editor={editor} disabled={disabled} />,
    changed: facetChanged("colors"),
    locked: (mine) => !mine.entitled,
    lockedBy: "allLooks",
    resets: "colors",
  },
  {
    key: "buttons",
    option: "buttons",
    icon: SquareIcon,
    Panel: ({ editor, mine, disabled }) => <ButtonsSection editor={editor} entitled={mine.entitled} disabled={disabled} />,
    changed: facetChanged("buttons"),
    locked: (mine) => !mine.entitled,
    lockedBy: "allLooks",
    resets: "buttons",
  },
  {
    key: "banner",
    option: "banner",
    icon: ImageIcon,
    Panel: ({ editor, disabled }) => <BannerSection editor={editor} disabled={disabled} />,
    changed: facetChanged("banner"),
    locked: (mine) => !mine.entitled,
    lockedBy: "allLooks",
    resets: "banner",
    previewBanner: "normal",
  },
  {
    key: "slides",
    option: "slides",
    icon: GalleryHorizontalIcon,
    Panel: ({ editor, mine, disabled }) => <SlidesSection editor={editor} categories={mine.categories} disabled={disabled} />,
    changed: facetChanged("slides"),
    locked: (mine) => !mine.templatesEntitled,
    lockedBy: "allTemplates",
    previewBanner: "normal",
  },
  {
    key: "heroCards",
    option: "heroCards",
    icon: LayoutDashboardIcon,
    Panel: ({ editor, mine, disabled }) => <HeroCardsSection editor={editor} categories={mine.categories} disabled={disabled} />,
    changed: facetChanged("heroCards"),
    locked: (mine) => !mine.templatesEntitled,
    lockedBy: "allTemplates",
    previewBanner: "normal",
  },
  {
    key: "promoBanners",
    option: "promoBanners",
    icon: PanelsTopLeftIcon,
    Panel: ({ editor, mine, disabled }) => <PromoBannersSection editor={editor} categories={mine.categories} disabled={disabled} />,
    changed: facetChanged("promoBanners"),
    locked: (mine) => !mine.templatesEntitled,
    lockedBy: "allTemplates",
  },
  {
    key: "highlights",
    option: "highlights",
    icon: BadgeCheckIcon,
    Panel: ({ editor, disabled }) => <HighlightsSection editor={editor} disabled={disabled} />,
    changed: facetChanged("highlights"),
    locked: (mine) => !mine.templatesEntitled,
    lockedBy: "allTemplates",
  },
  {
    key: "spotlight",
    option: "spotlight",
    icon: StarIcon,
    Panel: ({ editor, products, disabled }) => <SpotlightSection editor={editor} products={products} disabled={disabled} />,
    changed: facetChanged("spotlight"),
    locked: (mine) => !mine.templatesEntitled,
    lockedBy: "allTemplates",
  },
  {
    key: "profile",
    option: "profile",
    icon: CircleUserRoundIcon,
    Panel: ({ editor, mine, shop, disabled }) => <ProfileSection editor={editor} mine={mine} shop={shop} disabled={disabled} />,
    changed: facetChanged("profile"),
    locked: (mine) => !mine.entitled,
    lockedBy: "allLooks",
    resets: "profile",
  },
  {
    key: "events",
    option: "events",
    icon: SparklesIcon,
    Panel: ({ editor, mine, shop, disabled }) => <PromoSection editor={editor} mine={mine} shop={shop} disabled={disabled} />,
    changed: facetChanged("promo"),
    locked: (mine) => !mine.promoEntitled,
    lockedBy: "salesPromotions",
    previewBanner: "event",
  },
  {
    key: "sections",
    option: "sections",
    icon: LayoutListIcon,
    Panel: ({ editor, mine, disabled }) => <SectionsSection editor={editor} mine={mine} disabled={disabled} />,
    changed: facetChanged("sections"),
    locked: (mine) => !mine.sectionsEntitled,
    lockedBy: "featuredSections",
    resets: "sections",
  },
  {
    key: "announcement",
    icon: MegaphoneIcon,
    // Edited and saved on the Sales page now: just a link here.
    Panel: () => <PromoBarMoved />,
    changed: () => false,
    locked: () => false,
    lockedBy: "announcementBar",
  },
] as const satisfies readonly LookSection[]

export type SectionKey = (typeof LOOK_SECTIONS)[number]["key"]
export const SECTION_KEYS: readonly SectionKey[] = LOOK_SECTIONS.map((s) => s.key)

/** The sections the draft's template shows (CLAUDE.md "Shop templates"), in order. */
export function sectionsFor(look: StoredLook): readonly (typeof LOOK_SECTIONS)[number][] {
  const template = templateDeclaration(look)
  return LOOK_SECTIONS.filter((s) => !("option" in s) || template.editable.includes(s.option))
}

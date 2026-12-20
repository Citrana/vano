"use client"

import { useTranslations } from "next-intl"
import type { SectionId } from "../../../../convex/lib/looks/sections"
import { SaleCountdown } from "@/features/public/sale"
import type { SectionHeadingProps, ShopSkin } from "@/features/public/shop-skin"
import { EmberCategoryList, EmberFeaturedList } from "./ember-blocks"
import { EmberCard } from "./ember-card"

/** The sections Ember names its own way (English only, docs/shop-templates.md). */
const TITLED = ["newArrivals", "featured", "sale", "backInStock"] as const
type Titled = (typeof TITLED)[number]
const isTitled = (id: SectionId): id is Titled => (TITLED as readonly SectionId[]).includes(id)

/** The original's centred heading: large uppercase title over a small grey line. */
function EmberHeading({ id, headingId, title, saleEndsAt }: SectionHeadingProps) {
  const t = useTranslations("TemplateShop.ember")
  return (
    <div className="mb-4 flex flex-col items-center gap-2 text-center">
      <h2 id={headingId} className="text-2xl font-semibold uppercase @3xl/shop:text-[28px]">
        {title}
      </h2>
      {isTitled(id) ? <p className="text-xs tracking-wide text-ember-grey uppercase">{t(`subtitles.${id}`)}</p> : null}
      {saleEndsAt !== null ? <SaleCountdown endsAt={saleEndsAt} /> : null}
    </div>
  )
}

/**
 * How Ember draws the shared shop blocks (the original template's home
 * page, CLAUDE.md "Shop templates"): rounded cards 4 across on computers,
 * 30px gutters, centred headings, Featured with category tabs, category
 * sections as small cards. The seller's layout choice doesn't apply.
 */
export function emberSkin(title: (id: Titled) => string): ShopSkin {
  return {
    Card: EmberCard,
    Heading: EmberHeading,
    lists: { featured: EmberFeaturedList, category: EmberCategoryList },
    listClasses: () => ({
      list: "grid w-full grid-cols-1 gap-[30px] @md/shop:grid-cols-2 @3xl/shop:grid-cols-3 @5xl/shop:grid-cols-4",
      size: "default",
    }),
    heading: "text-2xl font-semibold uppercase",
    rowSections: [],
    filters: "sidebar",
    filtersAt: "all",
    stack: "flex flex-col",
    section: () => "flex w-full scroll-mt-4 flex-col gap-4 pb-[60px]",
    title: (id) => (isTitled(id) ? title(id) : null),
    limit: (id) => (id === "category" ? 4 : undefined),
  }
}

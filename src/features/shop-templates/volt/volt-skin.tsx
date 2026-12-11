"use client"

import type { SectionId } from "../../../../convex/lib/looks/sections"
import type { ShopSkin } from "@/features/public/shop-skin"
import { VoltCarousel, VoltHeading, VoltMiniGrid } from "./volt-blocks"
import { VoltCard } from "./volt-card"
import { VOLT_COLUMN } from "./fonts"

/** The sections Volt names its own way (English only, docs/shop-templates.md). */
const TITLED = ["newArrivals", "featured", "sale", "backInStock", "all"] as const
type Titled = (typeof TITLED)[number]
const isTitled = (id: SectionId): id is Titled => (TITLED as readonly SectionId[]).includes(id)

/**
 * How Volt draws the shared shop blocks (the original template's home page,
 * CLAUDE.md "Shop templates"): bordered cards four across on computers, big
 * centred headings, New Arrivals as the card carousel and Featured as the
 * second shelf of cards with the photo beside the details. The seller's
 * layout choice doesn't apply.
 */
export function voltSkin(title: (id: Titled) => string): ShopSkin {
  return {
    Card: VoltCard,
    Heading: VoltHeading,
    lists: { newArrivals: VoltCarousel, featured: VoltMiniGrid },
    listClasses: () => ({
      list: "grid w-full grid-cols-1 gap-6 @volt-md/shop:grid-cols-2 @volt-lg/shop:grid-cols-3 @volt-xl/shop:grid-cols-4 volt-hover:pb-32",
      size: "default",
    }),
    heading: "text-4xl font-bold",
    rowSections: [],
    filters: "sidebar",
    filtersAt: "all",
    stack: "flex flex-col",
    section: () => `${VOLT_COLUMN} flex scroll-mt-4 flex-col py-12`,
    title: (id) => (isTitled(id) ? title(id) : null),
    limit: (id) => (id === "category" ? 4 : undefined),
  }
}

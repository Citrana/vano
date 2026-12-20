"use client"

import { createContext, useContext, type ComponentProps, type ComponentType, type ReactNode } from "react"
import type { ProductLayout, SectionId } from "../../../convex/lib/looks/sections"
import type { Currency } from "../../../convex/lib/money"
import type { GridItem } from "./product-grid"
import { ProductCard } from "./product-card"
import { productListClasses, type GridColumns } from "./product-layout"

export type ProductCardProps = ComponentProps<typeof ProductCard>

/**
 * How a template draws the shared shop blocks (CLAUDE.md "Shop
 * templates"): its product card, its grid, its section headings, which
 * sections are a sideways row, and where the filters sit. Features stay in
 * the shared components (`ShopSections`, `ProductList`, the filters, the
 * card's Order / share buttons); a template only swaps the look of them.
 * Missing = Classic, today's shop page.
 */
export type ShopSkin = {
  Card: ComponentType<ProductCardProps>
  listClasses: (layout: ProductLayout, columns: GridColumns) => { list: string; size: "default" | "large" }
  /** The section heading's classes. */
  heading: string
  /** Sections drawn as one sideways row (a carousel) instead of a grid. */
  rowSections: readonly SectionId[]
  /** "sidebar": the filter panel sits beside the products on wide screens (the bar stays on phones). */
  filters: "bar" | "sidebar"
  /** "top": the filter row above every section; "all": above the "All products" section only. */
  filtersAt: "top" | "all"
  /** Classes of the list of sections. */
  stack: string
  /** Classes of one section (heading + products). */
  section: (id: SectionId) => string
  /** The template's own heading text for a section; null = the shared one (`Public.sections.*`). */
  title: (id: SectionId) => string | null
  /** The template's sideways row (carousel); missing = `ProductRow`. */
  Row?: ComponentType<{ items: { id: string; card: ReactNode }[] }>
  /** At most this many products in a section on the home page; missing = all of them. */
  limit?: (id: SectionId) => number | undefined
  /** The template's own section heading; missing = the title with `heading`'s classes. */
  Heading?: ComponentType<SectionHeadingProps>
  /** Sections the template lists its own way (tabs, small cards); missing = `ProductList`. */
  lists?: Partial<Record<SectionId, ComponentType<SectionListProps>>>
}

export type SectionListProps = { products: GridItem[]; slug: string; currency: Currency }

export type SectionHeadingProps = {
  id: SectionId
  /** The heading element's id (the section is labelled by it). */
  headingId: string
  title: string
  /** How many cards the section shows, how many it has, and how many products the shop shows. */
  shown: number
  total: number
  all: number
  /** The running sale's end, for the Sale section's countdown. */
  saleEndsAt: number | null
}

export const CLASSIC_SKIN: ShopSkin = {
  Card: ProductCard,
  listClasses: productListClasses,
  heading: "font-heading text-lg font-bold tracking-tight md:text-xl",
  rowSections: [],
  filters: "bar",
  filtersAt: "top",
  stack: "flex flex-col gap-10",
  section: () => "flex scroll-mt-4 flex-col gap-4",
  title: () => null,
}

const SkinContext = createContext<ShopSkin>(CLASSIC_SKIN)

export function ShopSkinProvider({ skin, children }: { skin: ShopSkin; children: ReactNode }) {
  return <SkinContext.Provider value={skin}>{children}</SkinContext.Provider>
}

export function useShopSkin(): ShopSkin {
  return useContext(SkinContext)
}

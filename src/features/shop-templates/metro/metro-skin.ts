import type { SectionId } from "../../../../convex/lib/looks/sections"
import type { ShopSkin } from "@/features/public/shop-skin"
import { MetroCard } from "./metro-card"
import { MetroRow } from "./metro-row"

/**
 * How Metro draws the shared shop blocks (the original template's home
 * page, CLAUDE.md "Shop templates"):
 * - the grid: 1 / 2 / 3 / 4 columns at 667 / 1024 / 1280px, gap-10;
 * - headings: text-3xl semibold, pb-6 (DM Sans);
 * - spacing: New Arrivals ends with pb-16, the other sections with pb-20;
 * - New arrivals is the carousel (`MetroRow`);
 * - the filters sit with "All products" (a sidebar on wide screens).
 * The seller's layout choice doesn't apply (Metro declares no layouts).
 * `titles` gives Metro's own headings (English); the rest are shared.
 */
export function metroSkin(titles: Partial<Record<SectionId, string>>): ShopSkin {
  return {
    Card: MetroCard,
    Row: MetroRow,
    listClasses: () => ({
      list: "grid w-full grid-cols-1 gap-10 @metro-md/shop:grid-cols-2 @metro-lgl/shop:grid-cols-3 @metro-xl/shop:grid-cols-4",
      size: "default",
    }),
    heading: "text-3xl font-semibold",
    rowSections: ["newArrivals"],
    filters: "sidebar",
    filtersAt: "all",
    stack: "flex flex-col",
    section: (id) => (id === "newArrivals" ? "flex w-full scroll-mt-24 flex-col gap-6 pb-16" : "flex w-full scroll-mt-24 flex-col gap-6 pb-20"),
    title: (id) => titles[id] ?? null,
  }
}

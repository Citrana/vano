"use client"

import { useEffect, useMemo, useState } from "react"
import type { FilterAccess } from "../../../convex/lib/looks/filters"
import {
  applyShopFilters,
  filterOptions,
  isFiltering,
  limitShopFilters,
  shopFiltersToQuery,
  type ShopFilters,
} from "@/features/public/filters/shop-filters"
import { useShopFilters } from "@/features/public/filters/use-shop-filters"
import type { GridItem } from "@/features/public/product-grid"
import { useMixedOrder } from "@/features/public/use-mixed-products"
import { listingQuery, paginate, type Paging } from "./listing"
import type { TemplateMode } from "./types"

/**
 * The state of a template's Shop page (CLAUDE.md "Shop templates"):
 * filters and paging, kept in the link on the public page, with the rules
 * the shop itself uses. Each template only draws it.
 */
export function useListing({
  products: shopProducts,
  filters: linkFilters,
  access,
  paging: linkPaging,
  mode,
}: {
  products: GridItem[]
  filters: ShopFilters
  access: FilterAccess
  paging: Paging
  mode: TemplateMode
}) {
  // The link is written below, together with the paging.
  // This visit's mixed order (CLAUDE.md "Mixed product order"); the default sort keeps it.
  const products = useMixedOrder(shopProducts)
  const { filters: chosen, update } = useShopFilters(linkFilters, { syncUrl: false })
  const [paging, setPaging] = useState<Paging>(linkPaging)
  const options = useMemo(() => filterOptions(products), [products])
  const filters = limitShopFilters(chosen, access, options)
  const results = applyShopFilters(products, filters)
  const page = paginate(results, paging.page, paging.perPage)

  const query = listingQuery(shopFiltersToQuery(filters), { ...paging, page: page.page })
  useEffect(() => {
    if (mode !== "live") return
    const timer = window.setTimeout(() => {
      const { pathname, search, hash } = window.location
      if (query !== search) window.history.replaceState(window.history.state, "", `${pathname}${query}${hash}`)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [query, mode])

  // A new filter or sort starts again at page 1.
  const change = (patch: Partial<ShopFilters>) => {
    update(patch)
    setPaging((p) => ({ ...p, page: 1 }))
  }
  const goTo = (next: number) => {
    setPaging((p) => ({ ...p, page: next }))
    document.getElementById("products")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
  }

  return { filters, options, results, page, paging, setPaging, filtering: isFiltering(filters), change, goTo }
}

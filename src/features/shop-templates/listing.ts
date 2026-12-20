/**
 * Rules for a template's Shop page (CLAUDE.md "Shop templates"): "Show"
 * per page, grid / list view and page numbers, kept in the link beside the
 * filters. Pure, tested.
 */

import type { FilterAccess } from "../../../convex/lib/looks/filters"

/**
 * The filters a Shop page offers: its sidebar is part of the page, so it
 * shows whatever the product count, unless the seller turned filters off.
 * The plan still applies (`shopFilters`: Free keeps categories and sort).
 */
export function listingAccess(access: FilterAccess): FilterAccess {
  return access.show ? { show: true, categories: true, sale: access.sale, panel: access.sale } : access
}

/** The Shop page's "Show" choices (the original's), the first being the default. */
export const PER_PAGE_OPTIONS = [12, 24, 36, 48] as const
export type PerPage = (typeof PER_PAGE_OPTIONS)[number]

export type ListingView = "grid" | "list"

/** The Shop page's paging, from the link (`page`, `show`, `view`); anything else falls back to the default. */
export type Paging = { page: number; perPage: PerPage; view: ListingView }

export function parsePaging(params: Record<string, string | string[] | undefined>): Paging {
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)
  const page = Number(one(params.page))
  const show = Number(one(params.show))
  return {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    perPage: PER_PAGE_OPTIONS.find((n) => n === show) ?? PER_PAGE_OPTIONS[0],
    view: one(params.view) === "list" ? "list" : "grid",
  }
}

/** The link's query for these filters (`filterQuery` = "" or "?…") and paging; defaults are left out. */
export function listingQuery(filterQuery: string, paging: Paging): string {
  const params = new URLSearchParams(filterQuery)
  if (paging.page > 1) params.set("page", String(paging.page))
  if (paging.perPage !== PER_PAGE_OPTIONS[0]) params.set("show", String(paging.perPage))
  if (paging.view === "list") params.set("view", "list")
  const query = params.toString()
  return query ? `?${query}` : ""
}

/** One page of the results: the items, the page actually shown (never past the last) and "from X to Y of N". */
export function paginate<T>(items: readonly T[], page: number, perPage: number): { items: T[]; page: number; pages: number; from: number; to: number; total: number } {
  const total = items.length
  const pages = Math.max(1, Math.ceil(total / perPage))
  const current = Math.min(Math.max(1, page), pages)
  const start = (current - 1) * perPage
  const slice = items.slice(start, start + perPage)
  return { items: slice, page: current, pages, from: total === 0 ? 0 : start + 1, to: start + slice.length, total }
}

/** The page numbers to show: first, last and the ones around the current one; `null` = a gap. */
export function pageNumbers(page: number, pages: number): (number | null)[] {
  const wanted = [...new Set([1, 2, page - 1, page, page + 1, pages - 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b)
  return wanted.flatMap((n, i) => (i > 0 && n - wanted[i - 1] > 1 ? [null, n] : [n]))
}

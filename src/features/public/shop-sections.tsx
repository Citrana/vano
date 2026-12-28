"use client"

import { SearchXIcon, TagIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { Fragment, useMemo, type ReactNode } from "react"
import { NO_FILTER_ACCESS, type FilterAccess } from "../../../convex/lib/looks/filters"
import type { Currency } from "../../../convex/lib/money"
import {
  buildShopSections,
  isTemplateSectionId,
  sectionKey,
  type BuiltSection,
  type SectionId,
  type SectionsFacet,
  type TemplateSectionId,
} from "../../../convex/lib/looks/sections"
import { EmptyState } from "@/components/states/states"
import { Button } from "@/components/ui/button"
import { ShopFilterBar } from "./filters/shop-filter-bar"
import { activeFilterChips, applyShopFilters, filterOptions, isFiltering, limitShopFilters, NO_FILTERS, type ShopFilters } from "./filters/shop-filters"
import { useShopFilters } from "./filters/use-shop-filters"
import { ProductList, type GridItem } from "./product-grid"
import { ShopOrderProvider, type ShopOrder } from "./order-context"
import type { GridColumns } from "./product-layout"
import { SaleCountdown } from "./sale"
import { FilterPanel } from "./filters/filter-panel"
import { useShopSkin } from "./shop-skin"
import { useMixedOrder } from "./use-mixed-products"

/**
 * The shop's products as the seller arranged them (CLAUDE.md "Shop
 * looks"): their sections in order (`buildShopSections`: off or empty
 * sections never show, the Sale section only while a sale runs), each in
 * the chosen layout. With `filters` (shop pages, the demo, the look
 * preview) the filter row sits on top, offering what `access` allows (the
 * server's `FilterAccess`); while a search, filter or sort is active one
 * results grid replaces the sections. The public page, the look previews and the demo
 * shop draw the same component.
 */
export function ShopSections({
  sections,
  products,
  slug,
  currency,
  columns = "responsive",
  filters: initialFilters,
  access = NO_FILTER_ACCESS,
  syncUrl = false,
  saleEndsAt = null,
  maxPerSection,
  order,
  blocks,
}: {
  sections: SectionsFacet
  /** Visible products, newest first. */
  products: GridItem[]
  slug: string
  currency: Currency
  columns?: GridColumns
  /** The filters from the page link; missing = no filter bar. */
  filters?: ShopFilters
  /** Which filters the shop offers (`filterAccess`, from the server on shop pages). */
  access?: FilterAccess
  /** Write filter changes back to the page link (the public page). */
  syncUrl?: boolean
  /** The running sale's end, when it shows a countdown (the Sale section's heading). */
  saleEndsAt?: number | null
  /** Previews: at most this many products per section. */
  maxPerSection?: number
  /** The cards' WhatsApp order details; missing = cards without actions. */
  order?: ShopOrder
  /** Template-only sections (`TEMPLATE_SECTION_IDS`), drawn by the template where the seller placed them. */
  blocks?: Partial<Record<TemplateSectionId, ReactNode>>
}) {
  const t = useTranslations("Public")
  const tf = useTranslations("Public.filters")
  const skin = useShopSkin()
  const { filters: chosen, update } = useShopFilters(initialFilters ?? NO_FILTERS, { syncUrl })
  const options = useMemo(() => filterOptions(products), [products])
  // This visit's mixed order (CLAUDE.md "Mixed product order"): sections pick their products from the
  // newest-first list (New arrivals stays newest first), then follow the mixed order inside.
  const mixed = useMixedOrder(products)
  const rank = useMemo(() => new Map(mixed.map((p, i) => [p._id, i])), [mixed])
  const built = buildShopSections(sections, products).map((section) =>
    mixed === products || section.id === "newArrivals" ? section : { ...section, products: [...section.products].sort((a, b) => rank.get(a._id)! - rank.get(b._id)!) },
  )
  if (built.length === 0) return <EmptyState title={t("empty")} />
  // A lone "All products" list needs no heading (today's page).
  const headings = built.length > 1 || built[0].id !== "all" || blocks !== undefined
  const showBar = initialFilters !== undefined && access.show && products.length > 1
  // Only what this shop offers counts (the page already dropped the rest from the link).
  const filters = limitShopFilters(chosen, access, options)
  const filtering = showBar && isFiltering(filters)
  const results = filtering ? applyShopFilters(mixed, filters) : mixed
  const chips = activeFilterChips(filters)

  // A template with a filter sidebar (`ShopSkin.filters`): the panel beside the products on wide screens.
  const sidebar = skin.filters === "sidebar" && access.panel
  const withFilters = (node: ReactNode) =>
    !showBar ? (
      node
    ) : sidebar ? (
      <div className="grid gap-8 @5xl/shop:grid-cols-[15rem_minmax(0,1fr)]">
        <aside aria-label={tf("filters")} className="hidden @5xl/shop:block">
          <div className="sticky top-40 flex flex-col gap-5">
            <FilterPanel filters={filters} options={options} access={access} currency={currency} onChange={update} />
          </div>
        </aside>
        <div className="flex min-w-0 flex-col gap-4">
          <ShopFilterBar
            filters={filters}
            options={options}
            access={access}
            currency={currency}
            resultCount={results.length}
            onChange={update}
            panelButtonClassName="@5xl/shop:hidden"
          />
          {node}
        </div>
      </div>
    ) : (
      <div className="flex flex-col gap-4">
        <ShopFilterBar filters={filters} options={options} access={access} currency={currency} resultCount={results.length} onChange={update} />
        {node}
      </div>
    )

  const resultsList =
    results.length > 0 ? (
      <ProductList slug={slug} currency={currency} products={results} layout={sections.layout} columns={columns} />
    ) : (
      <EmptyState
        icon={<SearchXIcon />}
        title={tf("emptyTitle")}
        body={tf("emptyBody")}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            {chips.length > 1 ? (
              <Button type="button" variant="ghost" className="min-h-11 rounded-sm" onClick={() => update(chips[chips.length - 1].patch)}>
                {tf("removeLast")}
              </Button>
            ) : null}
            <Button type="button" variant="outline" className="min-h-11 rounded-sm" onClick={() => update(NO_FILTERS)}>
              {tf("clearAll")}
            </Button>
          </div>
        }
      />
    )

  // The sections in the seller's order; template-only sections (`blocks`) where they're placed.
  const atAll = skin.filtersAt === "all"
  const capped = (section: BuiltSection<GridItem>) => {
    const max = Math.min(maxPerSection ?? Infinity, skin.limit?.(section.id) ?? Infinity)
    return max < section.products.length ? { ...section, products: section.products.slice(0, max) } : section
  }
  const renderSection = (section: BuiltSection<GridItem>) => (
    <ShopSection
      key={section.key}
      section={capped(section)}
      total={section.products.length}
      all={products.length}
      heading={headings}
      layout={sections.layout}
      slug={slug}
      currency={currency}
      columns={columns}
      saleEndsAt={saleEndsAt}
      wrap={atAll && section.id === "all" ? withFilters : undefined}
    />
  )
  const byKey = new Map(built.map((section) => [section.key, section]))
  const placed = new Set<string>()
  const ordered: ReactNode[] = []
  for (const entry of sections.order) {
    if (!entry.on) continue
    if (isTemplateSectionId(entry.id)) {
      const block = blocks?.[entry.id]
      if (block) ordered.push(<Fragment key={entry.id}>{block}</Fragment>)
      continue
    }
    const section = byKey.get(sectionKey(entry))
    if (!section) continue
    placed.add(section.key)
    ordered.push(renderSection(section))
  }
  // "All products" added when nothing else shows (`buildShopSections`).
  for (const section of built) if (!placed.has(section.key)) ordered.push(renderSection(section))

  const content = filtering ? withFilters(resultsList) : atAll ? <div className={skin.stack}>{ordered}</div> : withFilters(<div className={skin.stack}>{ordered}</div>)
  return order ? <ShopOrderProvider order={order}>{content}</ShopOrderProvider> : content
}

function ShopSection({
  section,
  heading,
  layout,
  slug,
  currency,
  columns,
  saleEndsAt,
  wrap,
  total,
  all,
}: {
  total: number
  all: number
  section: BuiltSection<GridItem>
  heading: boolean
  layout: SectionsFacet["layout"]
  slug: string
  currency: Currency
  columns: GridColumns
  saleEndsAt: number | null
  /** Wraps the product list (the filter row, when the template puts it at "All products"). */
  wrap?: (list: ReactNode) => ReactNode
}) {
  const t = useTranslations("Public")
  const tc = useTranslations("Categories")
  const skin = useShopSkin()
  const id = `section-${section.key.replace(":", "-")}`
  const title =
    skin.title(section.id) ??
    (section.id === "category" && section.category ? tc(section.category) : t(`sections.${section.id as Exclude<SectionId, TemplateSectionId>}`))
  const Custom = skin.lists?.[section.id]
  const list = Custom ? (
    <Custom products={section.products} slug={slug} currency={currency} />
  ) : (
    <ProductList
      slug={slug}
      currency={currency}
      products={section.products}
      layout={layout}
      columns={columns}
      highlight={section.id === "backInStock" ? t("backInStock") : null}
      row={skin.rowSections.includes(section.id)}
    />
  )

  return (
    <section aria-labelledby={heading ? id : undefined} className={skin.section(section.id)}>
      {!heading ? null : skin.Heading ? (
        <skin.Heading id={section.id} headingId={id} title={title} shown={section.products.length} total={total} all={all} saleEndsAt={section.id === "sale" ? saleEndsAt : null} />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2 id={id} className={`flex items-center gap-2 ${skin.heading}`}>
            {section.id === "sale" ? <TagIcon className="size-4 text-[var(--shop-price,currentColor)]" aria-hidden /> : null}
            {title}
          </h2>
          {section.id === "sale" && saleEndsAt !== null ? <SaleCountdown endsAt={saleEndsAt} /> : null}
        </div>
      )}
      {wrap ? wrap(list) : list}
    </section>
  )
}


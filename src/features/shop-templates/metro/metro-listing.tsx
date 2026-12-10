"use client"

import { ChevronDownIcon, LayoutGridIcon, ListIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react"
import { cn } from "cn"
import { colorSwatch } from "../../../../convex/lib/colorSwatches"
import { NativeSelect } from "@/components/ui/native-select"
import { FilterPanel, priceRangeLabel } from "@/features/public/filters/filter-panel"
import { FilterPanelButton } from "@/features/public/filters/shop-filter-bar"
import {
  applyShopFilters,
  filterOptions,
  isFiltering,
  limitShopFilters,
  NO_FILTERS,
  panelFilterCount,
  sameRange,
  sameText,
  SHOP_SORTS,
  shopFiltersToQuery,
  type ShopFilters,
  type ShopSort,
} from "@/features/public/filters/shop-filters"
import { useShopFilters } from "@/features/public/filters/use-shop-filters"
import { ProductList } from "@/features/public/product-grid"
import { ShopSkinProvider, type ShopSkin } from "@/features/public/shop-skin"
import { listingQuery, pageNumbers, paginate, PER_PAGE_OPTIONS, type Paging } from "../listing"
import type { TemplateListingProps } from "../types"
import { METRO_TITLE } from "./fonts"
import { MetroPageFrame } from "./metro-page"
import { metroSkin } from "./metro-skin"

/** The original's square toolbar and page buttons. */
const SQUARE = "flex cursor-pointer items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const SELECT = "w-auto rounded-none border-gray-200 text-base text-primary"

function toggle(list: readonly string[], value: string): string[] {
  return list.some((v) => sameText(v, value)) ? list.filter((v) => !sameText(v, value)) : [...list, value]
}

/**
 * Metro's Shop page (the original template's "Products" page, CLAUDE.md
 * "Shop templates"): every visible product with a filter sidebar (category,
 * colour, size, price, and condition / audience / sale / new when used),
 * grid or list view, sort, "Show 12 / 24 / 36 / 48" and numbered pages.
 * Filters and paging live in the link; the rules are the shop's own
 * (`applyShopFilters`). On phones the sidebar becomes the "Filters" sheet.
 */
export function MetroListing({ shop, look, currency, products, filters: linkFilters, access, sale, paging: linkPaging, mode }: TemplateListingProps) {
  const t = useTranslations("TemplateShop.metro")
  const tf = useTranslations("Public.filters")
  const id = useId()
  const sheet = useRef<HTMLDivElement>(null)
  // The link is written below, together with the paging.
  const { filters: chosen, update } = useShopFilters(linkFilters, { syncUrl: false })
  const [paging, setPaging] = useState<Paging>(linkPaging)
  const options = useMemo(() => filterOptions(products), [products])
  const filters = limitShopFilters(chosen, access, options)
  const results = applyShopFilters(products, filters)
  const page = paginate(results, paging.page, paging.perPage)
  const filtering = isFiltering(filters)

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

  const skin: ShopSkin = useMemo(() => {
    const base = metroSkin({})
    return paging.view === "list"
      ? { ...base, listClasses: () => ({ list: "grid grid-cols-1 gap-6", size: "default" }) }
      : { ...base, listClasses: () => ({ list: "grid grid-cols-1 gap-10 @metro-md/shop:grid-cols-2 @metro-md/shop:gap-4 @metro-lg/shop:gap-10 @metro-xl/shop:grid-cols-3", size: "default" }) }
  }, [paging.view])

  return (
    <MetroPageFrame shop={shop} look={look} currency={currency} products={products} mode={mode} sale={sale} current="shop" title={t("productsTitle")} crumb={t("nav.shop")}>
      <div id="products" className="flex w-full scroll-mt-24 gap-10 pb-20">
        {access.show ? (
          <aside aria-label={tf("filters")} className="hidden w-[20%] shrink-0 @metro-mdl/shop:block @metro-lgl/shop:w-[25%]">
            <Sidebar filters={filters} options={options} sale={access.sale} full={access.panel} currency={currency} onChange={change} />
          </aside>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col gap-10">
          <div ref={sheet} className="flex flex-col justify-between gap-4 @metro-md/shop:flex-row @metro-md/shop:items-center">
            <div className="flex items-center gap-4">
              {(["grid", "list"] as const).map((view) => (
                <button
                  key={view}
                  type="button"
                  aria-pressed={paging.view === view}
                  aria-label={t(`view.${view}`)}
                  onClick={() => setPaging((p) => ({ ...p, view }))}
                  className={cn(SQUARE, "size-11 text-lg", paging.view === view ? "bg-primary text-primary-foreground" : "border border-gray-300 text-metro-grey")}
                >
                  {view === "grid" ? <LayoutGridIcon className="size-5" aria-hidden /> : <ListIcon className="size-5" aria-hidden />}
                </button>
              ))}
              {access.panel ? (
                <div className="@metro-mdl/shop:hidden">
                  <FilterPanelButton
                    count={panelFilterCount(filters)}
                    container={sheet}
                    resultCount={results.length}
                    canClear={filtering}
                    onClear={() => change({ ...NO_FILTERS, sort: filters.sort })}
                  >
                    <FilterPanel filters={filters} options={options} access={access} currency={currency} onChange={change} />
                  </FilterPanelButton>
                </div>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-4 @metro-mdl/shop:gap-6">
              <label className="flex items-center gap-2 text-base text-metro-grey">
                <span>{t("sortBy")}</span>
                <NativeSelect id={`${id}-sort`} value={filters.sort} onChange={(e) => change({ sort: e.target.value as ShopSort })} className={SELECT}>
                  {SHOP_SORTS.map((sort) => (
                    <option key={sort} value={sort}>
                      {tf(`sorts.${sort}`)}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="flex items-center gap-2 text-base text-metro-grey">
                <span>{t("show")}</span>
                <NativeSelect
                  id={`${id}-show`}
                  value={String(paging.perPage)}
                  onChange={(e) => setPaging((p) => ({ ...p, page: 1, perPage: Number(e.target.value) as Paging["perPage"] }))}
                  className={SELECT}
                >
                  {PER_PAGE_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            </div>
          </div>

          {results.length === 0 ? (
            <div className="flex flex-col items-center gap-3 border border-dashed border-gray-300 bg-gray-50 px-4 py-16 text-center">
              <p className="text-xl font-semibold">{tf("emptyTitle")}</p>
              <p className="text-sm text-metro-grey">{tf("emptyBody")}</p>
              {filtering ? (
                <button type="button" onClick={() => change(NO_FILTERS)} className="min-h-11 bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-black">
                  {tf("clearAll")}
                </button>
              ) : null}
            </div>
          ) : (
            <ShopSkinProvider skin={skin}>
              <ProductList slug={shop.slug} currency={currency} products={page.items} />
            </ShopSkinProvider>
          )}

          {results.length > 0 ? (
            <div className="flex flex-col items-center justify-center gap-4 py-6 @metro-mdl/shop:flex-row @metro-mdl/shop:justify-between">
              <nav aria-label={t("pagination")}>
                <ul className={cn(METRO_TITLE, "flex flex-wrap items-center gap-6 text-base font-semibold")}>
                  {pageNumbers(page.page, page.pages).map((n, i) => (
                    <li key={n ?? `gap-${i}`}>
                      {n === null ? (
                        <span aria-hidden>…</span>
                      ) : (
                        <button
                          type="button"
                          aria-label={t("pageNumber", { page: n })}
                          aria-current={n === page.page ? "page" : undefined}
                          onClick={() => goTo(n)}
                          className={cn(SQUARE, "size-11 border duration-300", n === page.page ? "border-black bg-black text-white" : "border-gray-200 hover:border-gray-500")}
                        >
                          {n}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </nav>
              <p className="text-base text-metro-light" aria-live="polite">
                {t("range", { from: page.from, to: page.to, total: page.total })}
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </MetroPageFrame>
  )
}

/** One row of the sidebar: grey, a grey underline; ink and bold when picked. */
function Row({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={onClick}
        className={cn(
          "flex min-h-11 w-full cursor-pointer items-center gap-2 border-b pb-2 text-left text-base duration-300 hover:border-gray-400 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring",
          selected ? "border-b-primary font-semibold text-primary" : "border-b-gray-200 text-metro-grey",
        )}
      >
        {children}
      </button>
    </li>
  )
}

/** A titled, collapsible group, the original's "Shop by …" blocks. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details open className="group">
      <summary className="flex cursor-pointer list-none items-center justify-between pb-3 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <h2 className="text-base font-bold text-primary @metro-lg/shop:text-xl">{title}</h2>
        <ChevronDownIcon className="size-4 motion-safe:transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <ul className="flex flex-col gap-2">{children}</ul>
    </details>
  )
}

function Sidebar({
  filters,
  options,
  sale,
  full,
  currency,
  onChange,
}: {
  filters: ShopFilters
  options: ReturnType<typeof filterOptions>
  /** The plan includes the Sale filter. */
  sale: boolean
  /** The plan includes colour, size, price… (`shopFilters`). */
  full: boolean
  currency: TemplateListingProps["currency"]
  onChange: (patch: Partial<ShopFilters>) => void
}) {
  const t = useTranslations("TemplateShop.metro")
  const tf = useTranslations("Public.filters")
  const tp = useTranslations("Public")
  const tc = useTranslations("Categories")
  const locale = useLocale()

  return (
    <div className="flex flex-col gap-6">
      {isFiltering(filters) ? (
        <button
          type="button"
          onClick={() => onChange(NO_FILTERS)}
          className="min-h-11 border border-gray-200 bg-metro-soft text-sm font-semibold duration-300 hover:bg-primary hover:text-primary-foreground"
        >
          {tf("clearAll")}
        </button>
      ) : null}

      {options.categories.length > 0 ? (
        <Group title={t("byCategory")}>
          {options.categories.map((key) => (
            <Row key={key} selected={filters.category === key} onClick={() => onChange({ category: filters.category === key ? null : key })}>
              {tc(key)}
            </Row>
          ))}
        </Group>
      ) : null}

      {full && options.colors.length > 0 ? (
        <Group title={t("byColor")}>
          {options.colors.map((color) => {
            const swatch = colorSwatch(color)
            return (
              <Row key={color} selected={filters.colors.some((c) => sameText(c, color))} onClick={() => onChange({ colors: toggle(filters.colors, color) })}>
                {/* The swatch is the seller's colour, drawn as data (not a theme colour). */}
                {swatch ? <span aria-hidden className="size-3.5 rounded-full ring-1 ring-black/10" style={{ backgroundColor: swatch }} /> : null}
                {color}
              </Row>
            )
          })}
        </Group>
      ) : null}

      {full && options.sizes.length > 0 ? (
        <Group title={t("bySize")}>
          {options.sizes.map((size) => (
            <Row key={size} selected={filters.sizes.some((s) => sameText(s, size))} onClick={() => onChange({ sizes: toggle(filters.sizes, size) })}>
              {size}
            </Row>
          ))}
        </Group>
      ) : null}

      {full && options.priceRanges.length > 0 ? (
        <Group title={t("byPrice")}>
          {options.priceRanges.map((range) => {
            const selected = sameRange(range, filters)
            return (
              <Row key={`${range.min}-${range.max}`} selected={selected} onClick={() => onChange(selected ? { min: null, max: null } : { min: range.min, max: range.max })}>
                {priceRangeLabel(tf, range, currency, locale)}
              </Row>
            )
          })}
        </Group>
      ) : null}

      {full && options.conditions.length > 0 ? (
        <Group title={t("byCondition")}>
          {options.conditions.map((key) => (
            <Row
              key={key}
              selected={filters.conditions.includes(key)}
              onClick={() => onChange({ conditions: filters.conditions.includes(key) ? filters.conditions.filter((c) => c !== key) : [...filters.conditions, key] })}
            >
              {tp(`conditions.${key}`)}
            </Row>
          ))}
        </Group>
      ) : null}

      {full && options.audiences.length > 0 ? (
        <Group title={t("byAudience")}>
          {options.audiences.map((key) => (
            <Row
              key={key}
              selected={filters.audiences.includes(key)}
              onClick={() => onChange({ audiences: filters.audiences.includes(key) ? filters.audiences.filter((a) => a !== key) : [...filters.audiences, key] })}
            >
              {tp(`audiences.${key}`)}
            </Row>
          ))}
        </Group>
      ) : null}

      {(sale && options.sale) || (full && options.hasNew) ? (
        <Group title={t("byOffer")}>
          {sale && options.sale ? (
            <Row selected={filters.sale} onClick={() => onChange({ sale: !filters.sale })}>
              {tp("saleFilter")}
            </Row>
          ) : null}
          {full && options.hasNew ? (
            <Row selected={filters.isNew} onClick={() => onChange({ isNew: !filters.isNew })}>
              {tf("newOnly")}
            </Row>
          ) : null}
        </Group>
      ) : null}
    </div>
  )
}

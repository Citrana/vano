"use client"

import { ChevronRightIcon, LayoutGridIcon, ListIcon, XIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useId, useRef, useState, type FormEvent } from "react"
import { cn } from "cn"
import { colorSwatch } from "../../../../convex/lib/colorSwatches"
import { minorToInput, parseMoneyToMinor, type Currency } from "../../../../convex/lib/money"
import { catalogPath } from "../../../../convex/lib/templates/registry"
import { NativeSelect } from "@/components/ui/native-select"
import { FilterPanel, priceRangeLabel } from "@/features/public/filters/filter-panel"
import { FilterPanelButton } from "@/features/public/filters/shop-filter-bar"
import {
  activeFilterChips,
  NO_FILTERS,
  panelFilterCount,
  sameText,
  SHOP_SORTS,
  type ActiveFilterChip,
  type ShopFilters,
  type ShopSort,
} from "@/features/public/filters/shop-filters"
import { pageNumbers, PER_PAGE_OPTIONS, type Paging } from "../listing"
import { promoTiles } from "../metro/metro-rules"
import type { TemplateListingProps } from "../types"
import { useListing } from "../use-listing"
import { VOLT_COLUMN, VOLT_HEAD } from "./fonts"
import { VoltOfferCards, VoltStrip } from "./volt-blocks"
import { VoltCard, voltCardProps } from "./volt-card"
import { VoltPageFrame } from "./volt-page"
import { OFFER_CARDS_MAX } from "./volt-rules"
import { FeaturedList, SaleBanner, SideGroup } from "./volt-sidebar"
import { useColorLabel } from "@/lib/use-color-label"

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const SELECT = "w-auto border-volt-line bg-white text-sm md:h-11"

function toggle(list: readonly string[], value: string): string[] {
  return list.some((v) => sameText(v, value)) ? list.filter((v) => !sameText(v, value)) : [...list, value]
}

/**
 * Volt's Shop page (the original template's side-filter grid, CLAUDE.md
 * "Shop templates"): the title band, the highlights and offer cards, then a
 * left column (categories with how many products each has, price, colour,
 * size, and sale / condition / audience / new when used, the featured
 * products and the sale banner) beside the results with the sort, Grid /
 * List, "Show" and page numbers. Filters and paging live in the link; the
 * rules are the shop's own. On phones the column becomes the "Filters"
 * sheet. The original's tags, additional-products list and rating sorts are
 * left out (no such data).
 */
export function VoltListing({ shop, look, currency, products, filters: linkFilters, access, sale, paging: linkPaging, mode, offers }: TemplateListingProps) {
  const t = useTranslations("TemplateShop.volt")
  const tf = useTranslations("Public.filters")
  const id = useId()
  const sheet = useRef<HTMLDivElement>(null)
  const { filters, options, results, page, paging, setPaging, filtering, change, goTo } = useListing({ products, filters: linkFilters, access, paging: linkPaging, mode })
  const chips = activeFilterChips(filters)
  const list = paging.view === "list"
  const cards = promoTiles(catalogPath("volt", shop.slug), offers ?? [], products).slice(0, OFFER_CARDS_MAX)

  return (
    <VoltPageFrame shop={shop} look={look} currency={currency} products={products} mode={mode} sale={sale} current="shop" crumb={t("nav.shop")} title={t("shopTitle")}>
      <VoltStrip highlights={look.highlights} />
      <VoltOfferCards tiles={cards} mode={mode} />
      <div id="products" className={cn(VOLT_COLUMN, "grid scroll-mt-4 gap-8 py-12", access.show && "@volt-lg/shop:grid-cols-[minmax(0,1fr)_3fr]")}>
        {access.show ? (
          <aside aria-label={tf("filters")} className="hidden @volt-lg/shop:block">
            <Sidebar products={products} filters={filters} options={options} sale={access.sale} full={access.panel} onChange={change} />
            <FeaturedList products={products} slug={shop.slug} currency={currency} />
            <SaleBanner slug={shop.slug} percent={sale?.percent ?? null} mode={mode} />
          </aside>
        ) : null}

        <div className="flex min-w-0 flex-col gap-6">
          <div ref={sheet} className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] bg-volt-soft p-4">
            <p className={cn("text-lg font-medium text-volt-ink", VOLT_HEAD)} aria-live="polite">
              {t("found", { count: results.length })}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {access.panel ? (
                <div className="@volt-lg/shop:hidden">
                  <FilterPanelButton count={panelFilterCount(filters)} container={sheet} resultCount={results.length} canClear={filtering} onClear={() => change({ ...NO_FILTERS, sort: filters.sort })}>
                    <FilterPanel filters={filters} options={options} access={access} currency={currency} onChange={change} />
                  </FilterPanelButton>
                </div>
              ) : null}
              <label className="flex items-center gap-2 text-sm">
                <span>{t("sortBy")}</span>
                <NativeSelect id={`${id}-sort`} value={filters.sort} onChange={(e) => change({ sort: e.target.value as ShopSort })} className={SELECT}>
                  {SHOP_SORTS.map((sort) => (
                    <option key={sort} value={sort}>
                      {tf(`sorts.${sort}`)}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="flex items-center gap-2 text-sm">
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
              <div className="flex gap-2">
                {(["grid", "list"] as const).map((view) => {
                  const Icon = view === "grid" ? LayoutGridIcon : ListIcon
                  return (
                    <button
                      key={view}
                      type="button"
                      aria-pressed={paging.view === view}
                      aria-label={t(`layout.${view}`)}
                      onClick={() => setPaging((p) => ({ ...p, view }))}
                      className={cn("flex size-11 cursor-pointer items-center justify-center rounded-[5px] border duration-300", paging.view === view ? "border-primary bg-primary text-primary-foreground" : "border-volt-line bg-white text-volt-ink hover:bg-volt-line", FOCUS)}
                    >
                      <Icon className="size-4" aria-hidden />
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {chips.length > 0 ? (
            <ul className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {chips.map((chip) => (
                <li key={chip.key}>
                  <Chip chip={chip} currency={currency} onRemove={() => change(chip.patch)} />
                </li>
              ))}
              <li>
                <button type="button" onClick={() => change({ ...NO_FILTERS, sort: filters.sort })} className={cn(FOCUS, "min-h-11 cursor-pointer px-2 text-sm text-volt-grey underline hover:text-volt-ink")}>
                  {tf("clearAll")}
                </button>
              </li>
            </ul>
          ) : null}

          {results.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-[10px] bg-volt-soft px-4 py-16 text-center">
              <p className={cn("text-2xl font-medium text-volt-ink", VOLT_HEAD)}>{tf("emptyTitle")}</p>
              <p className="text-sm">{tf("emptyBody")}</p>
              {filtering ? (
                <button type="button" onClick={() => change(NO_FILTERS)} className={cn(FOCUS, "min-h-11 cursor-pointer rounded-full bg-primary px-6 text-base text-primary-foreground hover:bg-volt-hot hover:text-volt-hot-foreground", VOLT_HEAD)}>
                  {tf("clearAll")}
                </button>
              ) : null}
            </div>
          ) : (
            <ul className={cn("grid gap-6 volt-hover:pb-32", list ? "grid-cols-1" : "grid-cols-1 @volt-md/shop:grid-cols-2 @volt-xl/shop:grid-cols-3")}>
              {page.items.map((p) => (
                <li key={p._id} className="min-w-0">
                  <VoltCard list={list} {...voltCardProps(p, shop.slug, currency)} />
                </li>
              ))}
            </ul>
          )}

          {page.pages > 1 ? (
            <nav aria-label={t("pagination")}>
              <ul className="flex flex-wrap items-center justify-center gap-2 text-base">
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
                        className={cn("flex size-11 cursor-pointer items-center justify-center border duration-300", n === page.page ? "border-primary bg-primary text-primary-foreground" : "border-volt-line text-volt-ink hover:bg-volt-soft", FOCUS)}
                      >
                        {n}
                      </button>
                    )}
                  </li>
                ))}
                {page.page < page.pages ? (
                  <li>
                    <button type="button" aria-label={t("nextPage")} onClick={() => goTo(page.page + 1)} className={cn("flex size-11 cursor-pointer items-center justify-center border border-volt-line text-volt-ink hover:bg-volt-soft", FOCUS)}>
                      <ChevronRightIcon className="size-4" aria-hidden />
                    </button>
                  </li>
                ) : null}
              </ul>
            </nav>
          ) : null}
        </div>
      </div>
    </VoltPageFrame>
  )
}

/** An active filter as an accent pill. */
function Chip({ chip, currency, onRemove }: { chip: ActiveFilterChip; currency: Currency; onRemove: () => void }) {
  const tf = useTranslations("Public.filters")
  const tp = useTranslations("Public")
  const tc = useTranslations("Categories")
  const locale = useLocale()
  const label = (() => {
    switch (chip.kind) {
      case "q":
        return tf("chipSearch", { q: chip.value })
      case "category":
        return tc(chip.value)
      case "sale":
        return tp("saleFilter")
      case "isNew":
        return tf("newOnly")
      case "size":
        return tf("chipSize", { size: chip.value })
      case "color":
        return chip.value
      case "condition":
        return tp(`conditions.${chip.value}`)
      case "audience":
        return tp(`audiences.${chip.value}`)
      case "price":
        return priceRangeLabel(tf, chip.range, currency, locale)
    }
  })()
  return (
    <button type="button" aria-label={tf("removeFilter", { label })} onClick={onRemove} className={cn(FOCUS, "group flex min-h-11 cursor-pointer items-center")}>
      <span className="flex h-8 max-w-56 items-center gap-1.5 rounded-full bg-primary px-3.5 text-sm text-primary-foreground group-hover:bg-volt-hot group-hover:text-volt-hot-foreground">
        <span className="truncate">{label}</span>
        <XIcon className="size-3 shrink-0" aria-hidden />
      </span>
    </button>
  )
}

/** One choice: its name and how many products have it (the original's "(5)"); colours get a swatch. */
function Choice({ selected, count, onClick, label, swatch }: { selected: boolean; count: number; onClick: () => void; label: string; swatch?: string | null }) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={onClick}
        className={cn("flex min-h-11 w-full cursor-pointer items-center gap-2.5 text-left text-base duration-300 hover:text-volt-ink", selected ? "font-bold text-volt-ink" : "text-volt-grey", FOCUS)}
      >
        {swatch !== undefined && swatch !== null ? (
          // The swatch is the seller's colour, drawn as data (not a theme colour).
          <span aria-hidden className={cn("size-[18px] shrink-0 rounded-full ring-1 ring-black/15", selected && "outline-2 outline-offset-2 outline-primary")} style={{ background: swatch }} />
        ) : (
          <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", selected ? "bg-primary ring-2 ring-primary/40" : "bg-volt-line")} />
        )}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className="text-sm">({count})</span>
      </button>
    </li>
  )
}

function PriceFields({ filters, onChange }: { filters: ShopFilters; onChange: (patch: Partial<ShopFilters>) => void }) {
  const t = useTranslations("TemplateShop.volt")
  const field = (value: number | null) => (value === null ? "" : minorToInput(value))
  const [min, setMin] = useState(field(filters.min))
  const [max, setMax] = useState(field(filters.max))
  const [applied, setApplied] = useState({ min: filters.min, max: filters.max })
  // A chip or "Clear all" changed the price: show it in the fields.
  if (applied.min !== filters.min || applied.max !== filters.max) {
    setApplied({ min: filters.min, max: filters.max })
    setMin(field(filters.min))
    setMax(field(filters.max))
  }

  const apply = (event: FormEvent) => {
    event.preventDefault()
    const from = min.trim() ? parseMoneyToMinor(min) : null
    const to = max.trim() ? parseMoneyToMinor(max) : null
    onChange(from !== null && to !== null && from > to ? { min: to, max: from } : { min: from, max: to })
  }
  const input = "h-11 w-full min-w-0 rounded-[5px] border border-volt-line bg-white px-2.5 text-base text-volt-ink focus-visible:outline-2 focus-visible:outline-ring md:text-sm"

  return (
    <form onSubmit={apply} className="flex items-center gap-2">
      <input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} placeholder={t("min")} aria-label={t("min")} className={input} />
      <input inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} placeholder={t("max")} aria-label={t("max")} className={input} />
      <button type="submit" aria-label={t("applyPrice")} className={cn(FOCUS, "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground hover:bg-volt-hot hover:text-volt-hot-foreground")}>
        <ChevronRightIcon className="size-4" aria-hidden />
      </button>
    </form>
  )
}

function Sidebar({
  products,
  filters,
  options,
  sale,
  full,
  onChange,
}: {
  products: TemplateListingProps["products"]
  filters: ShopFilters
  options: ReturnType<typeof useListing>["options"]
  /** The plan includes the Sale filter. */
  sale: boolean
  /** The plan includes colour, size, price… (`shopFilters`). */
  full: boolean
  onChange: (patch: Partial<ShopFilters>) => void
}) {
  const t = useTranslations("TemplateShop.volt")
  const tf = useTranslations("Public.filters")
  const tp = useTranslations("Public")
  const tc = useTranslations("Categories")
  const colorName = useColorLabel()
  /** How many of the shop's products have a value (the original's number beside each choice). */
  const count = (matches: (p: TemplateListingProps["products"][number]) => boolean) => products.filter(matches).length
  const has = (values: readonly string[] | undefined, value: string) => (values ?? []).some((v) => sameText(v, value))

  return (
    <div>
      {options.categories.length > 0 ? (
        <SideGroup title={t("groups.category")}>
          <ul>
            {options.categories.map((key) => (
              <Choice key={key} label={tc(key)} count={count((p) => p.category === key)} selected={filters.category === key} onClick={() => onChange({ category: filters.category === key ? null : key })} />
            ))}
          </ul>
        </SideGroup>
      ) : null}

      {full && options.priceRanges.length > 0 ? (
        <SideGroup title={t("groups.price")}>
          <PriceFields filters={filters} onChange={onChange} />
        </SideGroup>
      ) : null}

      {full && options.colors.length > 0 ? (
        <SideGroup title={t("groups.color")}>
          <ul>
            {options.colors.map((color) => (
              <Choice key={color} label={colorName(color)} swatch={colorSwatch(color)} count={count((p) => has(p.colors, color))} selected={filters.colors.some((c) => sameText(c, color))} onClick={() => onChange({ colors: toggle(filters.colors, color) })} />
            ))}
          </ul>
        </SideGroup>
      ) : null}

      {full && options.sizes.length > 0 ? (
        <SideGroup title={t("groups.size")}>
          <ul>
            {options.sizes.map((size) => (
              <Choice key={size} label={size} count={count((p) => has(p.sizes, size))} selected={filters.sizes.some((s) => sameText(s, size))} onClick={() => onChange({ sizes: toggle(filters.sizes, size) })} />
            ))}
          </ul>
        </SideGroup>
      ) : null}

      {full && options.conditions.length > 0 ? (
        <SideGroup title={t("groups.condition")}>
          <ul>
            {options.conditions.map((key) => (
              <Choice
                key={key}
                label={tp(`conditions.${key}`)}
                count={count((p) => p.condition === key)}
                selected={filters.conditions.includes(key)}
                onClick={() => onChange({ conditions: filters.conditions.includes(key) ? filters.conditions.filter((c) => c !== key) : [...filters.conditions, key] })}
              />
            ))}
          </ul>
        </SideGroup>
      ) : null}

      {full && options.audiences.length > 0 ? (
        <SideGroup title={t("groups.audience")}>
          <ul>
            {options.audiences.map((key) => (
              <Choice
                key={key}
                label={tp(`audiences.${key}`)}
                count={count((p) => p.audience === key)}
                selected={filters.audiences.includes(key)}
                onClick={() => onChange({ audiences: filters.audiences.includes(key) ? filters.audiences.filter((a) => a !== key) : [...filters.audiences, key] })}
              />
            ))}
          </ul>
        </SideGroup>
      ) : null}

      {(sale && options.sale) || (full && options.hasNew) ? (
        <SideGroup title={t("groups.offer")}>
          <ul>
            {sale && options.sale ? <Choice label={tp("saleFilter")} count={count((p) => Boolean(p.sale))} selected={filters.sale} onClick={() => onChange({ sale: !filters.sale })} /> : null}
            {full && options.hasNew ? <Choice label={tf("newOnly")} count={count((p) => p.isNew === true)} selected={filters.isNew} onClick={() => onChange({ isNew: !filters.isNew })} /> : null}
          </ul>
        </SideGroup>
      ) : null}
    </div>
  )
}

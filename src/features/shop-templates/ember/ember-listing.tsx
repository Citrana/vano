"use client"

import { ChevronRightIcon, FunnelIcon, MinusIcon, PlusIcon, XIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react"
import { cn } from "cn"
import { colorSwatch } from "../../../../convex/lib/colorSwatches"
import { minorToInput, parseMoneyToMinor, type Currency } from "../../../../convex/lib/money"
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
import type { TemplateListingProps } from "../types"
import { useListing } from "../use-listing"
import { EmberGridCard, emberCardProps } from "./ember-card"
import { EmberPageFrame } from "./ember-page"
import { useColorLabel } from "@/lib/use-color-label"

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const SELECT = "w-auto border-0 bg-transparent text-xs font-semibold md:h-11"

function toggle(list: readonly string[], value: string): string[] {
  return list.some((v) => sameText(v, value)) ? list.filter((v) => !sameText(v, value)) : [...list, value]
}

/**
 * Ember's Shop page (the original template's side-filter grid, CLAUDE.md
 * "Shop templates"): collapsible boxed filters (category, price, colour,
 * size, and sale / condition / audience / new when used), the results box
 * with the active filters, Grid / List, "Show", sort and round page
 * numbers. Filters and paging live in the link; the rules are the shop's
 * own. On phones the sidebar becomes the "Filters" sheet. The original's
 * rating, shipping and manufacturer filters are left out (no such data).
 */
export function EmberListing({ shop, look, currency, products, filters: linkFilters, access, sale, paging: linkPaging, mode }: TemplateListingProps) {
  const t = useTranslations("TemplateShop.ember")
  const tf = useTranslations("Public.filters")
  const id = useId()
  const sheet = useRef<HTMLDivElement>(null)
  const { filters, options, results, page, paging, setPaging, filtering, change, goTo } = useListing({
    products,
    filters: linkFilters,
    access,
    paging: linkPaging,
    mode,
  })
  const chips = activeFilterChips(filters)
  const list = paging.view === "list"

  return (
    <EmberPageFrame shop={shop} look={look} currency={currency} products={products} mode={mode} sale={sale} current="shop" crumb={t("nav.shop")} title={t("productsTitle")}>
      <div id="products" className="flex w-full scroll-mt-4 gap-[30px]">
        {access.show ? (
          <aside aria-label={tf("filters")} className="hidden w-[255px] shrink-0 @4xl/shop:block">
            <h2 className="mb-[30px] flex items-center gap-4 text-lg font-bold uppercase">
              <FunnelIcon className="size-4 fill-current" aria-hidden />
              {t("filters")}
            </h2>
            <Sidebar products={products} filters={filters} options={options} sale={access.sale} full={access.panel} onChange={change} />
          </aside>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col gap-[30px]">
          <div className="rounded-[10px] bg-white p-5 shadow-[0_6px_16px_rgba(36,37,38,0.1)]">
            <p className="text-sm font-bold uppercase" aria-live="polite">
              {t("found", { count: results.length })}
            </p>
            {chips.length > 0 ? (
              <ul className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                {chips.map((chip) => (
                  <li key={chip.key}>
                    <Chip chip={chip} currency={currency} onRemove={() => change(chip.patch)} />
                  </li>
                ))}
                <li>
                  <button type="button" onClick={() => change({ ...NO_FILTERS, sort: filters.sort })} className={cn(FOCUS, "min-h-11 cursor-pointer px-2 text-xs font-semibold text-ember-grey underline hover:text-primary")}>
                    {tf("clearAll")}
                  </button>
                </li>
              </ul>
            ) : null}
          </div>

          <div ref={sheet} className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex">
                {(["grid", "list"] as const).map((view) => (
                  <button
                    key={view}
                    type="button"
                    aria-pressed={paging.view === view}
                    onClick={() => setPaging((p) => ({ ...p, view }))}
                    className={cn(
                      FOCUS,
                      "min-h-11 cursor-pointer border-2 px-4 text-xs font-bold",
                      paging.view === view ? "z-[1] border-primary bg-primary/10 text-primary" : "border-ember-line hover:text-primary",
                    )}
                  >
                    {t(`layout.${view}`)}
                  </button>
                ))}
              </div>
              {access.panel ? (
                <div className="@4xl/shop:hidden">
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
            <div className="flex flex-wrap items-center gap-x-4">
              <label className="flex items-center gap-1 text-xs font-semibold">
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
              <label className="flex items-center gap-1 text-xs font-semibold">
                <span>{t("sortBy")}</span>
                <NativeSelect id={`${id}-sort`} value={filters.sort} onChange={(e) => change({ sort: e.target.value as ShopSort })} className={SELECT}>
                  {SHOP_SORTS.map((sort) => (
                    <option key={sort} value={sort}>
                      {tf(`sorts.${sort}`)}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            </div>
          </div>

          {results.length === 0 ? (
            <div className="flex flex-col items-center gap-3 bg-ember-faint px-4 py-16 text-center">
              <p className="text-lg font-semibold">{tf("emptyTitle")}</p>
              <p className="text-sm text-ember-grey">{tf("emptyBody")}</p>
              {filtering ? (
                <button type="button" onClick={() => change(NO_FILTERS)} className={cn(FOCUS, "min-h-11 cursor-pointer bg-primary px-6 text-xs font-semibold text-primary-foreground hover:brightness-110")}>
                  {tf("clearAll")}
                </button>
              ) : null}
            </div>
          ) : (
            <ul className={cn("grid gap-[30px]", list ? "grid-cols-1" : "grid-cols-1 @md/shop:grid-cols-2 @5xl/shop:grid-cols-3")}>
              {page.items.map((p) => (
                <li key={p._id} className="min-w-0">
                  <EmberGridCard list={list} {...emberCardProps(p, shop.slug, currency)} />
                </li>
              ))}
            </ul>
          )}

          {page.pages > 1 ? (
            <nav aria-label={t("pagination")}>
              <ul className="flex flex-wrap items-center justify-center gap-3 text-xs font-semibold">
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
                        className={cn(FOCUS, "flex size-11 cursor-pointer items-center justify-center rounded-full duration-300 hover:bg-ember-soft", n === page.page && "bg-ember-soft")}
                      >
                        {n}
                      </button>
                    )}
                  </li>
                ))}
                {page.page < page.pages ? (
                  <li>
                    <button type="button" aria-label={t("nextPage")} onClick={() => goTo(page.page + 1)} className={cn(FOCUS, "flex size-11 cursor-pointer items-center justify-center rounded-full hover:bg-ember-soft")}>
                      <ChevronRightIcon className="size-4" aria-hidden />
                    </button>
                  </li>
                ) : null}
              </ul>
            </nav>
          ) : null}
        </div>
      </div>
    </EmberPageFrame>
  )
}

/** An active filter as the original's accent pill. */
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
      <span className="flex h-8 max-w-56 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-semibold text-primary-foreground group-hover:brightness-110">
        <span className="truncate">{label}</span>
        <XIcon className="size-3 shrink-0" aria-hidden />
      </span>
    </button>
  )
}

/** A boxed, collapsible group with the original's - / + sign. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details open className="group border border-ember-line bg-white shadow-[0_2px_8px_rgba(0,0,0,0.05)]">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-[18px] text-sm font-bold uppercase focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <h3>{title}</h3>
        <MinusIcon className="hidden size-3.5 group-open:block" aria-hidden />
        <PlusIcon className="size-3.5 group-open:hidden" aria-hidden />
      </summary>
      <div className="border-t border-ember-line px-[18px] py-3">{children}</div>
    </details>
  )
}

/** One choice: a box (or colour square), the name and how many products have it. */
function Choice({ selected, count, onClick, label, swatch }: { selected: boolean; count: number; onClick: () => void; label: string; swatch?: string | null }) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={onClick}
        className={cn(FOCUS, "flex min-h-11 w-full cursor-pointer items-center gap-2.5 text-left text-[13px] hover:text-primary", selected && "font-bold text-primary")}
      >
        {swatch !== undefined && swatch !== null ? (
          // The swatch is the seller's colour, drawn as data (not a theme colour).
          <span aria-hidden className={cn("size-[18px] shrink-0 ring-1 ring-black/10", selected && "outline-2 outline-offset-2 outline-primary")} style={{ background: swatch }} />
        ) : (
          <span aria-hidden className={cn("size-[18px] shrink-0 border", selected ? "border-primary bg-primary" : "border-transparent bg-ember-soft")} />
        )}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className="text-[11px] text-ember-grey">({count})</span>
      </button>
    </li>
  )
}

function PriceFields({ filters, onChange }: { filters: ShopFilters; onChange: (patch: Partial<ShopFilters>) => void }) {
  const t = useTranslations("TemplateShop.ember")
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
  const input = "h-11 w-full min-w-0 bg-ember-soft px-2.5 text-base focus-visible:outline-2 focus-visible:outline-ring md:text-xs"

  return (
    <form onSubmit={apply} className="flex items-center gap-2">
      <input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} placeholder={t("min")} aria-label={t("min")} className={input} />
      <input inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} placeholder={t("max")} aria-label={t("max")} className={input} />
      <button type="submit" aria-label={t("applyPrice")} className={cn(FOCUS, "flex size-11 shrink-0 cursor-pointer items-center justify-center border-2 border-ember-line hover:border-primary hover:text-primary")}>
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
  const t = useTranslations("TemplateShop.ember")
  const tf = useTranslations("Public.filters")
  const tp = useTranslations("Public")
  const tc = useTranslations("Categories")
  const colorName = useColorLabel()
  /** How many of the shop's products have a value (the original's number beside each choice). */
  const count = (matches: (p: TemplateListingProps["products"][number]) => boolean) => products.filter(matches).length
  const has = (values: readonly string[] | undefined, value: string) => (values ?? []).some((v) => sameText(v, value))

  return (
    <div className="flex flex-col gap-[30px]">
      {options.categories.length > 0 ? (
        <Group title={t("groups.category")}>
          <ul>
            {options.categories.map((key) => (
              <Choice key={key} label={tc(key)} count={count((p) => p.category === key)} selected={filters.category === key} onClick={() => onChange({ category: filters.category === key ? null : key })} />
            ))}
          </ul>
        </Group>
      ) : null}

      {full && options.priceRanges.length > 0 ? (
        <Group title={t("groups.price")}>
          <PriceFields filters={filters} onChange={onChange} />
        </Group>
      ) : null}

      {full && options.colors.length > 0 ? (
        <Group title={t("groups.color")}>
          <ul>
            {options.colors.map((color) => (
              <Choice
                key={color}
                label={colorName(color)}
                swatch={colorSwatch(color)}
                count={count((p) => has(p.colors, color))}
                selected={filters.colors.some((c) => sameText(c, color))}
                onClick={() => onChange({ colors: toggle(filters.colors, color) })}
              />
            ))}
          </ul>
        </Group>
      ) : null}

      {full && options.sizes.length > 0 ? (
        <Group title={t("groups.size")}>
          <ul>
            {options.sizes.map((size) => (
              <Choice key={size} label={size} count={count((p) => has(p.sizes, size))} selected={filters.sizes.some((s) => sameText(s, size))} onClick={() => onChange({ sizes: toggle(filters.sizes, size) })} />
            ))}
          </ul>
        </Group>
      ) : null}

      {full && options.conditions.length > 0 ? (
        <Group title={t("groups.condition")}>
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
        </Group>
      ) : null}

      {full && options.audiences.length > 0 ? (
        <Group title={t("groups.audience")}>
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
        </Group>
      ) : null}

      {(sale && options.sale) || (full && options.hasNew) ? (
        <Group title={t("groups.offer")}>
          <ul>
            {sale && options.sale ? <Choice label={tp("saleFilter")} count={count((p) => Boolean(p.sale))} selected={filters.sale} onClick={() => onChange({ sale: !filters.sale })} /> : null}
            {full && options.hasNew ? <Choice label={tf("newOnly")} count={count((p) => p.isNew === true)} selected={filters.isNew} onClick={() => onChange({ isNew: !filters.isNew })} /> : null}
          </ul>
        </Group>
      ) : null}
    </div>
  )
}

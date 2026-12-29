"use client"

import { ChevronDownIcon, ClockIcon, MapPinIcon, MenuIcon, SearchIcon, Share2Icon, TruckIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import Link from "next/link"
import { useEffect, useId, useRef, useState, type ReactNode } from "react"
import { cn } from "cn"
import type { Category } from "../../../../convex/lib/catalog"
import { formatMoney, type Currency } from "../../../../convex/lib/money"
import { SOCIAL_NETWORKS, socialUrl } from "../../../../convex/lib/shopInfo"
import { catalogPath } from "../../../../convex/lib/templates/registry"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { searchKey, SEARCH_MAX } from "@/features/public/filters/shop-filters"
import type { GridItem } from "@/features/public/product-grid"
import { useShare } from "@/features/public/use-share"
import { WhatsAppIcon } from "@/features/public/whatsapp-icon"
import { countryName } from "@/features/shop/countries"
import { shopUrl } from "@/lib/site"
import { shopChatLink } from "../chat-link"
import { mapLink } from "../page-rules"
import { SOCIAL_ICON } from "../social-icons"
import type { TemplateMode, TemplateShop } from "../types"
import { VOLT_COLUMN, VOLT_HEAD } from "./fonts"
import { categoryCounts } from "./volt-rules"

/** Volt's menu pages, in the original's order. */
const VOLT_PAGES = ["home", "shop", "bundles", "about", "contact"] as const
export type VoltPage = (typeof VOLT_PAGES)[number]

const SEARCH_RESULTS_MAX = 20
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const WIDE = "px-5 @volt-xl/shop:px-12"

/** A link inside the shop: inert in previews. */
export function VoltLink({
  href,
  mode,
  className,
  children,
  onClick,
  current,
  label,
}: {
  href: string
  mode: TemplateMode
  className?: string
  children: ReactNode
  onClick?: () => void
  current?: boolean
  label?: string
}) {
  if (mode === "preview") return <span className={className}>{children}</span>
  return (
    <Link href={href} className={className} onClick={onClick} aria-current={current ? "page" : undefined} aria-label={label}>
      {children}
    </Link>
  )
}

/** The shop's logo, uncropped; its name in the original's large bold title when there's none. */
function ShopMark({ shop, light = false }: { shop: TemplateShop; light?: boolean }) {
  if (shop.logoUrl) {
    return (
      <span className="flex h-12 max-w-44 items-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- Convex storage URL */}
        <img src={shop.logoUrl} alt={shop.name} className={cn("max-h-11 max-w-full object-contain", light && "rounded-sm bg-white/90 px-1.5")} />
      </span>
    )
  }
  return <span className={cn("block max-w-64 truncate text-3xl font-bold @volt-lg/shop:text-[2.5rem]", VOLT_HEAD, light ? "text-primary-foreground" : "text-volt-ink")}>{shop.name}</span>
}

/**
 * Volt's header, the original's three rows:
 * 1. the thin top bar (links, chat, share), computers only;
 * 2. the shop's mark, the search with its category list, the contact icons
 *    (computers only);
 * 3. the accent bar: "All Categories" (a list with how many products each
 *    has), the menu and the WhatsApp pill. On phones it is the shop's name and
 *    the menu button, which opens a side sheet.
 * The original's currency and language menus, account, compare, wishlist and
 * cart are left out.
 */
export function VoltHeader({
  shop,
  mode,
  products,
  currency,
  current = null,
}: {
  shop: TemplateShop
  mode: TemplateMode
  /** The shop's visible products (the search and the category list). */
  products: readonly GridItem[]
  currency: Currency
  /** The menu page being shown; null on a product page. */
  current?: VoltPage | null
}) {
  const t = useTranslations("TemplateShop.volt")
  const tc = useTranslations("Categories")
  const share = useShare()
  const inert = mode === "preview"
  const chat = shopChatLink(shop.whatsappNumber, mode)
  const catalog = catalogPath("volt", shop.slug)
  const categories = categoryCounts(shop.categories, products)
  const links = VOLT_PAGES.filter((page) => page !== "bundles" || shop.hasBundles).map((page) => ({ page, href: page === "home" ? `/${shop.slug}` : `/${shop.slug}/${page}`, label: t(`nav.${page}`) }))
  const root = useRef<HTMLDivElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const doShare = () => (inert ? undefined : void share({ title: shop.name, url: mode === "demo" ? window.location.href : shopUrl(shop.slug) }))
  const topLink = cn("inline-flex min-h-8 items-center text-sm text-volt-grey duration-300 hover:text-volt-ink", FOCUS)
  const iconButton = cn("flex size-11 items-center justify-center rounded-full border border-volt-line text-volt-grey duration-300 hover:bg-primary hover:text-primary-foreground", FOCUS)

  return (
    // `contents`: the drawer mounts here, inside the look's colours.
    <div ref={root} className="contents">
      <header className="w-full bg-white text-volt-grey">
        <div className={cn("hidden border-b border-volt-line @volt-lg/shop:block", WIDE)}>
          <div className="grid min-h-[45px] grid-cols-3 items-center">
            <nav aria-label={t("topLinks")} className="flex items-center gap-2 text-sm">
              <VoltLink href={`/${shop.slug}/about`} mode={mode} className={topLink}>
                {t("nav.about")}
              </VoltLink>
              <span aria-hidden>/</span>
              <VoltLink href={`/${shop.slug}/contact`} mode={mode} className={topLink}>
                {t("nav.contact")}
              </VoltLink>
            </nav>
            <div className="flex justify-center text-sm">
              {chat ? (
                <a href={inert ? undefined : chat} target="_blank" rel="noopener noreferrer" tabIndex={inert ? -1 : undefined} className={cn(topLink, "gap-2")}>
                  <WhatsAppIcon className="size-3.5" />
                  {t("chat")}
                </a>
              ) : null}
            </div>
            <div className="flex justify-end">
              <button type="button" tabIndex={inert ? -1 : undefined} onClick={doShare} className={cn(topLink, "cursor-pointer gap-2")}>
                <Share2Icon className="size-3.5" aria-hidden />
                {t("shareShop")}
              </button>
            </div>
          </div>
        </div>

        <div className={cn("hidden py-4 @volt-lg/shop:block", WIDE)}>
          <div className="grid grid-cols-[1fr_2fr_1fr] items-center gap-4 text-center">
            <VoltLink href={`/${shop.slug}`} mode={mode} className={cn("justify-self-start", FOCUS)}>
              <ShopMark shop={shop} />
            </VoltLink>
            {products.length > 1 ? <SearchBar products={products} categories={categories.map((c) => c.category)} slug={shop.slug} currency={currency} inert={inert} /> : <span />}
            <div className="flex items-center justify-end gap-3">
              {chat ? (
                <a href={inert ? undefined : chat} target="_blank" rel="noopener noreferrer" tabIndex={inert ? -1 : undefined} aria-label={t("chat")} className={iconButton}>
                  <WhatsAppIcon className="size-4" />
                </a>
              ) : null}
              <button type="button" tabIndex={inert ? -1 : undefined} onClick={doShare} aria-label={t("shareShop")} className={iconButton}>
                <Share2Icon className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        </div>

        <div className={cn("relative bg-primary text-primary-foreground", WIDE)}>
          <div className="flex min-h-[60px] items-center justify-between gap-4 @volt-lg/shop:grid @volt-lg/shop:grid-cols-[250px_1fr] @volt-lg/shop:gap-8">
            <VoltLink href={`/${shop.slug}`} mode={mode} className={cn("min-w-0 @volt-lg/shop:hidden", FOCUS)}>
              <ShopMark shop={shop} light />
            </VoltLink>
            <div className="hidden @volt-lg/shop:block">
              <CategoriesMenu categories={categories} catalog={catalog} mode={mode} />
            </div>
            <button
              type="button"
              tabIndex={inert ? -1 : undefined}
              onClick={() => (inert ? undefined : setMenuOpen(true))}
              aria-label={t("openMenu")}
              aria-expanded={menuOpen}
              className={cn("flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[5px] border border-primary-foreground/40 @volt-lg/shop:hidden", FOCUS)}
            >
              <MenuIcon className="size-5" aria-hidden />
            </button>
            <nav aria-label={t("headerLabel")} className="hidden items-center justify-end @volt-lg/shop:flex">
              <ul className="flex items-center">
                {links.map(({ page, href, label }) => (
                  <li key={page}>
                    <VoltLink
                      href={href}
                      mode={mode}
                      current={page === current}
                      className={cn(
                        "flex min-h-[60px] items-center px-[15px] text-[17px] duration-300 hover:underline hover:underline-offset-8",
                        VOLT_HEAD,
                        page === current ? "font-bold underline underline-offset-8" : "font-medium",
                        FOCUS,
                      )}
                    >
                      {label}
                    </VoltLink>
                  </li>
                ))}
              </ul>
              {chat ? (
                <a
                  href={inert ? undefined : chat}
                  target="_blank"
                  rel="noopener noreferrer"
                  tabIndex={inert ? -1 : undefined}
                  className={cn("ms-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-volt-hot px-4 text-sm font-medium text-volt-hot-foreground duration-300 hover:bg-volt-ink", VOLT_HEAD, FOCUS)}
                >
                  <WhatsAppIcon className="size-4" />
                  {t("chat")}
                </a>
              ) : null}
            </nav>
          </div>
        </div>
      </header>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" container={root} className="w-[85%] max-w-sm gap-5 overflow-y-auto bg-white p-6 text-volt-ink">
          <SheetTitle>
            <span className="block truncate text-lg font-bold">{shop.name}</span>
          </SheetTitle>
          {products.length > 1 ? <SearchBar products={products} categories={categories.map((c) => c.category)} slug={shop.slug} currency={currency} inert={inert} /> : null}
          <nav aria-label={t("headerLabel")}>
            <ul>
              {links.map(({ page, href, label }) => (
                <li key={page} className="border-b border-volt-line">
                  <VoltLink
                    href={href}
                    mode={mode}
                    current={page === current}
                    onClick={() => setMenuOpen(false)}
                    className={cn("flex min-h-11 items-center text-base", VOLT_HEAD, page === current ? "font-bold text-volt-ink" : "font-medium text-volt-grey")}
                  >
                    {label}
                  </VoltLink>
                </li>
              ))}
            </ul>
          </nav>
          {categories.length > 0 ? (
            <nav aria-label={t("categories")}>
              <h2 className={cn("mb-1 text-lg font-medium", VOLT_HEAD)}>{t("allCategories")}</h2>
              <ul>
                {categories.map(({ category, count }) => (
                  <li key={category}>
                    <VoltLink
                      href={`${catalog}?cat=${category}#products`}
                      mode={mode}
                      onClick={() => setMenuOpen(false)}
                      className="flex min-h-11 items-center justify-between text-sm text-volt-grey hover:text-volt-ink"
                    >
                      <span>{tc(category)}</span>
                      <span>({count})</span>
                    </VoltLink>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
          {chat ? (
            <a
              href={inert ? undefined : chat}
              target="_blank"
              rel="noopener noreferrer"
              className={cn("inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-volt-hot px-4 text-sm font-medium text-volt-hot-foreground", VOLT_HEAD)}
            >
              <WhatsAppIcon className="size-4" />
              {t("chat")}
            </a>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  )
}

/** The original's "All Categories" button and its list (name and how many products), open on click. */
function CategoriesMenu({ categories, catalog, mode }: { categories: { category: Category; count: number }[]; catalog: string; mode: TemplateMode }) {
  const t = useTranslations("TemplateShop.volt")
  const tc = useTranslations("Categories")
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    document.addEventListener("pointerdown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointerdown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  if (categories.length === 0) return <span />
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        tabIndex={mode === "preview" ? -1 : undefined}
        onClick={() => mode !== "preview" && setOpen((o) => !o)}
        className={cn("flex min-h-[60px] w-full cursor-pointer items-center gap-3 text-left text-2xl font-medium", VOLT_HEAD, FOCUS)}
      >
        <MenuIcon className="size-5 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 truncate">{t("allCategories")}</span>
        <ChevronDownIcon className={cn("size-4 shrink-0 duration-300", open && "rotate-180")} aria-hidden />
      </button>
      {open ? (
        <ul id={id} className="absolute top-full right-0 left-0 z-50 bg-volt-soft text-volt-ink">
          {categories.map(({ category, count }) => (
            <li key={category}>
              <VoltLink
                href={`${catalog}?cat=${category}#products`}
                mode={mode}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center justify-between border-b border-black/10 px-4 text-[15px] duration-300 hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <span>{tc(category)}</span>
                <span>({count})</span>
              </VoltLink>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

/**
 * The original's rounded search: a field, a category list and the round
 * accent button, with a live list of matches by name (tap to open; no
 * results page).
 */
function SearchBar({
  products,
  categories,
  slug,
  currency,
  inert,
}: {
  products: readonly GridItem[]
  categories: readonly Category[]
  slug: string
  currency: Currency
  inert: boolean
}) {
  const t = useTranslations("TemplateShop.volt")
  const tc = useTranslations("Categories")
  const locale = useLocale()
  const [query, setQuery] = useState("")
  const [category, setCategory] = useState<Category | "">("")
  const root = useRef<HTMLDivElement>(null)
  const id = useId()
  const key = searchKey(query)
  const matches = key ? products.filter((p) => (!category || p.category === category) && searchKey(p.name).includes(key)).slice(0, SEARCH_RESULTS_MAX) : []

  useEffect(() => {
    if (!key) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setQuery("")
    }
    document.addEventListener("pointerdown", onDown)
    return () => document.removeEventListener("pointerdown", onDown)
  }, [key])

  return (
    <div ref={root} role="search" className="relative w-full">
      <div className="flex h-[54px] items-center overflow-hidden rounded-full border border-volt-line bg-white text-volt-ink focus-within:outline-2 focus-within:outline-ring">
        <label htmlFor={`${id}-q`} className="sr-only">
          {t("searchLabel")}
        </label>
        <input
          id={`${id}-q`}
          type="search"
          role="combobox"
          aria-expanded={key.length > 0}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          value={query}
          maxLength={SEARCH_MAX}
          tabIndex={inert ? -1 : undefined}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setQuery("")
          }}
          placeholder={t("searchPlaceholder")}
          className="h-full min-w-0 flex-1 bg-transparent px-5 text-base outline-none placeholder:text-volt-grey"
        />
        {categories.length > 1 ? (
          <>
            <label htmlFor={`${id}-c`} className="sr-only">
              {t("searchCategory")}
            </label>
            <select
              id={`${id}-c`}
              value={category}
              tabIndex={inert ? -1 : undefined}
              onChange={(e) => setCategory(e.target.value as Category | "")}
              className="h-full max-w-[40%] cursor-pointer border-l border-volt-line bg-transparent px-3 text-sm outline-none"
            >
              <option value="">{t("allCategories")}</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {tc(c)}
                </option>
              ))}
            </select>
          </>
        ) : null}
        <span aria-hidden className="flex h-full w-14 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <SearchIcon className="size-4" />
        </span>
      </div>
      {key ? (
        <div id={`${id}-list`} className="absolute top-14 left-0 z-50 max-h-96 w-full overflow-y-auto border border-volt-line bg-white text-left shadow-float">
          {matches.length === 0 ? (
            <p className="p-4 text-sm text-volt-grey" role="status">
              {t("searchEmpty")}
            </p>
          ) : (
            <ul aria-label={t("searchResults")}>
              {matches.map((p) => (
                <li key={p._id} className="border-b border-volt-line last:border-b-0">
                  <Link href={`/${slug}/${p._id}`} onClick={() => setQuery("")} className="flex items-center gap-3 p-2 hover:bg-volt-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                    <span className="flex size-14 shrink-0 items-center justify-center bg-volt-soft">
                      {p.coverUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
                        <img src={p.coverUrl} alt="" className="max-h-full max-w-full object-contain" />
                      ) : null}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-medium text-volt-ink">{p.name}</span>
                      <span className="text-sm text-volt-grey">{formatMoney(p.sale ? p.sale.price : p.price, currency, locale)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  )
}

const FOOTER_TITLE = cn("mb-4 text-2xl font-medium text-white", VOLT_HEAD)
const FOOTER_LINK = "inline-flex min-h-8 items-center text-volt-mute duration-300 hover:tracking-wider hover:text-white focus-visible:outline-2 focus-visible:outline-white"

/**
 * Volt's footer, the original's dark one: four boxes (the shop's place on
 * Google Maps, WhatsApp, opening hours, delivery areas), then columns (the
 * shop's description where the newsletter was, the pages, categories and
 * social links) and the accent copyright bar. Anything empty is left out;
 * no newsletter, service or account links, no credit line.
 */
export function VoltFooter({ shop, mode, products, about }: { shop: TemplateShop; mode: TemplateMode; products: readonly GridItem[]; about: boolean }) {
  const t = useTranslations("TemplateShop.volt")
  const ta = useTranslations("Public.about")
  const tc = useTranslations("Categories")
  const inert = mode === "preview"
  const chat = shopChatLink(shop.whatsappNumber, mode)
  const catalog = catalogPath("volt", shop.slug)
  const categories = categoryCounts(shop.categories, products)
  const socials = about ? SOCIAL_NETWORKS.flatMap((n) => (shop.socials?.[n] ? [{ network: n, handle: shop.socials[n] as string }] : [])) : []
  const country = shop.country ? countryName(shop.country, shop.language) : null
  const external = { target: "_blank", rel: "noopener noreferrer nofollow", tabIndex: inert ? -1 : undefined }

  const boxes: { key: string; icon: ReactNode; title: string; body: ReactNode }[] = [
    ...(shop.city && country
      ? [
          {
            key: "place",
            icon: <MapPinIcon className="size-7" aria-hidden />,
            title: t("boxes.place"),
            body: (
              <a href={inert ? undefined : mapLink(shop.city, country)} {...external} className={FOOTER_LINK}>
                {shop.city}, {country}
              </a>
            ),
          },
        ]
      : []),
    ...(chat
      ? [
          {
            key: "chat",
            icon: <WhatsAppIcon className="size-7" />,
            title: t("boxes.chat"),
            body: (
              <a href={inert ? undefined : chat} {...external} className={FOOTER_LINK}>
                {t("chat")}
              </a>
            ),
          },
        ]
      : []),
    ...(about && shop.openingHours ? [{ key: "hours", icon: <ClockIcon className="size-7" aria-hidden />, title: t("boxes.hours"), body: <span className="whitespace-pre-line">{shop.openingHours}</span> }] : []),
    ...(about && shop.deliveryAreas ? [{ key: "delivery", icon: <TruckIcon className="size-7" aria-hidden />, title: ta("delivery"), body: <span className="whitespace-pre-line">{shop.deliveryAreas}</span> }] : []),
  ]
  const columns = [
    shop.description ? { key: "about", title: t("aboutShop", { shop: shop.name }), body: <p className="leading-[30px] text-volt-mute">{shop.description}</p> } : null,
    {
      key: "pages",
      title: t("pages"),
      body: (
        <ul className="flex flex-col">
          {(["shop", "bundles", "about", "contact"] as const).filter((page) => page !== "bundles" || shop.hasBundles).map((page) => (
            <li key={page}>
              <VoltLink href={`/${shop.slug}/${page}`} mode={mode} className={FOOTER_LINK}>
                {t(`nav.${page}`)}
              </VoltLink>
            </li>
          ))}
        </ul>
      ),
    },
    categories.length > 0
      ? {
          key: "categories",
          title: t("categories"),
          body: (
            <ul className="flex flex-col">
              {categories.map(({ category }) => (
                <li key={category}>
                  <VoltLink href={`${catalog}?cat=${category}#products`} mode={mode} className={FOOTER_LINK}>
                    {tc(category)}
                  </VoltLink>
                </li>
              ))}
            </ul>
          ),
        }
      : null,
    socials.length > 0
      ? {
          key: "social",
          title: t("followUs"),
          body: (
            <ul className="flex flex-col">
              {socials.map(({ network, handle }) => {
                const Icon = SOCIAL_ICON[network]
                return (
                  <li key={network}>
                    <a href={inert ? undefined : socialUrl(network, handle)} {...external} aria-label={`${ta(`networks.${network}`)} ${ta("opensNewTab")}`} className={cn(FOOTER_LINK, "gap-2")}>
                      <Icon className="size-4" />
                      {ta(`networks.${network}`)}
                    </a>
                  </li>
                )
              })}
            </ul>
          ),
        }
      : null,
  ].filter((c) => c !== null)

  return (
    <footer className="mt-auto">
      <div className="bg-volt-ink">
        <div className={cn(VOLT_COLUMN, "py-12")}>
          {boxes.length > 0 ? (
            <ul className="mb-12 grid gap-4 rounded-[10px] bg-white/[0.03] @volt-md/shop:grid-cols-2 @volt-xl/shop:grid-cols-4">
              {boxes.map((box) => (
                <li key={box.key} className="p-6">
                  <span className="mb-4 flex size-[70px] items-center justify-center rounded-full bg-volt-hot text-white">{box.icon}</span>
                  <h2 className={cn("mb-2 text-2xl font-medium text-white", VOLT_HEAD)}>{box.title}</h2>
                  <div className="text-volt-mute">{box.body}</div>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="grid gap-10 @volt-md/shop:grid-cols-2 @volt-xl/shop:grid-cols-4">
            {columns.map((column) => (
              <div key={column.key}>
                <h2 className={FOOTER_TITLE}>{column.title}</h2>
                {column.body}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="bg-primary py-6 text-primary-foreground">
        <div className={VOLT_COLUMN}>
          <p className="text-center @volt-md/shop:text-left">{t("copyright", { year: new Date().getFullYear(), shop: shop.name })}</p>
        </div>
      </div>
    </footer>
  )
}

"use client"

import { CopyrightIcon, SearchIcon, Share2Icon } from "lucide-react"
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
import type { TemplateMode, TemplateShop } from "../types"
import { METRO_TITLE } from "./fonts"
import { MenuLinesIcon, SOCIAL_ICON } from "./metro-icons"

/** The page column: the original's 1440px container with a 16px gutter. */
export const METRO_COLUMN = "mx-auto w-full max-w-[1440px] px-4"

/** The dropdown rows (the original's ink menus): grey text, a grey underline, white on hover. */
const MENU_ROW =
  "block border-b border-b-gray-400 px-4 py-1 text-gray-400 duration-300 hover:border-b-white hover:text-white focus-visible:text-white focus-visible:outline-none"

/** Metro's menu pages, in the original's order. */
const METRO_PAGES = ["home", "shop", "bundles", "about", "contact"] as const
export type MetroPage = (typeof METRO_PAGES)[number]

/** At most this many search results (the original lists every match in a 384px scroll box). */
const SEARCH_RESULTS_MAX = 20

/** A link inside the shop: inert in previews. */
function ShopLink({
  href,
  mode,
  className,
  children,
  onClick,
  current,
}: {
  href: string
  mode: TemplateMode
  className?: string
  children: ReactNode
  onClick?: () => void
  /** This is the page being shown. */
  current?: boolean
}) {
  if (mode === "preview") return <span className={className}>{children}</span>
  return (
    <Link href={href} className={className} onClick={onClick} aria-current={current ? "page" : undefined}>
      {children}
    </Link>
  )
}

/**
 * The shop's image the Metro way (CLAUDE.md "Shop templates": "logo"): the
 * original's 80px-wide logo slot, uncropped, then the shop's name; just the
 * name when there's no image.
 */
export function MetroShopMark({ shop }: { shop: TemplateShop }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      {shop.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
        <img src={shop.logoUrl} alt="" className="max-h-14 w-20 shrink-0 object-contain" />
      ) : null}
      <span className={cn(METRO_TITLE, "truncate text-lg font-bold text-primary")}>{shop.name}</span>
    </span>
  )
}

/**
 * Metro's header, the original template's two bars:
 * - Top (sticky, 80px, white, bottom border): the shop's mark on the left,
 *   Share where the nav links were (the original's link style: #767676,
 *   underline and bold on hover).
 * - Below (#F5F5F3, 96px from 960px): "Shop by Category" (the original's
 *   ink menu, the shop's categories → the category filter); the search bar
 *   (white, 600px, 50px, rounded-xl) with its live result list (the shop's
 *   products by name, tap to open, no results page); "Chat on WhatsApp"
 *   where the account and cart icons were.
 * Nav links, the account menu, the cart and the floating buttons are left
 * out (docs/shop-templates.md "Scope").
 */
export function MetroHeader({
  shop,
  mode,
  categories,
  products,
  currency,
  current = null,
}: {
  /** The menu page being shown (bold and underlined); null on a product page. */
  current?: MetroPage | null
  shop: TemplateShop
  mode: TemplateMode
  /** Categories with visible products (two or more to show the menu). */
  categories: readonly Category[]
  /** The shop's visible products, for the search (two or more to show it). */
  products: readonly GridItem[]
  currency: Currency
}) {
  const t = useTranslations("TemplateShop.metro")
  const share = useShare()
  const inert = mode === "preview"
  const chat = shopChatLink(shop.whatsappNumber, mode)
  const links = METRO_PAGES.filter((page) => page !== "bundles" || shop.hasBundles).map((page) => ({ page, href: page === "home" ? `/${shop.slug}` : `/${shop.slug}/${page}`, label: t(`nav.${page}`) }))
  const root = useRef<HTMLDivElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    // `contents`: the sticky header sticks to the page, and the drawer mounts here, inside the look's colours.
    <div ref={root} className="contents">
      <header className="sticky top-0 z-40 h-20 w-full border-b border-b-gray-200 bg-white">
        <div className="relative mx-auto h-full max-w-[1440px] px-4">
          <div className="flex h-full items-center justify-between gap-4">
            <ShopLink href={`/${shop.slug}`} mode={mode} className="min-w-0 focus-visible:outline-2 focus-visible:outline-ring">
              <MetroShopMark shop={shop} />
            </ShopLink>
            {/* The original's menu: grey links between dividers; the current page bold and underlined. */}
            <nav aria-label={t("headerLabel")} className="hidden @metro-md/shop:block">
              <ul className="flex items-center gap-2">
                {links.map(({ page, href, label }) => (
                  <li key={page} className="border-r-2 border-r-gray-300 last:border-r-0">
                    <ShopLink
                      href={href}
                      mode={mode}
                      current={page === current}
                      className={cn(
                        "flex h-6 min-w-20 items-center justify-center px-4 text-base decoration-1 underline-offset-4 duration-300 hover:font-bold hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring @metro-lg/shop:px-8",
                        page === current ? "font-semibold text-black underline" : "font-normal text-metro-grey",
                      )}
                    >
                      {label}
                    </ShopLink>
                  </li>
                ))}
              </ul>
            </nav>
            <button
              type="button"
              tabIndex={inert ? -1 : undefined}
              onClick={() => (inert ? undefined : setMenuOpen(true))}
              aria-label={t("openMenu")}
              aria-expanded={menuOpen}
              className="flex size-11 shrink-0 items-center justify-center text-primary focus-visible:outline-2 focus-visible:outline-ring @metro-md/shop:hidden"
            >
              <MenuLinesIcon className="size-7" />
            </button>
          </div>
        </div>
      </header>

      {/* Phones: the original's dark slide-in menu. */}
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" container={root} className="w-[80%] max-w-sm border-0 bg-primary p-6 text-gray-200 [&_[data-slot=button]]:text-gray-200">
          <SheetTitle className="text-gray-200">
            <span className={cn(METRO_TITLE, "block truncate text-xl font-bold")}>{shop.name}</span>
          </SheetTitle>
          <nav aria-label={t("headerLabel")}>
            <ul className="flex flex-col gap-1">
              {links.map(({ page, href, label }) => (
                <li key={page}>
                  <ShopLink
                    href={href}
                    mode={mode}
                    current={page === current}
                    onClick={() => setMenuOpen(false)}
                    className={cn("flex min-h-11 items-center text-lg underline-offset-4 duration-300 hover:text-white hover:underline", page === current ? "font-bold text-white underline" : "text-gray-200")}
                  >
                    {label}
                  </ShopLink>
                </li>
              ))}
            </ul>
          </nav>
        </SheetContent>
      </Sheet>

      <div className="relative w-full bg-metro-soft">
        <div className="relative mx-auto max-w-[1440px]">
          <div className="flex h-full w-full flex-col items-start justify-between px-4 pb-4 @metro-lg/shop:h-24 @metro-lg/shop:flex-row @metro-lg/shop:items-center @metro-lg/shop:pb-0">
            {categories.length > 1 ? <CategoryMenu categories={categories} slug={shop.slug} mode={mode} /> : <span className="h-14" />}
            {products.length > 1 ? <SearchBar products={products} slug={shop.slug} currency={currency} inert={inert} /> : null}
            {/* Where the original had its account and cart icons. */}
            <div className="mt-2 flex flex-wrap items-center gap-x-5 pr-6 @metro-lg/shop:mt-0">
              {chat ? (
                <a
                  href={inert ? undefined : chat}
                  target="_blank"
                  rel="noopener noreferrer"
                  tabIndex={inert ? -1 : undefined}
                  className="flex min-h-11 items-center gap-2 text-[14px] text-primary focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <WhatsAppIcon className="size-4" />
                  {t("chat")}
                </a>
              ) : null}
              <button
                type="button"
                tabIndex={inert ? -1 : undefined}
                onClick={() => (inert ? undefined : void share({ title: shop.name, url: mode === "demo" ? window.location.href : shopUrl(shop.slug) }))}
                className="flex min-h-11 items-center gap-2 text-[14px] text-primary focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Share2Icon className="size-4" aria-hidden />
                {t("shareShop")}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/** "Shop by Category": the original's trigger and ink list (it rises into place), closed on a pick, outside tap or Escape. */
function CategoryMenu({ categories, slug, mode }: { categories: readonly Category[]; slug: string; mode: TemplateMode }) {
  const t = useTranslations("TemplateShop.metro")
  const tc = useTranslations("Categories")
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("pointerdown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointerdown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  return (
    <div ref={root}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        tabIndex={mode === "preview" ? -1 : undefined}
        onClick={() => setOpen((v) => !v)}
        className="flex h-14 cursor-pointer items-center gap-2 text-primary focus-visible:outline-2 focus-visible:outline-ring"
      >
        <MenuLinesIcon className="size-5" />
        <span className="text-[14px] font-normal">{t("shopByCategory")}</span>
      </button>
      {open ? (
        <ul id={id} className="absolute top-36 left-4 z-50 h-auto w-auto bg-primary p-4 pb-6 text-metro-grey motion-safe:animate-metro-rise">
          {categories.map((category) => (
            <li key={category}>
              <ShopLink href={`${catalogPath("metro", slug)}?cat=${category}#products`} mode={mode} className={MENU_ROW} onClick={() => setOpen(false)}>
                {tc(category)}
              </ShopLink>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

/**
 * The original's search bar and live list: matches by name (accents and
 * case ignored), each row a 112px grey card with the photo, the name, the
 * category and the price; tapping opens the product. No results page.
 */
function SearchBar({ products, slug, currency, inert }: { products: readonly GridItem[]; slug: string; currency: Currency; inert: boolean }) {
  const t = useTranslations("TemplateShop.metro")
  const tc = useTranslations("Categories")
  const locale = useLocale()
  const [query, setQuery] = useState("")
  const root = useRef<HTMLDivElement>(null)
  const id = useId()
  const key = searchKey(query)
  const matches = key ? products.filter((p) => searchKey(p.name).includes(key)).slice(0, SEARCH_RESULTS_MAX) : []

  useEffect(() => {
    if (!key) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setQuery("")
    }
    document.addEventListener("pointerdown", onDown)
    return () => document.removeEventListener("pointerdown", onDown)
  }, [key])

  return (
    <div
      ref={root}
      role="search"
      className="relative flex h-[50px] w-full items-center justify-between gap-2 rounded-xl bg-white px-6 text-base text-primary focus-within:outline-2 focus-within:outline-ring @metro-lg/shop:w-[600px]"
    >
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
        className="h-full flex-1 bg-transparent outline-none placeholder:text-[14px] placeholder:text-metro-placeholder"
      />
      <SearchIcon className="size-5 shrink-0" aria-hidden />
      {key ? (
        <div id={`${id}-list`} className="no-scrollbar absolute top-16 left-0 z-50 mx-auto h-96 w-full cursor-pointer overflow-y-scroll bg-white shadow-2xl">
          {matches.length === 0 ? (
            <p className="p-4 text-sm text-metro-grey" role="status">
              {t("searchEmpty")}
            </p>
          ) : (
            <ul aria-label={t("searchResults")}>
              {matches.map((p) => (
                <li key={p._id}>
                  <Link
                    href={`/${slug}/${p._id}`}
                    onClick={() => setQuery("")}
                    className="mb-3 flex h-28 max-w-[600px] items-center gap-3 bg-gray-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    {p.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
                      <img src={p.coverUrl} alt="" className="h-full w-24 shrink-0 object-cover" />
                    ) : (
                      <span className="h-full w-24 shrink-0 bg-metro-soft-2" />
                    )}
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="truncate text-lg font-semibold">{p.name}</span>
                      <span className="text-xs">{tc(p.category)}</span>
                      <span className="text-sm">
                        {t("priceLabel")} <span className="font-semibold text-primary">{formatMoney(p.sale ? p.sale.price : p.price, currency, locale)}</span>
                      </span>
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

/**
 * Metro's footer, the original template's (#F5F5F3, py-20, a 6-column
 * grid from 1280px):
 * - "More about {shop}": the description and round ink social icons;
 * - "Shop": the shop's categories;
 * - "Contact": WhatsApp and the city, where "Your account" was.
 * Then the copyright line. The newsletter, payment logos, account links
 * and the credit line are left out (docs/shop-templates.md "Scope").
 */
export function MetroFooter({
  shop,
  mode,
  categories,
  about,
}: {
  shop: TemplateShop
  mode: TemplateMode
  categories: readonly Category[]
  about: boolean
}) {
  const t = useTranslations("TemplateShop.metro")
  const ta = useTranslations("Public.about")
  const tc = useTranslations("Categories")
  const inert = mode === "preview"
  const chat = shopChatLink(shop.whatsappNumber, mode)
  const socials = about ? SOCIAL_NETWORKS.flatMap((n) => (shop.socials?.[n] ? [{ network: n, handle: shop.socials[n] as string }] : [])) : []
  const place = shop.city && shop.country ? `${shop.city}, ${countryName(shop.country, shop.language)}` : null
  const LINK = "font-[family-name:var(--font-metro-title)] text-base text-metro-light decoration-gray-500 decoration-1 underline-offset-2 duration-300 hover:text-black hover:underline"

  return (
    <footer>
      <div className="w-full bg-metro-soft py-20">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-10 px-4 @metro-md/shop:grid-cols-2 @metro-xl/shop:grid-cols-6">
          <div className="col-span-2">
            <h2 className="mb-6 text-xl font-semibold">{t("moreAbout", { shop: shop.name })}</h2>
            <div className="flex flex-col gap-6">
              {shop.description ? <p className="w-full text-base @metro-xl/shop:w-[80%]">{shop.description}</p> : null}
              {socials.length > 0 ? (
                <ul className="flex items-center gap-2">
                  {socials.map(({ network, handle }) => {
                    const Icon = SOCIAL_ICON[network]
                    return (
                      <li key={network}>
                        <a
                          href={inert ? undefined : socialUrl(network, handle)}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          tabIndex={inert ? -1 : undefined}
                          aria-label={`${ta(`networks.${network}`)} ${ta("opensNewTab")}`}
                          className="flex size-7 cursor-pointer items-center justify-center rounded-full bg-primary text-lg text-gray-100 duration-300 hover:bg-black hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          <Icon className="size-4" />
                        </a>
                      </li>
                    )
                  })}
                </ul>
              ) : null}
            </div>
          </div>
          {categories.length > 0 ? (
            <nav aria-labelledby="metro-footer-shop">
              <h2 id="metro-footer-shop" className="mb-6 text-xl font-semibold">
                {t("shop")}
              </h2>
              <ul className="flex flex-col gap-2">
                {categories.map((category) => (
                  <li key={category}>
                    <ShopLink href={`${catalogPath("metro", shop.slug)}?cat=${category}#products`} mode={mode} className={LINK}>
                      {tc(category)}
                    </ShopLink>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
          {chat || place ? (
            <div>
              <h2 className="mb-6 text-xl font-semibold">{t("contact")}</h2>
              <ul className="flex flex-col gap-2">
                {chat ? (
                  <li>
                    <a href={inert ? undefined : chat} target="_blank" rel="noopener noreferrer" tabIndex={inert ? -1 : undefined} className={LINK}>
                      {t("chat")}
                    </a>
                  </li>
                ) : null}
                {place ? <li className="font-[family-name:var(--font-metro-title)] text-base text-metro-light">{place}</li> : null}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
      <div className="w-full bg-metro-soft">
        <div className="mx-auto max-w-[1440px] border-t pt-10 pb-20">
          <p className="flex justify-center text-center text-sm font-normal text-metro-light @metro-md/shop:items-center">
            <CopyrightIcon className="mt-[2px] mr-px hidden size-3.5 @metro-md/shop:mt-0 @metro-md/shop:inline-flex" aria-hidden />
            {t("copyright", { year: new Date().getFullYear(), shop: shop.name })}
          </p>
        </div>
      </div>
    </footer>
  )
}

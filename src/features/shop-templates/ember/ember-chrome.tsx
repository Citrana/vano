"use client"

import { ClockIcon, HouseIcon, MapPinIcon, MenuIcon, SearchIcon, Share2Icon, TruckIcon } from "lucide-react"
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
import { EMBER_COLUMN } from "./fonts"

/** Ember's menu pages, in the original's order. */
const EMBER_PAGES = ["home", "shop", "bundles", "about", "contact"] as const
export type EmberPage = (typeof EMBER_PAGES)[number]

const SEARCH_RESULTS_MAX = 20

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

/** A link inside the shop: inert in previews. */
export function EmberLink({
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

/** The shop's logo, uncropped in the original's logo slot; its name when there's none. */
function ShopMark({ shop, overlay }: { shop: TemplateShop; overlay: boolean }) {
  if (shop.logoUrl) {
    return (
      <span className={cn("flex h-12 max-w-36 items-center", overlay && "rounded-sm bg-white/90 px-2")}>
        {/* eslint-disable-next-line @next/next/no-img-element -- Convex storage URL */}
        <img src={shop.logoUrl} alt={shop.name} className="max-h-10 max-w-full object-contain" />
      </span>
    )
  }
  return <span className="block max-w-56 truncate text-2xl font-bold italic">{shop.name}</span>
}

/**
 * Ember's header, the original template's two rows: the shop's mark, the
 * round search field and the contact icons; then the square categories
 * button, the uppercase menu and the home icon. On the home page it lies
 * over the slider in white (`overlay`); elsewhere it is white with a soft
 * shadow. On phones the menu button opens a side sheet.
 */
export function EmberHeader({
  shop,
  mode,
  categories,
  products,
  currency,
  current = null,
  overlay = false,
}: {
  shop: TemplateShop
  mode: TemplateMode
  /** Categories with visible products. */
  categories: readonly Category[]
  /** The shop's visible products, for the search (two or more to show it). */
  products: readonly GridItem[]
  currency: Currency
  /** The menu page being shown; null on a product page. */
  current?: EmberPage | null
  overlay?: boolean
}) {
  const t = useTranslations("TemplateShop.ember")
  const tc = useTranslations("Categories")
  const share = useShare()
  const inert = mode === "preview"
  const chat = shopChatLink(shop.whatsappNumber, mode)
  const links = EMBER_PAGES.filter((page) => page !== "bundles" || shop.hasBundles).map((page) => ({ page, href: page === "home" ? `/${shop.slug}` : `/${shop.slug}/${page}`, label: t(`nav.${page}`) }))
  const root = useRef<HTMLDivElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)

  const icon = cn("flex size-11 items-center justify-center duration-300 hover:text-primary", FOCUS)

  return (
    // `contents`: the drawer mounts here, inside the look's colours.
    <div ref={root} className="contents">
      <header
        className={cn(
          "w-full",
          overlay ? "absolute inset-x-0 top-0 z-30 text-white" : "relative z-30 bg-white text-ember-ink shadow-[0_2px_10px_rgba(36,37,38,0.08)]",
        )}
      >
        <div className={cn(!overlay && "border-b border-ember-line")}>
          <div className={cn(EMBER_COLUMN, "flex min-h-20 flex-wrap items-center justify-between gap-x-4 py-2")}>
            <EmberLink href={`/${shop.slug}`} mode={mode} className={cn("min-w-0 flex-1 @3xl/shop:w-56 @3xl/shop:flex-none", FOCUS)}>
              <ShopMark shop={shop} overlay={overlay} />
            </EmberLink>
            {products.length > 1 ? (
              <div className="order-last w-full pb-2 @3xl/shop:order-none @3xl/shop:w-auto @3xl/shop:max-w-[387px] @3xl/shop:flex-1 @3xl/shop:pb-0">
                <SearchBar products={products} slug={shop.slug} currency={currency} inert={inert} />
              </div>
            ) : null}
            <div className="flex items-center justify-end @3xl/shop:w-56">
              {chat ? (
                <a href={inert ? undefined : chat} target="_blank" rel="noopener noreferrer" tabIndex={inert ? -1 : undefined} aria-label={t("chat")} className={icon}>
                  <WhatsAppIcon className="size-4" />
                </a>
              ) : null}
              <button
                type="button"
                tabIndex={inert ? -1 : undefined}
                onClick={() => (inert ? undefined : void share({ title: shop.name, url: mode === "demo" ? window.location.href : shopUrl(shop.slug) }))}
                aria-label={t("shareShop")}
                className={icon}
              >
                <Share2Icon className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        </div>
        <div className={cn(EMBER_COLUMN, "flex h-16 items-center justify-between gap-4 @3xl/shop:h-20")}>
          <button
            type="button"
            tabIndex={inert ? -1 : undefined}
            onClick={() => (inert ? undefined : setMenuOpen(true))}
            aria-label={t("openMenu")}
            aria-expanded={menuOpen}
            className={cn("flex size-11 shrink-0 items-center justify-center bg-primary text-primary-foreground @3xl/shop:size-[34px]", FOCUS)}
          >
            <MenuIcon className="size-4" aria-hidden />
          </button>
          <nav aria-label={t("headerLabel")} className="hidden @3xl/shop:block">
            <ul className="flex items-center gap-2">
              {links.map(({ page, href, label }) => (
                <li key={page}>
                  <EmberLink
                    href={href}
                    mode={mode}
                    current={page === current}
                    className={cn("flex min-h-11 items-center px-3 text-xs font-bold tracking-wide uppercase duration-300 hover:text-primary", page === current && !overlay && "text-primary", FOCUS)}
                  >
                    {label}
                  </EmberLink>
                </li>
              ))}
            </ul>
          </nav>
          <EmberLink href={`/${shop.slug}`} mode={mode} label={t("nav.home")} className={cn(icon, current === "home" && "text-primary")}>
            <HouseIcon className="size-4" aria-hidden />
          </EmberLink>
        </div>
      </header>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" container={root} className="w-[80%] max-w-xs gap-6 overflow-y-auto bg-white p-6 text-ember-ink">
          <SheetTitle>
            <span className="block truncate text-lg font-bold">{shop.name}</span>
          </SheetTitle>
          <nav aria-label={t("headerLabel")}>
            <ul>
              {links.map(({ page, href, label }) => (
                <li key={page} className="border-b border-ember-line">
                  <EmberLink
                    href={href}
                    mode={mode}
                    current={page === current}
                    onClick={() => setMenuOpen(false)}
                    className={cn("flex min-h-11 items-center text-xs font-bold tracking-wide uppercase hover:text-primary", page === current && "text-primary")}
                  >
                    {label}
                  </EmberLink>
                </li>
              ))}
            </ul>
          </nav>
          {categories.length > 0 ? (
            <nav aria-label={t("categories")}>
              <h2 className="mb-2 text-sm font-bold uppercase">{t("categories")}</h2>
              <ul>
                {categories.map((category) => (
                  <li key={category}>
                    <EmberLink
                      href={`${catalogPath("ember", shop.slug)}?cat=${category}#products`}
                      mode={mode}
                      onClick={() => setMenuOpen(false)}
                      className="flex min-h-11 items-center text-sm text-ember-grey hover:text-primary"
                    >
                      {tc(category)}
                    </EmberLink>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  )
}

/** The original's round search field, with a live list of matches by name (tap to open; no results page). */
function SearchBar({ products, slug, currency, inert }: { products: readonly GridItem[]; slug: string; currency: Currency; inert: boolean }) {
  const t = useTranslations("TemplateShop.ember")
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
      className="relative flex h-11 w-full items-center gap-2 rounded-full bg-ember-soft px-5 text-ember-ink focus-within:outline-2 focus-within:outline-ring"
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
        className="h-full min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-ember-grey"
      />
      <SearchIcon className="size-4 shrink-0" aria-hidden />
      {key ? (
        <div id={`${id}-list`} className="absolute top-12 left-0 z-50 max-h-96 w-full overflow-y-auto border border-ember-line bg-white shadow-float">
          {matches.length === 0 ? (
            <p className="p-4 text-sm text-ember-grey" role="status">
              {t("searchEmpty")}
            </p>
          ) : (
            <ul aria-label={t("searchResults")}>
              {matches.map((p) => (
                <li key={p._id} className="border-b border-ember-line last:border-b-0">
                  <Link href={`/${slug}/${p._id}`} onClick={() => setQuery("")} className="flex items-center gap-3 p-2 hover:bg-ember-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                    <span className="flex size-14 shrink-0 items-center justify-center bg-ember-soft">
                      {p.coverUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
                        <img src={p.coverUrl} alt="" className="max-h-full max-w-full object-contain" />
                      ) : null}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-semibold">{p.name}</span>
                      <span className="text-xs font-semibold text-primary">{formatMoney(p.sale ? p.sale.price : p.price, currency, locale)}</span>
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

const FOOTER_TITLE = "mb-3 text-base font-semibold text-white"
const FOOTER_LINK = "inline-flex min-h-8 items-center text-xs text-neutral-400 duration-300 hover:text-white focus-visible:outline-2 focus-visible:outline-white"

/**
 * Ember's footer, the original's black one: "Contact Us" (city on Google
 * Maps, WhatsApp, hours, delivery, social icons), "Shop" (the menu pages),
 * "Categories", and the shop's description where the newsletter was; then
 * the copyright line. Empty columns are left out; no payment icons.
 */
export function EmberFooter({ shop, mode, categories, about }: { shop: TemplateShop; mode: TemplateMode; categories: readonly Category[]; about: boolean }) {
  const t = useTranslations("TemplateShop.ember")
  const ta = useTranslations("Public.about")
  const tc = useTranslations("Categories")
  const inert = mode === "preview"
  const chat = shopChatLink(shop.whatsappNumber, mode)
  const socials = about ? SOCIAL_NETWORKS.flatMap((n) => (shop.socials?.[n] ? [{ network: n, handle: shop.socials[n] as string }] : [])) : []
  const country = shop.country ? countryName(shop.country, shop.language) : null
  const external = { target: "_blank", rel: "noopener noreferrer nofollow", tabIndex: inert ? -1 : undefined }

  return (
    <footer className="mt-auto bg-black">
      <div className={cn(EMBER_COLUMN, "grid gap-10 py-20 @xl/shop:grid-cols-2 @5xl/shop:grid-cols-[1.3fr_0.7fr_0.7fr_1.3fr]")}>
        <div>
          <h2 className={FOOTER_TITLE}>{t("contactUs")}</h2>
          <ul className="flex flex-col gap-1 text-xs text-neutral-400">
            {shop.city && country ? (
              <li>
                <a href={inert ? undefined : mapLink(shop.city, country)} {...external} className={cn(FOOTER_LINK, "gap-2")}>
                  <MapPinIcon className="size-3.5" aria-hidden />
                  {shop.city}, {country}
                </a>
              </li>
            ) : null}
            {chat ? (
              <li>
                <a href={inert ? undefined : chat} {...external} className={cn(FOOTER_LINK, "gap-2")}>
                  <WhatsAppIcon className="size-3.5" />
                  {t("chat")}
                </a>
              </li>
            ) : null}
            {about && shop.openingHours ? (
              <li className="flex min-h-8 items-center gap-2">
                <ClockIcon className="size-3.5 shrink-0" aria-hidden />
                <span className="whitespace-pre-line">{shop.openingHours}</span>
              </li>
            ) : null}
            {about && shop.deliveryAreas ? (
              <li className="flex min-h-8 items-center gap-2">
                <TruckIcon className="size-3.5 shrink-0" aria-hidden />
                <span className="whitespace-pre-line">{shop.deliveryAreas}</span>
              </li>
            ) : null}
          </ul>
          {socials.length > 0 ? (
            <ul className="mt-3 flex gap-1">
              {socials.map(({ network, handle }) => {
                const Icon = SOCIAL_ICON[network]
                return (
                  <li key={network}>
                    <a
                      href={inert ? undefined : socialUrl(network, handle)}
                      {...external}
                      aria-label={`${ta(`networks.${network}`)} ${ta("opensNewTab")}`}
                      className="flex size-9 items-center justify-center text-neutral-400 duration-300 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
                    >
                      <Icon className="size-4" />
                    </a>
                  </li>
                )
              })}
            </ul>
          ) : null}
        </div>
        <nav aria-label={t("shop")}>
          <h2 className={FOOTER_TITLE}>{t("shop")}</h2>
          <ul>
            {(["shop", "bundles", "about", "contact"] as const).filter((page) => page !== "bundles" || shop.hasBundles).map((page) => (
              <li key={page}>
                <EmberLink href={`/${shop.slug}/${page}`} mode={mode} className={FOOTER_LINK}>
                  {t(`nav.${page}`)}
                </EmberLink>
              </li>
            ))}
          </ul>
        </nav>
        {categories.length > 0 ? (
          <nav aria-label={t("categories")}>
            <h2 className={FOOTER_TITLE}>{t("categories")}</h2>
            <ul>
              {categories.map((category) => (
                <li key={category}>
                  <EmberLink href={`${catalogPath("ember", shop.slug)}?cat=${category}#products`} mode={mode} className={FOOTER_LINK}>
                    {tc(category)}
                  </EmberLink>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        {shop.description ? (
          <div>
            <h2 className={FOOTER_TITLE}>{t("aboutShop", { shop: shop.name })}</h2>
            <p className="text-xs leading-relaxed text-neutral-400">{shop.description}</p>
          </div>
        ) : null}
      </div>
      <div className={cn(EMBER_COLUMN, "pb-6")}>
        <p className="text-xs text-neutral-400">
          {t.rich("copyright", {
            year: new Date().getFullYear(),
            shop: shop.name,
            name: (chunks) => <span className="font-semibold text-white">{chunks}</span>,
          })}
        </p>
      </div>
    </footer>
  )
}

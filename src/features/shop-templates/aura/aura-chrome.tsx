"use client"

import { ArrowLeftIcon, MenuIcon, SearchIcon, Share2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useRef, useState, type FormEvent, type ReactNode } from "react"
import { cn } from "cn"
import type { Category } from "../../../../convex/lib/catalog"
import { SOCIAL_NETWORKS, socialUrl } from "../../../../convex/lib/shopInfo"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { SEARCH_MAX } from "@/features/public/filters/shop-filters"
import { useShare } from "@/features/public/use-share"
import { WhatsAppIcon } from "@/features/public/whatsapp-icon"
import { countryName } from "@/features/shop/countries"
import { shopUrl } from "@/lib/site"
import { shopChatLink } from "../chat-link"
import { SOCIAL_ICON } from "../social-icons"
import type { TemplateMode, TemplateShop } from "../types"

/** The page column with the original's 24px side margin. */
export const AURA_COLUMN = "mx-auto w-full max-w-7xl"
export const AURA_GUTTER = "px-4 @min-[40rem]/shop:px-6"

const PAGES = ["home", "shop", "bundles", "about", "contact"] as const
export type AuraPage = (typeof PAGES)[number]

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

/** A link inside the shop: inert in previews. */
export function AuraLink({
  href,
  mode,
  className,
  children,
  label,
  current,
  onClick,
}: {
  href: string
  mode: TemplateMode
  className?: string
  children: ReactNode
  label?: string
  current?: boolean
  onClick?: () => void
}) {
  if (mode === "preview") return <span className={className}>{children}</span>
  return (
    <Link href={href} aria-label={label} aria-current={current ? "page" : undefined} onClick={onClick} className={cn(className, FOCUS)}>
      {children}
    </Link>
  )
}

/** The shop's image uncropped where the original had its wordmark; the shop's name without one. */
export function AuraShopMark({ shop }: { shop: TemplateShop }) {
  if (shop.logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
    return <img src={shop.logoUrl} alt={shop.name} className="max-h-12 max-w-40 object-contain" />
  }
  return <span className="block truncate text-2xl font-semibold text-slate-700 @min-[40rem]/shop:text-4xl">{shop.name}</span>
}

/** The original's grey search pill: the Shop page filtered by the words. */
function Search({ slug, mode, className, onSent }: { slug: string; mode: TemplateMode; className?: string; onSent?: () => void }) {
  const t = useTranslations("TemplateShop.aura")
  const router = useRouter()
  const [query, setQuery] = useState("")
  const inert = mode === "preview"

  function submit(event: FormEvent) {
    event.preventDefault()
    const words = query.trim()
    if (inert || !words) return
    onSent?.()
    router.push(`/${slug}/shop?q=${encodeURIComponent(words)}`)
  }

  return (
    <form role="search" onSubmit={submit} className={cn("items-center gap-2 rounded-full bg-slate-100 px-4 py-3 text-sm focus-within:outline-2 focus-within:outline-ring", className)}>
      <SearchIcon className="size-[18px] shrink-0 text-slate-600" aria-hidden />
      <input
        type="search"
        aria-label={t("searchLabel")}
        placeholder={t("searchPlaceholder")}
        value={query}
        maxLength={SEARCH_MAX}
        tabIndex={inert ? -1 : undefined}
        onChange={(e) => setQuery(e.target.value)}
        className="w-full min-w-0 bg-transparent outline-none placeholder:text-slate-600"
      />
    </form>
  )
}

/**
 * Aura's header, the original's navbar: the shop's mark, then Home / Shop /
 * About / Contact, the search pill (from 1280px), Share where the cart was
 * and a WhatsApp pill where Login was, over a grey rule. On phones the
 * links and the search are in a menu (the original had none).
 */
export function AuraHeader({
  shop,
  mode,
  search,
  current = null,
}: {
  shop: TemplateShop
  mode: TemplateMode
  /** The shop offers search. */
  search: boolean
  current?: AuraPage | null
}) {
  const t = useTranslations("TemplateShop.aura")
  const share = useShare()
  const root = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const inert = mode === "preview"
  const chat = shopChatLink(shop.whatsappNumber, mode)
  const links = PAGES.filter((page) => page !== "bundles" || shop.hasBundles).map((page) => ({ page, href: page === "home" ? `/${shop.slug}` : `/${shop.slug}/${page}`, label: t(`nav.${page}`) }))
  const shareShop = () => (inert ? undefined : void share({ title: shop.name, url: mode === "demo" ? window.location.href : shopUrl(shop.slug) }))

  const whatsapp = (className: string) =>
    chat ? (
      <a
        href={inert ? undefined : chat}
        target="_blank"
        rel="noopener noreferrer"
        tabIndex={inert ? -1 : undefined}
        aria-label={t("chat")}
        className={cn("flex items-center gap-2 rounded-full bg-primary text-primary-foreground transition hover:brightness-90", FOCUS, className)}
      >
        <WhatsAppIcon className="size-4" />
        {t("whatsapp")}
      </a>
    ) : null

  return (
    <div ref={root} className="contents">
      <header className="relative w-full border-b border-gray-300 bg-white">
        <div className={AURA_GUTTER}>
          <div className={cn(AURA_COLUMN, "flex items-center justify-between gap-3 py-4")}>
            <AuraLink href={`/${shop.slug}`} mode={mode} className="min-w-0">
              <AuraShopMark shop={shop} />
            </AuraLink>
            <div className="hidden items-center gap-4 text-slate-600 @min-[48rem]/shop:flex @min-[64rem]/shop:gap-8">
              <nav aria-label={t("headerLabel")}>
                <ul className="flex items-center gap-4 @min-[64rem]/shop:gap-8">
                  {links.map(({ page, href, label }) => (
                    <li key={page}>
                      <AuraLink
                        href={href}
                        mode={mode}
                        current={page === current}
                        className={cn("flex min-h-11 items-center hover:text-slate-900", page === current && "font-medium text-slate-900")}
                      >
                        {label}
                      </AuraLink>
                    </li>
                  ))}
                </ul>
              </nav>
              {search ? <Search slug={shop.slug} mode={mode} className="hidden w-64 @min-[80rem]/shop:flex" /> : null}
              <button type="button" tabIndex={inert ? -1 : undefined} onClick={shareShop} className={cn("flex min-h-11 items-center gap-2", FOCUS)}>
                <Share2Icon className="size-[18px]" aria-hidden />
                {t("share")}
              </button>
              {whatsapp("min-h-11 px-6 @min-[64rem]/shop:px-8")}
            </div>
            <div className="flex shrink-0 items-center gap-1 @min-[48rem]/shop:hidden">
              {whatsapp("min-h-11 px-4 text-sm")}
              <button
                type="button"
                tabIndex={inert ? -1 : undefined}
                onClick={() => (inert ? undefined : setOpen(true))}
                aria-label={t("openMenu")}
                aria-expanded={open}
                className={cn("flex size-11 items-center justify-center text-slate-700", FOCUS)}
              >
                <MenuIcon className="size-6" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" container={root} className="w-[85%] max-w-sm gap-4 p-6">
          <SheetTitle>{t("menuTitle")}</SheetTitle>
          {search ? <Search slug={shop.slug} mode={mode} className="flex" onSent={() => setOpen(false)} /> : null}
          <nav aria-label={t("headerLabel")}>
            <ul className="flex flex-col text-lg text-slate-600">
              {links.map(({ page, href, label }) => (
                <li key={page}>
                  <AuraLink href={href} mode={mode} current={page === current} onClick={() => setOpen(false)} className={cn("flex min-h-11 items-center", page === current && "font-semibold text-slate-900")}>
                    {label}
                  </AuraLink>
                </li>
              ))}
            </ul>
          </nav>
          <button type="button" onClick={shareShop} className={cn("flex min-h-11 items-center gap-2 text-slate-600", FOCUS)}>
            <Share2Icon className="size-[18px]" aria-hidden />
            {t("share")}
          </button>
        </SheetContent>
      </Sheet>
    </div>
  )
}

/**
 * Aura's footer, the original's: the mark, the description and round social
 * buttons; then Products (categories), Website (the menu pages) and Contact
 * (WhatsApp, place, hours), a rule and the copyright line. Only what's filled.
 */
export function AuraFooter({ shop, mode, categories, about }: { shop: TemplateShop; mode: TemplateMode; categories: readonly Category[]; about: boolean }) {
  const t = useTranslations("TemplateShop.aura")
  const ta = useTranslations("Public.about")
  const tc = useTranslations("Categories")
  const inert = mode === "preview"
  const chat = shopChatLink(shop.whatsappNumber, mode)
  const place = shop.city && shop.country ? `${shop.city}, ${countryName(shop.country, shop.language)}` : null
  const hours = about ? shop.openingHours : null
  const socials = [
    ...(about ? SOCIAL_NETWORKS.flatMap((network) => (shop.socials?.[network] ? [{ key: network, href: socialUrl(network, shop.socials[network] as string), label: ta(`networks.${network}`), Icon: SOCIAL_ICON[network] }] : [])) : []),
    ...(chat ? [{ key: "whatsapp", href: chat, label: "WhatsApp", Icon: WhatsAppIcon }] : []),
  ]
  const LINK = "flex min-h-8 items-center hover:underline"
  const HEADING = "mb-3 font-medium text-slate-700 @min-[48rem]/shop:mb-5"

  return (
    <footer className={cn("w-full bg-white", AURA_GUTTER)}>
      <div className={AURA_COLUMN}>
        <div className="flex flex-col items-start justify-between gap-10 border-b border-slate-500/30 py-10 text-slate-500 @min-[48rem]/shop:flex-row">
          <div className="min-w-0">
            <AuraShopMark shop={shop} />
            {shop.description ? <p className="mt-6 max-w-[410px] text-sm">{shop.description}</p> : null}
            {socials.length > 0 ? (
              <ul className="mt-5 flex items-center gap-3">
                {socials.map(({ key, href, label, Icon }) => (
                  <li key={key}>
                    <a
                      href={inert ? undefined : href}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      tabIndex={inert ? -1 : undefined}
                      aria-label={`${label} ${ta("opensNewTab")}`}
                      className={cn("flex size-11 items-center justify-center rounded-full border border-transparent bg-slate-100 text-slate-500 transition hover:border-slate-300 motion-safe:hover:scale-105", FOCUS)}
                    >
                      <Icon className="size-5" />
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <div className="flex w-full flex-wrap justify-between gap-5 text-sm @min-[48rem]/shop:w-[45%]">
            {categories.length > 0 ? (
              <nav aria-label={t("footerProducts")}>
                <h3 className={HEADING}>{t("footerProducts")}</h3>
                <ul className="space-y-1">
                  {categories.map((category) => (
                    <li key={category}>
                      <AuraLink href={`/${shop.slug}/shop?cat=${category}`} mode={mode} className={LINK}>
                        {tc(category)}
                      </AuraLink>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
            <nav aria-label={t("footerWebsite")}>
              <h3 className={HEADING}>{t("footerWebsite")}</h3>
              <ul className="space-y-1">
                {PAGES.filter((page) => page !== "bundles" || shop.hasBundles).map((page) => (
                  <li key={page}>
                    <AuraLink href={page === "home" ? `/${shop.slug}` : `/${shop.slug}/${page}`} mode={mode} className={LINK}>
                      {t(`nav.${page}`)}
                    </AuraLink>
                  </li>
                ))}
              </ul>
            </nav>
            {chat || place || hours ? (
              <div>
                <h3 className={HEADING}>{t("footerContact")}</h3>
                <ul className="space-y-1">
                  {chat ? (
                    <li>
                      <a href={inert ? undefined : chat} target="_blank" rel="noopener noreferrer" tabIndex={inert ? -1 : undefined} className={cn(LINK, FOCUS)}>
                        {t("chat")}
                      </a>
                    </li>
                  ) : null}
                  {place ? <li className="flex min-h-8 items-center">{place}</li> : null}
                  {hours ? <li className="max-w-56 py-1.5 whitespace-pre-line">{hours}</li> : null}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
        <p className="py-4 text-sm text-slate-500">{t("copyright", { year: new Date().getFullYear(), shop: shop.name })}</p>
      </div>
    </footer>
  )
}

/** The title block of Aura's menu pages (the original's "PageTitle": a heading, a line, a green link). */
export function AuraPageTitle({ heading, text, children, back }: { heading: ReactNode; text?: string; children?: ReactNode; back?: { label: string; onClick: () => void } }) {
  return (
    <div className="my-6 flex flex-col gap-1">
      <div className="flex items-center gap-2">
        {back ? (
          <button type="button" onClick={back.onClick} aria-label={back.label} className={cn("flex size-11 items-center justify-center text-slate-500", FOCUS)}>
            <ArrowLeftIcon className="size-5" aria-hidden />
          </button>
        ) : null}
        <h1 className="text-2xl font-semibold text-slate-800">{heading}</h1>
      </div>
      {text || children ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {text ? <p className="text-slate-600">{text}</p> : null}
          {children}
        </div>
      ) : null}
    </div>
  )
}

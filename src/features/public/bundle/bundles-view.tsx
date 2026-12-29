"use client"

import { useQuery } from "convex/react"
import { ArrowLeftIcon, ImageIcon, TagIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Suspense, useEffect, useRef, useState } from "react"
import { cn } from "cn"
import { api } from "../../../../convex/_generated/api"
import { formatMoney, type Currency } from "../../../../convex/lib/money"
import { buttonVariants } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { bundleUrl } from "@/lib/site"
import { useColorLabel } from "@/lib/use-color-label"
import { useIsDesktop } from "@/lib/use-is-desktop"
import { buildBundleMessage, bundleOrderHref } from "@/lib/whatsapp"
import { ColorDots, SizeChips } from "../order-panel"
import { ProductGallery } from "../product-gallery"
import { WhatsAppIcon } from "../whatsapp-icon"
import { canOrder, isLocked, isPicked, optionsReady, remove, restore, select, stillToChoose, type Pick } from "./bundle-selection"

/** A bundle as the Bundles page lists it (`public.shopBySlug` → `bundleDeals`). */
export type BundleDeal = { id: string; name: string; quantity: number; price: number; saving: number; covers: string[] }

type Props = { slug: string; currency: Currency; deals: readonly BundleDeal[]; whatsappNumber?: string }

/**
 * The shop's Bundles page, the same in every template (CLAUDE.md
 * "Bundles"): the list of bundle cards, or, with `?bundle=<id>`, the
 * "choose N" screen. The template only draws the frame around it.
 */
export function BundlesView(props: Props) {
  return (
    <Suspense fallback={null}>
      <Inner {...props} />
    </Suspense>
  )
}

function Inner({ slug, currency, deals, whatsappNumber }: Props) {
  const id = useSearchParams().get("bundle")
  const deal = id ? deals.find((d) => d.id === id) : undefined
  return deal ? <BundlePicker slug={slug} currency={currency} deal={deal} whatsappNumber={whatsappNumber} /> : <BundleCards slug={slug} currency={currency} deals={deals} />
}

function BundleCards({ slug, currency, deals }: { slug: string; currency: Currency; deals: readonly BundleDeal[] }) {
  const t = useTranslations("Public")
  const locale = useLocale()
  const money = (minor: number) => formatMoney(minor, currency, locale)
  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-6 md:py-10" aria-labelledby="bundles-heading">
      <h1 id="bundles-heading" className="font-heading text-2xl font-bold tracking-tight md:text-3xl">
        {t("bundlesTitle")}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("bundlesIntro")}</p>
      {deals.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted-foreground">{t("bundleNoDeals")}</p>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {deals.map((d) => (
            <li key={d.id} className="flex flex-col gap-3 rounded-md bg-muted p-3">
              <div className="grid grid-cols-4 gap-1.5" aria-hidden>
                {d.covers.map((url) => (
                  <div key={url} className="flex aspect-[4/5] items-center justify-center overflow-hidden rounded-[2px] bg-card">
                    {/* eslint-disable-next-line @next/next/no-img-element -- Convex storage URL */}
                    <img src={url} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-0.5">
                <h2 className="font-heading text-lg leading-snug font-semibold">{d.name}</h2>
                <p className="text-sm font-medium tabular-nums">{t("bundleCardPick", { count: d.quantity, price: money(d.price) })}</p>
                <p className="text-sm text-[var(--shop-price,currentColor)] tabular-nums">{t("bundleSaveUpTo", { saving: money(d.saving) })}</p>
              </div>
              <Link
                href={`/${slug}/bundles?bundle=${d.id}`}
                className={buttonVariants({ className: "shop-btn shop-action mt-auto min-h-11 w-full" })}
              >
                {t("bundleChoose", { count: d.quantity })}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function BundlePicker({ slug, currency, deal, whatsappNumber }: { slug: string; currency: Currency; deal: BundleDeal; whatsappNumber?: string }) {
  const t = useTranslations("Public")
  const locale = useLocale()
  const colorName = useColorLabel()
  const isDesktop = useIsDesktop()
  const root = useRef<HTMLElement>(null)
  const [scope, setScope] = useState<HTMLElement | null>(null)
  const offer = useQuery(api.public.bundleOffer, { slug, bundleId: deal.id })
  const [picks, setPicks] = useState<Pick[]>([])
  const [restored, setRestored] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [choice, setChoice] = useState<{ size?: string; color?: string }>({})
  const basket = useQuery(api.public.bundleBasket, picks.length > 0 ? { slug, bundleId: deal.id, items: picks } : "skip")
  const money = (minor: number) => formatMoney(minor, currency, locale)
  const key = `vano.bundle.${slug}.${deal.id}`

  useEffect(() => setScope(root.current?.closest<HTMLElement>("[data-shop-look]") ?? null), [])

  // A selection made earlier in this visit comes back (only products still in the bundle).
  useEffect(() => {
    if (!offer || restored) return
    // Reading the browser's storage once the bundle has loaded: an external system, so it can't be initial state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRestored(true)
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) ?? "[]") as Pick[]
      setPicks(restore(saved, new Set(offer.products.map((p) => p._id)), offer.quantity))
    } catch {
      /* storage may be blocked: start empty */
    }
  }, [offer, restored, key])
  useEffect(() => {
    if (!restored) return
    try {
      sessionStorage.setItem(key, JSON.stringify(picks))
    } catch {
      /* ignore */
    }
  }, [picks, restored, key])

  const quantity = offer?.quantity ?? deal.quantity
  const ready = canOrder(picks, quantity) && basket?.ok === true && basket.ready
  const open = offer?.products.find((p) => p._id === openId) ?? null

  let href: string | null = null
  if (ready && offer && basket?.ok) {
    const message = buildBundleMessage(t, {
      lines: basket.lines.map((l) => ({ ...l, color: l.color ? colorName(l.color) : null, unit: money(l.unit) })),
      bundles: basket.bundles,
      count: quantity,
      bundlePrice: money(offer.price),
      total: money(basket.total),
      saving: basket.saving > 0 ? money(basket.saving) : null,
      url: bundleUrl(slug, deal.id),
      name: deal.name,
    })
    href = bundleOrderHref(message, { whatsappNumber, demo: false, demoNote: t("demoOrderNote") })
  }
  const saving = basket?.ok && basket.ready ? t("bundleYouSave", { saving: money(basket.saving) }) : t("bundleSaveUpTo", { saving: money(deal.saving) })
  const problem = basket && !basket.ok ? t(`bundleProblems.${basket.problem}`) : null

  return (
    <section ref={root} className="mx-auto w-full max-w-5xl px-4 pt-4 pb-40 md:pt-8" aria-labelledby="bundle-heading">
      <Link href={`/${slug}/bundles`} className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground focus-ring">
        <ArrowLeftIcon className="size-4" aria-hidden />
        {t("bundleBack")}
      </Link>
      <h1 id="bundle-heading" className="font-heading text-2xl font-bold tracking-tight md:text-3xl">
        {deal.name}
      </h1>
      <p className="mt-1 text-sm tabular-nums">{t("bundleTitle", { count: deal.quantity, price: money(deal.price) })}</p>
      <p className="text-sm text-[var(--shop-price,currentColor)] tabular-nums">{saving}</p>

      {offer === undefined ? (
        <p className="py-16 text-center text-sm text-muted-foreground">{t("bundleTitleLoading")}</p>
      ) : offer === null ? (
        <p className="py-16 text-center text-sm text-muted-foreground">{t("bundleGone")}</p>
      ) : (
        <ul className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {offer.products.map((p) => {
            const picked = isPicked(picks, p._id)
            const locked = isLocked(picks, quantity, p._id)
            return (
              <li key={p._id}>
                <button
                  type="button"
                  disabled={locked}
                  aria-pressed={picked}
                  aria-label={p.name}
                  onClick={() => {
                    setChoice(picks.find((x) => x.productId === p._id) ?? {})
                    setOpenId(p._id)
                  }}
                  className={cn(
                    "relative flex w-full flex-col gap-1.5 rounded-md bg-muted p-2 text-start focus-ring",
                    picked && "ring-2 ring-[var(--chip,var(--foreground))]",
                    locked && "cursor-not-allowed opacity-50 grayscale",
                  )}
                >
                  <span className="flex aspect-[4/5] items-center justify-center overflow-hidden rounded-[2px] bg-card">
                    {p.imageUrls[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
                      <img src={p.imageUrls[0]} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
                    ) : (
                      <ImageIcon className="size-8 text-muted-foreground" aria-hidden />
                    )}
                  </span>
                  <span className="truncate text-sm font-medium">{p.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{money(p.unit)}</span>
                  {picked ? (
                    <span className="shop-btn absolute top-3 left-3 bg-[var(--chip,var(--foreground))] px-2 py-0.5 text-[11px] font-semibold text-[var(--chip-foreground,var(--background))]">
                      {t("bundleChosen")}
                    </span>
                  ) : locked ? (
                    <span className="absolute top-3 left-3 rounded-sm bg-foreground px-2 py-0.5 text-[11px] font-semibold text-background">{t("bundleFull")}</span>
                  ) : null}
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {/* Progress and the order button: always one tap away (phones: above the bottom bar). */}
      <div className="fixed inset-x-0 bottom-[var(--bottom-bar,0px)] z-30 border-t bg-background/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <p aria-live="polite" className="font-semibold">
              {t("bundleProgress", { chosen: picks.length, count: quantity })}
            </p>
            {basket?.ok && basket.ready ? (
              <p className="tabular-nums">
                <span className="text-muted-foreground">{t("bundleTotal")} </span>
                <span className="text-lg font-bold">{money(basket.total)}</span>
              </p>
            ) : null}
          </div>
          {problem ? <p role="alert" className="text-xs text-destructive">{problem}</p> : null}
          {href ? (
            <a href={href} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "whatsapp", size: "lg", className: "shop-btn shop-action w-full" })}>
              <WhatsAppIcon className="size-4" />
              {t("bundleOrder")}
            </a>
          ) : (
            <span aria-disabled className={buttonVariants({ variant: "secondary", size: "lg", className: "shop-btn w-full cursor-not-allowed opacity-70" })}>
              <WhatsAppIcon className="size-4" />
              {t("bundleChooseMore", { missing: stillToChoose(picks, quantity) || 1 })}
            </span>
          )}
        </div>
      </div>

      <Sheet open={open !== null} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent side={isDesktop ? "right" : "bottom"} container={scope} className={cn("gap-0 p-0", isDesktop ? "w-full sm:max-w-md" : "max-h-[92dvh]")}>
          {open ? (
            <>
              <div className="border-b px-4 py-3">
                <SheetTitle>{open.name}</SheetTitle>
                <p className="text-sm tabular-nums">{money(open.unit)}</p>
              </div>
              <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-4">
                <ProductGallery images={open.imageUrls} name={open.name} />
                {open.description ? <p className="text-sm whitespace-pre-line text-muted-foreground">{open.description}</p> : null}
                {isPicked(picks, open._id) ? null : (
                  <>
                    <SizeChips label={t("sizes")} options={open.sizes} value={choice.size} onChange={(size) => setChoice((c) => ({ ...c, size }))} />
                    <ColorDots label={t("colors")} options={open.colors} value={choice.color} onChange={(color) => setChoice((c) => ({ ...c, color }))} nameOf={colorName} />
                  </>
                )}
                {isPicked(picks, open._id) ? (
                  <p className="text-sm text-muted-foreground">{[choice.size, choice.color ? colorName(choice.color) : null].filter(Boolean).join(" · ")}</p>
                ) : null}
              </div>
              <div className="flex gap-2 border-t px-4 py-3">
                {isPicked(picks, open._id) ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPicks((all) => remove(all, open._id))
                      setOpenId(null)
                    }}
                    className={buttonVariants({ variant: "outline", size: "lg", className: "shop-btn min-h-11 flex-1" })}
                  >
                    {t("bundleRemove")}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!optionsReady(open, choice) || isLocked(picks, quantity, open._id)}
                    onClick={() => {
                      setPicks((all) => select(all, { productId: open._id, ...choice }, quantity))
                      setOpenId(null)
                    }}
                    className={buttonVariants({ size: "lg", className: "shop-btn shop-action min-h-11 flex-1" })}
                  >
                    <TagIcon className="size-4" aria-hidden />
                    {t("bundleSelect")}
                  </button>
                )}
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </section>
  )
}

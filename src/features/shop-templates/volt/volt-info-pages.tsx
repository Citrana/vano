"use client"

import { ClockIcon, MapPinIcon, Share2Icon, TruckIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import type { ComponentType, ReactNode, SVGProps } from "react"
import { cn } from "cn"
import { SOCIAL_NETWORKS, socialUrl } from "../../../../convex/lib/shopInfo"
import { WhatsAppIcon } from "@/features/public/whatsapp-icon"
import { countryName } from "@/features/shop/countries"
import { shopChatLink } from "../chat-link"
import { mapLink } from "../page-rules"
import { SOCIAL_ICON } from "../social-icons"
import type { TemplateBundlesProps, TemplateInfoProps } from "../types"
import { BundlesView } from "@/features/public/bundle/bundles-view"
import { VOLT_COLUMN, VOLT_HEAD } from "./fonts"
import { VoltLink } from "./volt-chrome"
import { VoltPageFrame } from "./volt-page"

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

/** The original's centred "Get in touch" heading: a small underlined line over a short text. */
function Intro({ kicker, text }: { kicker: string; text?: string | null }) {
  return (
    <div className="mx-auto mb-10 flex max-w-[900px] flex-col items-center text-center">
      <h2 className={cn("mb-4 inline-block border-b-2 border-primary pb-2 text-2xl font-medium text-(--shop-price)", VOLT_HEAD)}>{kicker}</h2>
      {text ? <p className="text-lg whitespace-pre-line text-volt-ink">{text}</p> : null}
    </div>
  )
}

/**
 * Volt's About page, in the original's contact page style (the download has
 * none): a light panel with "About {shop}", the shop's description, opening
 * hours and delivery areas (when filled and the About switch is on), and
 * "Shop Now". Made-up numbers, team and testimonials are not shown.
 */
export function VoltAbout({ shop, look, currency, products, mode = "live" }: TemplateInfoProps) {
  const t = useTranslations("TemplateShop.volt")
  const ta = useTranslations("Public.about")
  const details = look.sections.about
    ? [
        { label: ta("hours"), value: shop.openingHours },
        { label: ta("delivery"), value: shop.deliveryAreas },
      ].filter((d) => d.value)
    : []

  return (
    <VoltPageFrame shop={shop} look={look} currency={currency} products={products} mode={mode} current="about" crumb={t("nav.about")} title={t("nav.about")}>
      <div className={cn(VOLT_COLUMN, "py-12")}>
        <div className="rounded-[10px] bg-volt-soft p-6 @volt-md/shop:p-12">
          <Intro kicker={t("welcome", { shop: shop.name })} text={shop.description} />
          {details.length > 0 ? (
            <dl className="mx-auto mb-10 grid max-w-3xl gap-6 @volt-md/shop:grid-cols-2">
              {details.map((d) => (
                <div key={d.label} className="rounded-[10px] bg-white p-6 text-center">
                  <dt className={cn("mb-2 text-2xl font-medium text-volt-ink", VOLT_HEAD)}>{d.label}</dt>
                  <dd className="whitespace-pre-line">{d.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <div className="flex justify-center">
            <VoltLink
              href={`/${shop.slug}/shop`}
              mode={mode}
              className={cn("inline-flex min-h-[52px] items-center justify-center rounded-full bg-primary px-10 text-base text-primary-foreground duration-300 hover:bg-volt-hot hover:text-volt-hot-foreground", VOLT_HEAD, FOCUS)}
            >
              {t("shopNow")}
            </VoltLink>
          </div>
        </div>
      </div>
    </VoltPageFrame>
  )
}

function Box({ icon: Icon, title, children }: { icon: ComponentType<SVGProps<SVGSVGElement>>; title: string; children: ReactNode }) {
  return (
    <li className="rounded-[10px] p-4 text-center @volt-md/shop:p-6">
      <span className="mx-auto mb-4 flex size-[70px] items-center justify-center rounded-full bg-volt-hot text-white">
        <Icon className="size-7" aria-hidden />
      </span>
      <h3 className={cn("mb-2 text-2xl font-medium text-volt-ink", VOLT_HEAD)}>{title}</h3>
      <div className="max-w-full break-words whitespace-pre-line">{children}</div>
    </li>
  )
}

const BOX_LINK = "inline-flex min-h-11 items-center underline-offset-4 hover:text-volt-ink hover:underline focus-visible:outline-2 focus-visible:outline-ring"

/**
 * Volt's Contact page: the original's "Get in touch" panel with its four
 * boxes (WhatsApp, the shop's city on Google Maps, opening hours, delivery
 * areas) and the social links. A box without data isn't shown. The
 * original's message form (it doesn't work in the download) and map frame
 * are left out.
 */
export function VoltContact({ shop, look, currency, products, mode = "live" }: TemplateInfoProps) {
  const t = useTranslations("TemplateShop.volt")
  const ta = useTranslations("Public.about")
  const about = look.sections.about
  const inert = mode === "preview"
  const chat = shopChatLink(shop.whatsappNumber, mode)
  const country = shop.country ? countryName(shop.country, shop.language) : null
  const socials = about ? SOCIAL_NETWORKS.flatMap((n) => (shop.socials?.[n] ? [{ network: n, handle: shop.socials[n] as string }] : [])) : []
  const external = { target: "_blank", rel: "noopener noreferrer nofollow", tabIndex: inert ? -1 : undefined }

  return (
    <VoltPageFrame shop={shop} look={look} currency={currency} products={products} mode={mode} current="contact" crumb={t("nav.contact")} title={t("nav.contact")}>
      <div className={cn(VOLT_COLUMN, "py-12")}>
        <div className="rounded-[10px] bg-volt-soft p-4 @volt-md/shop:p-12">
          <Intro kicker={t("getInTouch")} text={shop.description ?? t("contactLine", { shop: shop.name })} />
          <ul className="grid items-start gap-4 @volt-md/shop:grid-cols-2 @volt-xl/shop:grid-cols-4">
            {chat ? (
              <Box icon={WhatsAppIcon} title={t("boxes.chat")}>
                <a href={inert ? undefined : chat} {...external} className={BOX_LINK}>
                  {t("chat")}
                </a>
              </Box>
            ) : null}
            {shop.city && country ? (
              <Box icon={MapPinIcon} title={t("boxes.place")}>
                <a href={inert ? undefined : mapLink(shop.city, country)} {...external} className={BOX_LINK}>
                  {shop.city}, {country}
                </a>
              </Box>
            ) : null}
            {about && shop.openingHours ? (
              <Box icon={ClockIcon} title={t("boxes.hours")}>
                {shop.openingHours}
              </Box>
            ) : null}
            {about && shop.deliveryAreas ? (
              <Box icon={TruckIcon} title={ta("delivery")}>
                {shop.deliveryAreas}
              </Box>
            ) : null}
            {socials.length > 0 ? (
              <Box icon={Share2Icon} title={t("followUs")}>
                <ul className="flex flex-wrap justify-center gap-2">
                  {socials.map(({ network, handle }) => {
                    const Icon = SOCIAL_ICON[network]
                    return (
                      <li key={network}>
                        <a href={inert ? undefined : socialUrl(network, handle)} {...external} aria-label={`${ta(`networks.${network}`)} ${ta("opensNewTab")}`} className={cn(BOX_LINK, "min-w-11 justify-center")}>
                          <Icon className="size-5" />
                        </a>
                      </li>
                    )
                  })}
                </ul>
              </Box>
            ) : null}
          </ul>
        </div>
      </div>
    </VoltPageFrame>
  )
}

/** The Bundles page inside the template's page frame (CLAUDE.md "Bundles"). */
export function VoltBundles({ shop, look, currency, products, deals, mode = "live" }: TemplateBundlesProps) {
  const t = useTranslations("TemplateShop.volt")
  return (
    <VoltPageFrame shop={shop} look={look} currency={currency} products={products} mode={mode} current="bundles" crumb={t("nav.bundles")} title={t("nav.bundles")}>
      <div className="pb-16">
        <BundlesView slug={shop.slug} currency={currency} deals={deals} whatsappNumber={shop.whatsappNumber} />
      </div>
    </VoltPageFrame>
  )
}

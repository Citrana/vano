import type { BundleDeal } from "@/features/public/bundle/bundles-view"
import type { Category } from "../../../convex/lib/catalog"
import type { PromoSaleSummary } from "../../../convex/lib/looks/announcement"
import type { FilterAccess } from "../../../convex/lib/looks/filters"
import type { ResolvedLook } from "../../../convex/lib/looks/resolve"
import type { Currency } from "../../../convex/lib/money"
import type { ShopFilters } from "@/features/public/filters/shop-filters"
import type { GridItem } from "@/features/public/product-grid"
import type { HeaderShop } from "@/features/public/shop-header-view"
import type { SocialNetwork } from "../../../convex/lib/shopInfo"
import type { PublicOffer } from "../../../convex/lib/sales/offers"
import type { PublicSale } from "../../../convex/lib/sales/active"
import type { Paging } from "./listing"

/** The spotlight band's product (the look's `spotlight`, when visitors can see it). */
export type SpotlightProduct = {
  _id: string
  name: string
  description: string | null
  price: number
  coverUrl: string | null
  soldOut: boolean
  sale: PublicSale | null
}

/**
 * What every template's shop view gets (CLAUDE.md "Shop templates"): the
 * same data on the public page, in the look editor's previews and in the
 * onboarding picker. Built once (`buildShopModel` on the server; the
 * previews from the editor's draft), so a new feature reaches every
 * template from here.
 */
export type TemplateShop = HeaderShop & {
  openingHours?: string | null
  deliveryAreas?: string | null
  socials?: Partial<Record<SocialNetwork, string | null | undefined>>
  whatsappNumber?: string
  categories?: readonly Category[]
  /** A bundle can be taken: the Bundles page, its menu link and the home banner show (CLAUDE.md "Bundles"). */
  hasBundles?: boolean
}

/** "live": the public page; "preview": an inert picture (editor, picker); "demo": the marketing demo. */
export type TemplateMode = "live" | "preview" | "demo"

export type TemplateShopProps = {
  shop: TemplateShop
  look: ResolvedLook<string>
  currency: Currency
  /** Visible products, newest first, with `isNew` set. */
  products: GridItem[]
  /** The filters from the page link, already limited to what the shop offers. */
  filters: ShopFilters
  access: FilterAccess
  /** The running sale's summary (null = no sale). */
  sale: PromoSaleSummary | null
  /** The event banner links to the sale (it's live and a sale runs). */
  bannerLinksToSale: boolean
  /** The Promo bar shows the sale's countdown (so sections don't). */
  barCountdown: boolean
  mode: TemplateMode
  /** Previews: at most this many products per section. */
  maxPerSection?: number
  /** The spotlight band's product (null = none). */
  spotlight?: SpotlightProduct | null
  /** Live Offers as tiles (`offerTiles`). */
  offers?: readonly PublicOffer[]
}

/** A template's Shop page: the shop model (every product, the link's filters) and the link's paging. */
export type TemplateListingProps = TemplateShopProps & { paging: Paging }

/** A template's About and Contact pages. */
export type TemplateInfoProps = {
  shop: TemplateShop
  look: ResolvedLook<string>
  currency: Currency
  /** Visible products (the header's search and category menu). */
  products: GridItem[]
  /** The shop offers search (`FilterAccess.panel`). */
  filtersSearch?: boolean
  /** Missing = "live". */
  mode?: TemplateMode
}

/** The Bundles page: the info props plus the usable bundles (`public.shopBySlug` → `bundleDeals`). */
export type TemplateBundlesProps = TemplateInfoProps & { deals: BundleDeal[] }

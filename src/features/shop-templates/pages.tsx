import type { ReactNode } from "react"
import type { TemplateId } from "../../../convex/lib/templates/registry"
import { AuraAbout, AuraBundles, AuraContact } from "./aura/aura-info-pages"
import { AuraListing } from "./aura/aura-listing"
import { AuraProduct } from "./aura/aura-product"
import { AuraShop } from "./aura/aura-shop"
import { ClassicBundles } from "./classic/classic-bundles"
import { ClassicProduct } from "./classic/classic-product"
import { ClassicShop } from "./classic/classic-shop"
import { EmberAbout, EmberBundles, EmberContact } from "./ember/ember-info-pages"
import { EmberListing } from "./ember/ember-listing"
import { EmberProduct } from "./ember/ember-product"
import { EmberShop } from "./ember/ember-shop"
import { MetroAbout, MetroBundles, MetroContact } from "./metro/metro-info-pages"
import { MetroListing } from "./metro/metro-listing"
import { MetroProduct } from "./metro/metro-product"
import { MetroShop } from "./metro/metro-shop"
import type { TemplateProductProps } from "./product-types"
import { VoltAbout, VoltBundles, VoltContact } from "./volt/volt-info-pages"
import { VoltListing } from "./volt/volt-listing"
import { VoltProduct } from "./volt/volt-product"
import { VoltShop } from "./volt/volt-shop"
import type { TemplateBundlesProps, TemplateInfoProps, TemplateListingProps, TemplateShopProps } from "./types"

type Page<P> = (props: P) => ReactNode | Promise<ReactNode>

/**
 * The public pages of each template (CLAUDE.md "Shop templates"): the
 * routes `/[slug]` and `/[slug]/[productId]` build one model and draw the
 * shop's template. A new template = one folder + one entry here and in
 * `views.tsx` (typed by `TemplateId`, so none can be forgotten).
 */
export const TEMPLATE_PAGES: Record<
  TemplateId,
  {
    Shop: Page<TemplateShopProps>
    Product: Page<TemplateProductProps>
    usesCatalog: boolean
    /** The declaration's `pages` (`/[slug]/shop`, `/about`, `/contact`). */
    Listing?: Page<TemplateListingProps>
    About?: Page<TemplateInfoProps>
    Contact?: Page<TemplateInfoProps>
    /** The Bundles page (`pages` includes "bundles"). */
    Bundles?: Page<TemplateBundlesProps>
  }
> = {
  classic: { Shop: ClassicShop, Product: ClassicProduct, usesCatalog: false, Bundles: ClassicBundles },
  metro: { Shop: MetroShop, Product: MetroProduct, usesCatalog: true, Listing: MetroListing, About: MetroAbout, Contact: MetroContact, Bundles: MetroBundles },
  aura: { Shop: AuraShop, Product: AuraProduct, usesCatalog: true, Listing: AuraListing, About: AuraAbout, Contact: AuraContact, Bundles: AuraBundles },
  ember: { Shop: EmberShop, Product: EmberProduct, usesCatalog: true, Listing: EmberListing, About: EmberAbout, Contact: EmberContact, Bundles: EmberBundles },
  volt: { Shop: VoltShop, Product: VoltProduct, usesCatalog: true, Listing: VoltListing, About: VoltAbout, Contact: VoltContact, Bundles: VoltBundles },
}

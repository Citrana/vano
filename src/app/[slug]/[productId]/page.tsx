import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { formatMoney } from "../../../../convex/lib/money"
import { getProductPage, getShopPage } from "@/features/public/data"
import { buildProductModel } from "@/features/shop-templates/page-model"
import { TEMPLATE_PAGES } from "@/features/shop-templates/pages"
import { ShopLocaleProvider } from "@/features/public/shop-locale-provider"
import { ShopUnavailable } from "@/features/public/shop-unavailable"
import { ViewTracker } from "@/features/public/view-tracker"

export async function generateMetadata({ params }: PageProps<"/[slug]/[productId]">): Promise<Metadata> {
  const { slug, productId } = await params
  const page = await getProductPage(slug, productId)
  // Suspended shop: the [slug] layout's metadata applies (noindex).
  if (!page || page.suspended) return {}
  const { shop, product } = page
  const title = `${product.name} – ${shop.name}`
  // On sale: the sale price and the normal one (CLAUDE.md "Sales").
  const price = product.sale
    ? `${formatMoney(product.sale.price, shop.currency, shop.language)} (${formatMoney(product.sale.original, shop.currency, shop.language)})`
    : formatMoney(product.price, shop.currency, shop.language)
  const description = [price, product.description].filter(Boolean).join(" · ").slice(0, 200)
  const image = product.imageUrls[0] ?? shop.logoUrl ?? undefined
  const url = `/${shop.slug}/${product._id}`
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      title,
      description,
      url,
      locale: shop.language === "fr" ? "fr_FR" : "en_US",
      images: image ? [{ url: image, alt: product.name }] : undefined,
    },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, images: image ? [image] : undefined },
  }
}

export default async function ProductPage({ params }: PageProps<"/[slug]/[productId]">) {
  const { slug, productId } = await params
  const page = await getProductPage(slug, productId)
  if (!page) notFound()
  if (page.suspended) return <ShopUnavailable name={page.name} language={page.language} />
  // CLAUDE.md "Shop templates": one model, drawn by the shop's template
  // (the shop page's data only when the template uses it; cached per request).
  const { Product, usesCatalog } = TEMPLATE_PAGES[page.shop.look.template]
  const catalog = usesCatalog ? await getShopPage(slug) : null
  const model = buildProductModel(page, catalog && !catalog.suspended ? catalog : null)

  return (
    <ShopLocaleProvider language={model.shop.language}>
      <Product {...model} mode="live" />
      <ViewTracker productId={model.product._id} />
    </ShopLocaleProvider>
  )
}

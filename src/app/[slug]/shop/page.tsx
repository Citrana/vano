import type { Metadata } from "next"
import { MenuPage, menuPageMetadata } from "@/features/shop-templates/menu-page"

export async function generateMetadata({ params }: PageProps<"/[slug]/shop">): Promise<Metadata> {
  const { slug } = await params
  return menuPageMetadata(slug, "shop")
}

/** The template's Shop page: every product, filters and paging from the link. */
export default async function ShopListingPage({ params, searchParams }: PageProps<"/[slug]/shop">) {
  const { slug } = await params
  return <MenuPage slug={slug} page="shop" params={await searchParams} />
}

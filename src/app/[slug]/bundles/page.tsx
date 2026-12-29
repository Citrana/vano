import type { Metadata } from "next"
import { MenuPage, menuPageMetadata } from "@/features/shop-templates/menu-page"

export async function generateMetadata({ params }: PageProps<"/[slug]/bundles">): Promise<Metadata> {
  const { slug } = await params
  return menuPageMetadata(slug, "bundles")
}

/** The shop's Bundles page: the bundle cards, or the "choose N" screen with `?bundle=`. */
export default async function BundlesPage({ params, searchParams }: PageProps<"/[slug]/bundles">) {
  const { slug } = await params
  return <MenuPage slug={slug} page="bundles" params={await searchParams} />
}

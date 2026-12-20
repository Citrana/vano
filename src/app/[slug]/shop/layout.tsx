import { checkMenuPage } from "@/features/shop-templates/menu-page"

/** Redirects an old shop link, and a template without this page to the shop's home. */
export default async function ShopLayout({ children, params }: LayoutProps<"/[slug]/shop">) {
  const { slug } = await params
  await checkMenuPage(slug, "shop")
  return children
}

import { checkMenuPage } from "@/features/shop-templates/menu-page"

/** Redirects an old shop link, and a template without this page to the shop's home. */
export default async function ContactLayout({ children, params }: LayoutProps<"/[slug]/contact">) {
  const { slug } = await params
  await checkMenuPage(slug, "contact")
  return children
}

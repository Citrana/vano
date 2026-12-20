import type { Metadata } from "next"
import { MenuPage, menuPageMetadata } from "@/features/shop-templates/menu-page"

export async function generateMetadata({ params }: PageProps<"/[slug]/contact">): Promise<Metadata> {
  const { slug } = await params
  return menuPageMetadata(slug, "contact")
}

export default async function ContactPage({ params }: PageProps<"/[slug]/contact">) {
  const { slug } = await params
  return <MenuPage slug={slug} page="contact" />
}

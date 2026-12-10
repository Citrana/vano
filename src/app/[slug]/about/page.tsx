import type { Metadata } from "next"
import { MenuPage, menuPageMetadata } from "@/features/shop-templates/menu-page"

export async function generateMetadata({ params }: PageProps<"/[slug]/about">): Promise<Metadata> {
  const { slug } = await params
  return menuPageMetadata(slug, "about")
}

export default async function AboutPage({ params }: PageProps<"/[slug]/about">) {
  const { slug } = await params
  return <MenuPage slug={slug} page="about" />
}

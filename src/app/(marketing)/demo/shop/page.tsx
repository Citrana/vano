import type { Metadata } from "next"
import { DEMO_SOURCE, PreviewMenuPage } from "@/features/marketing/templates/preview-page"

/** Sample shop pages: kept out of search results. */
export const metadata: Metadata = { robots: { index: false } }

export default async function DemoShopPage({ searchParams }: PageProps<"/demo/shop">) {
  return <PreviewMenuPage source={DEMO_SOURCE} page="shop" params={await searchParams} />
}

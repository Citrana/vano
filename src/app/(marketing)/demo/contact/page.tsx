import type { Metadata } from "next"
import { DEMO_SOURCE, PreviewMenuPage } from "@/features/marketing/templates/preview-page"

/** Sample shop pages: kept out of search results. */
export const metadata: Metadata = { robots: { index: false } }

export default async function DemoContactPage({ searchParams }: PageProps<"/demo/contact">) {
  return <PreviewMenuPage source={DEMO_SOURCE} page="contact" params={await searchParams} />
}

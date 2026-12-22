import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { ClaimShop } from "@/features/assisted/claim-shop"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Assisted.claim")
  // The token is in the path: never send it to another site, never index it.
  return { title: t("metaTitle"), referrer: "no-referrer", robots: { index: false, follow: false } }
}

/** The claim link of a shop Shopvano set up (CLAUDE.md "Assisted shops"). */
export default async function ClaimPage({ params }: PageProps<"/claim/[token]">) {
  const { token } = await params
  return <ClaimShop token={token} />
}

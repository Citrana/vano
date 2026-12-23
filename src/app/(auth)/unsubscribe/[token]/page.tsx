import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { UnsubscribeCard } from "@/features/email-preferences/unsubscribe-card"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("EmailPreferences.unsubscribe")
  // The signed link is in the path: never send it to another site, never index it.
  return { title: t("metaTitle"), referrer: "no-referrer", robots: { index: false, follow: false } }
}

/** The link in a marketing / tips email's footer (CLAUDE.md "Campaign emails"). No login needed. */
export default async function UnsubscribePage({ params }: PageProps<"/unsubscribe/[token]">) {
  const { token } = await params
  return <UnsubscribeCard token={token} />
}

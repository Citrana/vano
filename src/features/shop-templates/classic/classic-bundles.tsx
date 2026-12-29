import { ArrowLeftIcon } from "lucide-react"
import { getTranslations } from "next-intl/server"
import Link from "next/link"
import { BundlesView } from "@/features/public/bundle/bundles-view"
import { ShopHeader } from "@/features/public/shop-header"
import { ShopLookScope } from "@/features/shop-looks/look-scope"
import type { TemplateBundlesProps } from "../types"

/** Classic's Bundles page (CLAUDE.md "Bundles"): the back bar with the shop's header, then the shared bundles view. */
export async function ClassicBundles({ shop, look, currency, deals }: TemplateBundlesProps) {
  const t = await getTranslations({ locale: shop.language, namespace: "Public" })
  return (
    <ShopLookScope look={look} className="flex flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4">
          <Link href={`/${shop.slug}`} aria-label={t("backToShop")} className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-muted">
            <ArrowLeftIcon className="size-5" />
          </Link>
          <ShopHeader shop={shop} profile={look.profile} compact />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-[calc(7rem+env(safe-area-inset-bottom))] md:pt-8">
        <BundlesView slug={shop.slug} currency={currency} deals={deals} whatsappNumber={shop.whatsappNumber} />
      </main>
    </ShopLookScope>
  )
}

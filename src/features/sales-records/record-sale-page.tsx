"use client"

import { useMutation, useQuery } from "convex/react"
import { LockIcon, PackageXIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { PageTitle } from "@/components/shell/page-title"
import { EmptyState, LoadingState } from "@/components/states/states"
import { buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { PickProductDialog } from "./pick-product-dialog"
import { RecordSaleBody, type RecordDefaults } from "./record-sale-dialog"

const SALES = "/dashboard/sales"

/**
 * "Record a sale" as a page (CLAUDE.md "Sales tracking"): the target of the
 * sidebar shortcut and of the seller-only link in the WhatsApp order
 * message (`?shop=<slug>&product=<id>&size=&color=&qty=&code=`). The link has
 * no secret: `recordLink.resolve` decides what the signed-in caller may open
 * (their own shop or a team role with `ownSales.manage`), the page switches
 * to that shop first, and `salesRecords.record` checks everything again.
 * Without a product, the seller picks one.
 */
export function RecordSalePage() {
  const t = useTranslations("SalesRecords")
  const params = useSearchParams()
  const shop = params.get("shop")
  const product = params.get("product")
  if (shop && product) {
    const quantity = Number(params.get("qty"))
    return (
      <LinkedSale
        shop={shop}
        product={product}
        defaults={{
          size: params.get("size") ?? undefined,
          color: params.get("color") ?? undefined,
          quantity: Number.isInteger(quantity) ? quantity : undefined,
          code: params.get("code") ?? undefined,
        }}
      />
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("record")} backHref={SALES} backLabel={t("title")} />
      <PickedSale />
    </div>
  )
}

/** The shortcut without a link: pick the product, then the same form. */
function PickedSale() {
  const router = useRouter()
  const myShop = useQuery(api.shops.myShop, {})
  const [productId, setProductId] = useState<Id<"products"> | null>(null)
  if (myShop === undefined) return <LoadingState />
  if (myShop === null) return null
  if (productId) {
    return (
      <Card>
        <RecordSaleBody productId={productId} onDone={() => router.push(SALES)} onCancel={() => setProductId(null)} />
      </Card>
    )
  }
  return (
    <PickProductDialog
      open
      onOpenChange={(open) => (open ? null : router.push(SALES))}
      currency={myShop.currency}
      onPick={setProductId}
    />
  )
}

function LinkedSale({ shop, product, defaults }: { shop: string; product: string; defaults: RecordDefaults }) {
  const t = useTranslations("SalesRecords")
  const router = useRouter()
  const link = useQuery(api.recordLink.resolve, { shop, product })
  const switchShop = useMutation(api.team.switchShop)
  const switching = useRef<string | null>(null)
  const [failed, setFailed] = useState(false)

  // The link names a shop: make it the current one (only a shop the caller can use; the server decides).
  const needsSwitch = link?.status === "ok" && !link.isCurrent ? link.shopId : null
  useEffect(() => {
    if (needsSwitch === null || switching.current === needsSwitch) return
    switching.current = needsSwitch
    switchShop({ shopId: needsSwitch }).catch(() => setFailed(true))
  }, [needsSwitch, switchShop])

  const home = (
    <Link href={SALES} className={buttonVariants({ variant: "outline" })}>
      {t("title")}
    </Link>
  )
  if (link === undefined || (link.status === "ok" && !link.isCurrent && !failed)) return <LoadingState />
  if (link.status === "notAllowed" || failed) {
    return <EmptyState icon={<LockIcon />} title={t("link.notAllowedTitle")} body={t("link.notAllowedBody")} action={home} />
  }
  if (link.status === "productNotFound") {
    return <EmptyState icon={<PackageXIcon />} title={t("link.productGoneTitle")} body={t("link.productGoneBody")} action={home} />
  }
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("record")} backHref={SALES} backLabel={t("title")} />
      <p className="-mt-3 text-sm text-muted-foreground">{t("link.forShop", { shop: link.shopName })}</p>
      <Card>
        <RecordSaleBody
          productId={link.productId}
          defaults={defaults}
          onDone={() => router.push(SALES)}
          onCancel={() => router.push(SALES)}
        />
      </Card>
    </div>
  )
}

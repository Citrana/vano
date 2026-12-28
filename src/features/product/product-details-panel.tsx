"use client"

import { useMutation, useQuery } from "convex/react"
import { EyeIcon, EyeOffIcon, PencilIcon, ReceiptTextIcon, Trash2Icon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"
import { cn } from "cn"
import { api } from "../../../convex/_generated/api"
import { colorBackground } from "../../../convex/lib/colors"
import { formatMoney, type Currency } from "../../../convex/lib/money"
import { DetailItem, DetailList } from "@/components/data-table/detail-list"
import { StatusTag } from "@/components/data-table/status-tag"
import { closeDetailsDrawer } from "@/components/data-table/use-table-state"
import { LoadingState } from "@/components/states/states"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { errorCodeOf } from "../../../convex/lib/errors"
import { useColorLabel } from "@/lib/use-color-label"
import { useErrorMessage } from "@/lib/use-error-message"
import { patchList, useProductActions } from "./product-actions"
import type { ProductListRow } from "./product-columns"
import { productStatus } from "./table-spec"

type Stats = { views: number; whatsappClicks: number }

/**
 * One product in the Products page's side panel: photos, every detail we
 * store, the seller's switches and the actions (Edit, Mark as sold, show /
 * hide, delete). Cost price and profit only for `ownProfit.view` (owner and
 * Managers). The row is the live list item; the rest loads by id.
 */
export function ProductDetailsPanel({
  row,
  currency,
  stats,
  overLimitMode,
}: {
  row: ProductListRow | null
  currency: Currency
  stats?: Stats
  overLimitMode: boolean
}) {
  const t = useTranslations("Dashboard")
  const td = useTranslations("Dashboard.details")
  const tc = useTranslations("Categories")
  const tCommon = useTranslations("Common")
  const te = useTranslations("Errors")
  const tp = useTranslations("Public")
  const locale = useLocale()
  const colorName = useColorLabel()
  const errorMessage = useErrorMessage()
  const viewer = useQuery(api.users.viewer, {})
  const product = useQuery(api.products.getMine, row ? { productId: row._id } : "skip")
  const actions = useProductActions(row ?? { _id: "" as never, name: "" }, { onDeleted: closeDetailsDrawer })
  const [picked, setPicked] = useState(0)

  const setSoldOut = useMutation(api.products.setSoldOut).withOptimisticUpdate((store, { productId, soldOut }) =>
    patchList(store, productId, soldOut ? { soldOut, fewLeft: false, backInStock: false } : { soldOut }),
  )
  const setFeatured = useMutation(api.products.setFeatured).withOptimisticUpdate((store, { productId, featured }) =>
    patchList(store, productId, { featured }),
  )
  const setFewLeft = useMutation(api.products.setFewLeft).withOptimisticUpdate((store, { productId, fewLeft }) =>
    patchList(store, productId, { fewLeft }),
  )
  const setPinned = useMutation(api.products.setPinned)
  const setMixFirst = useMutation(api.products.setMixFirst)
  const shop = useQuery(api.shops.myShop, {})

  if (!row || product === null) return <p className="text-sm text-muted-foreground">{td("notFound")}</p>
  if (product === undefined) return <LoadingState />

  const seesProfit = viewer?.permissions.includes("ownProfit.view") ?? false
  const seesCost = seesProfit && product.costPrice !== undefined
  const images = product.images.filter((i) => i.url)
  const main = images[Math.min(picked, Math.max(images.length - 1, 0))]
  const status = productStatus(row)
  const fail = (error: unknown) => toast.error(errorMessage(error))
  const pin = (pinned: boolean) =>
    setPinned({ productId: row._id, pinned }).catch((error) =>
      toast.error(errorCodeOf(error) === "PLAN_LIMIT_PRODUCTS" ? t("pinLimit") : errorMessage(error)),
    )
  const canEdit = actions.canEdit
  const keepFirst = (first: boolean) =>
    setMixFirst({ productId: row._id, first }).catch((error) =>
      toast.error(errorCodeOf(error) === "MIX_FIRST_LIMIT" ? te("MIX_FIRST_LIMIT") : errorMessage(error)),
    )

  return (
    <>
      <div className="flex flex-col gap-2">
        <div className="flex aspect-[4/5] w-full items-center justify-center overflow-hidden rounded-lg bg-muted">
          {main?.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
            <img src={main.url} alt={product.name} className="size-full object-contain" />
          ) : null}
        </div>
        {images.length > 1 ? (
          <ul className="flex gap-2 overflow-x-auto" aria-label={td("photos")}>
            {images.map((image, i) => (
              <li key={image.storageId} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setPicked(i)}
                  aria-label={td("photoN", { n: i + 1 })}
                  aria-current={i === picked}
                  className={cn("focus-ring block size-14 overflow-hidden rounded-sm bg-muted border-2", i === picked ? "border-foreground" : "border-transparent")}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- Convex storage URL */}
                  <img src={image.url ?? ""} alt="" className="size-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-lg font-bold break-words">{product.name}</h2>
        <p className="text-base font-semibold tabular-nums">{formatMoney(product.price, currency, locale)}</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          <StatusTag kind="product" status={status} />
          {row.hidden ? <Badge variant="destructive">{t("hiddenByAdmin")}</Badge> : null}
          {row.featured ? <Badge variant="secondary">{t("featured")}</Badge> : null}
          {row.fewLeft && !row.soldOut ? <Badge variant="secondary">{t("fewLeft")}</Badge> : null}
          {row.backInStock && !row.soldOut ? <Badge variant="secondary">{t("backInStock")}</Badge> : null}
        </div>
      </div>

      <DetailList className="rounded-xl border bg-card p-4">
        <DetailItem label={td("category")}>{tc(product.category)}</DetailItem>
        <DetailItem label={td("code")}>{product.code ?? td("none")}</DetailItem>
        <DetailItem label={td("sizes")}>
          {product.sizes.length > 0 ? (
            <span className="flex flex-wrap gap-1.5">
              {product.sizes.map((s) => (
                <Badge key={s} variant="muted">
                  {s}
                </Badge>
              ))}
            </span>
          ) : product.sizesNotApplicable ? (
            td("sizesNone")
          ) : (
            td("none")
          )}
        </DetailItem>
        <DetailItem label={td("colors")}>
          {product.colors.length > 0 ? (
            <span className="flex flex-wrap gap-x-3 gap-y-1">
              {product.colors.map((c) => (
                <span key={c} className="inline-flex items-center gap-1.5">
                  <span aria-hidden className="size-3.5 rounded-full border" style={{ background: colorBackground(c) ?? "transparent" }} />
                  {colorName(c)}
                </span>
              ))}
            </span>
          ) : (
            td("none")
          )}
        </DetailItem>
        <DetailItem label={td("condition")}>{product.condition ? tp(`conditions.${product.condition}`) : td("none")}</DetailItem>
        <DetailItem label={td("audience")}>{product.audience ? tp(`audiences.${product.audience}`) : td("none")}</DetailItem>
        {row.pieces !== null && row.pieces !== undefined ? <DetailItem label={td("pieces")}>{row.pieces}</DetailItem> : null}
        {seesCost && product.costPrice !== undefined ? (
          <>
            <DetailItem label={td("costPrice")}>{formatMoney(product.costPrice, currency, locale)}</DetailItem>
            <DetailItem label={td("profit")}>{formatMoney(product.price - product.costPrice, currency, locale)}</DetailItem>
          </>
        ) : null}
        {stats ? (
          <DetailItem label={td("activity")}>
            {t("views", { count: stats.views })} · {t("clicks", { count: stats.whatsappClicks })}
          </DetailItem>
        ) : null}
      </DetailList>

      {product.description ? (
        <div className="flex flex-col gap-1 text-sm">
          <p className="text-xs text-muted-foreground">{td("description")}</p>
          <p className="break-words whitespace-pre-line">{product.description}</p>
        </div>
      ) : null}

      {canEdit ? (
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
          {!row.tracked ? (
            <SwitchRow label={t("markSoldOut")} checked={row.soldOut} onChange={(soldOut) => setSoldOut({ productId: row._id, soldOut }).catch(fail)} />
          ) : null}
          {!row.soldOut && !row.tracked ? (
            <SwitchRow label={t("markFewLeft")} checked={row.fewLeft === true} onChange={(fewLeft) => setFewLeft({ productId: row._id, fewLeft }).catch(fail)} />
          ) : null}
          <SwitchRow label={t("markFeatured")} checked={row.featured === true} onChange={(featured) => setFeatured({ productId: row._id, featured }).catch(fail)} />
          {shop?.mixProducts !== false && !row.hidden && !row.hiddenBySeller ? (
            <div className="flex flex-col gap-1">
              <SwitchRow label={t("markKeepFirst")} checked={row.mixFirst === true} onChange={keepFirst} />
              <p className="text-xs text-muted-foreground">{t("keepFirstHint")}</p>
            </div>
          ) : null}
          {overLimitMode && !row.hidden && (row.overLimit || row.pinned) ? (
            <Button variant="outline" size="sm" className="self-start" onClick={() => pin(row.overLimit === true)}>
              {row.overLimit ? <EyeIcon /> : <EyeOffIcon />}
              {row.overLimit ? t("showInShop") : t("stopShowing")}
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center gap-2 border-t pt-3">
        {canEdit ? (
          <Link href={`/dashboard/products/${row._id}`} className={buttonVariants()}>
            <PencilIcon /> {tCommon("edit")}
          </Link>
        ) : null}
        {actions.canSell ? (
          <Button variant="outline" onClick={actions.markAsSold}>
            <ReceiptTextIcon /> {t("markAsSold")}
          </Button>
        ) : null}
        {actions.canHide ? (
          <Button variant="outline" onClick={actions.toggleHidden}>
            {row.hiddenBySeller ? <EyeIcon /> : <EyeOffIcon />}
            {row.hiddenBySeller ? t("showInShop") : t("hideFromShop")}
          </Button>
        ) : null}
        {canEdit ? (
          <Button variant="outline" className="text-destructive" onClick={actions.askDelete}>
            <Trash2Icon /> {tCommon("delete")}
          </Button>
        ) : null}
      </div>
      {actions.dialogs}
    </>
  )
}

function SwitchRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (next: boolean) => void }) {
  return (
    <label className="flex min-h-9 items-center justify-between gap-3 text-sm">
      {label}
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  )
}

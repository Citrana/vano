"use client"

import { useQuery } from "convex/react"
import { ExternalLinkIcon, LayoutTemplateIcon } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import Link from "next/link"
import type { ReactNode } from "react"
import { api } from "../../../../convex/_generated/api"
import type { Permission } from "../../../../convex/lib/permissions"
import { StatusTag } from "@/components/data-table/status-tag"
import { EmptyState, LoadingState } from "@/components/states/states"
import { Card, CardTitle } from "@/components/ui/card"
import { LookPreview, type PreviewProduct } from "@/features/shop-looks/editor/look-preview"
import { PREVIEW_SECTIONS_MAX, previewProducts } from "@/features/shop-looks/editor/section-state"
import { useSampleProducts } from "@/features/shop-looks/editor/use-sample-products"
import { adminHref } from "../shell/hrefs"
import { useAdminViewer } from "../shell/use-admin-viewer"
import { ApproveDialog, RejectDialog } from "./decision-dialogs"

/** The template request drawer: the shop as it would look, and the decision. */
export function TemplateRequestDetails({ requestId }: { requestId: string }) {
  const t = useTranslations("AdminTemplateRequests")
  const names = useTranslations("ShopTemplates.names")
  const format = useFormatter()
  const samples = useSampleProducts()
  const { viewer } = useAdminViewer()
  const data = useQuery(api.admin.templateRequests.get, { requestId })

  if (data === undefined || !viewer) return <LoadingState />
  if (data === null) return <EmptyState icon={<LayoutTemplateIcon />} title={t("notFoundTitle")} body={t("notFoundBody")} />

  const { request, shop } = data
  const can = (p: Permission) => viewer.permissions.includes(p)
  const date = (ms: number) => format.dateTime(new Date(ms), { dateStyle: "medium", timeStyle: "short" })
  const preview = data.preview ? previewProducts<PreviewProduct>(data.preview.products, samples, PREVIEW_SECTIONS_MAX) : null
  const suspended = shop.status === "suspended"
  const item = (label: string, value: ReactNode) => (
    <div className="flex flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words">{value}</dd>
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>
            {names(request.fromTemplate)} → {names(request.toTemplate)}
          </CardTitle>
          <StatusTag kind="change" status={request.status} />
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {item(t("asked"), date(request._creationTime))}
          {item(t("askedBy"), request.requesterEmail ?? "—")}
          {request.decidedAt ? item(t("decided"), date(request.decidedAt)) : null}
          {request.decidedByEmail ? item(t("decidedBy"), request.decidedByEmail) : null}
          {request.decisionReason ? item(t("rejectReason"), request.decisionReason) : null}
          {request.revertedAt ? item(t("reverted"), date(request.revertedAt)) : null}
        </dl>

        {request.status === "pending" && !data.planAllows ? <p className="text-sm text-muted-foreground">{t("planMissing")}</p> : null}
        {request.status === "pending" && suspended ? <p className="text-sm text-muted-foreground">{t("suspended")}</p> : null}

        {request.status === "pending" && can("templateRequests.decide") ? (
          data.isOwnShop && !can("templateRequests.decideOwn") ? (
            <p className="text-sm text-muted-foreground">{t("ownShop")}</p>
          ) : (
            <div className="flex flex-col gap-3 border-t pt-4">
              {data.isOwnShop ? <p className="text-sm text-muted-foreground">{t("ownShopNote")}</p> : null}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <RejectDialog requestId={request._id} />
                <ApproveDialog requestId={request._id} blocked={!data.planAllows || suspended} />
              </div>
            </div>
          )
        ) : null}
      </Card>

      {data.preview && preview ? (
        <Card aria-labelledby="template-preview-title">
          <CardTitle id="template-preview-title">{t("preview")}</CardTitle>
          <p className="text-sm text-muted-foreground">{preview.sample ? t("previewSample") : t("previewBody")}</p>
          <div className="flex justify-center">
            <LookPreview
              look={data.preview.look}
              shop={shop}
              currency={shop.currency}
              products={preview.products}
              label={t("previewLabel", { name: names(request.toTemplate) })}
            />
          </div>
        </Card>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="truncate">{shop.name}</CardTitle>
          <StatusTag kind="shop" status={shop.status} />
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {item(
            t("liveShop"),
            <a href={`/${shop.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">
              /{shop.slug}
              <ExternalLinkIcon className="size-3.5" aria-hidden />
            </a>,
          )}
          {item(t("owner"), shop.ownerEmail ?? "—")}
        </dl>
        {can("shops.view") ? (
          <Link href={adminHref.shop(shop._id)} className="self-start text-sm font-medium hover:underline">
            {t("openShop")}
          </Link>
        ) : null}
      </Card>

      <Card aria-labelledby="past-template-requests-title">
        <CardTitle id="past-template-requests-title">{t("pastRequests")}</CardTitle>
        {data.history.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noPastRequests")}</p>
        ) : (
          <ul className="flex flex-col divide-y text-sm">
            {data.history.map((r) => (
              <li key={r._id}>
                <Link href={adminHref.templateRequest(r._id)} scroll={false} className="flex flex-col gap-1 py-2.5 hover:underline">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">
                      {names(r.fromTemplate)} → {names(r.toTemplate)}
                    </span>
                    <StatusTag kind="change" status={r.status} />
                  </span>
                  <span className="text-muted-foreground">{date(r._creationTime)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

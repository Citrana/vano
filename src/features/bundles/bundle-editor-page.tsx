"use client"

import { useMutation, useQuery } from "convex/react"
import { LayersIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, type ReactNode } from "react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { BUNDLES_MAX } from "../../../convex/lib/bundles/rules"
import { PageTitle } from "@/components/shell/page-title"
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states"
import { QueryBoundary } from "@/components/states/query-boundary"
import { buttonVariants } from "@/components/ui/button"
import { SalesLockCard } from "@/features/sales/sales-list"
import { useHistoryNow } from "@/features/sales-records/use-history-now"
import { BundleEditor, type BundleSubmit } from "./bundle-editor"

const LIST = "/dashboard/promotions/bundles"

/** The "New bundle" / "Edit bundle" pages. Editing sends the version it opened with (`BUNDLE_STALE`). */
function EditorPage({ bundleId }: { bundleId?: string }) {
  const t = useTranslations("Bundles")
  const tc = useTranslations("Common")
  const router = useRouter()
  const now = useHistoryNow()
  const data = useQuery(api.bundles.editor, { bundleId, now })
  const create = useMutation(api.bundles.create)
  const update = useMutation(api.bundles.update)
  const header = <PageTitle title={bundleId ? t("editTitle") : t("newTitle")} backHref={LIST} backLabel={tc("back")} />

  if (data === undefined) return <LoadingState />
  if (bundleId && data.bundle === null) {
    return (
      <div className="mx-auto max-w-2xl">
        {header}
        <EmptyState
          icon={<LayersIcon />}
          title={t("notFound")}
          action={
            <Link href={LIST} className={buttonVariants({ variant: "outline" })}>
              {t("backToList")}
            </Link>
          }
        />
      </div>
    )
  }
  if (!data.entitled) {
    return (
      <div className="mx-auto max-w-2xl">
        {header}
        <SalesLockCard hasSales={data.count > 0} />
      </div>
    )
  }
  if (!bundleId && data.count >= BUNDLES_MAX) {
    return (
      <div className="mx-auto max-w-2xl">
        {header}
        <EmptyState icon={<LayersIcon />} title={t("full")} />
      </div>
    )
  }
  const bundle = data.bundle
  return (
    <div className="mx-auto max-w-2xl">
      {header}
      <Opened
        key={bundle?._id ?? "new"}
        version={bundle?.version ?? null}
        render={(opened) => (
          <BundleEditor
            currency={data.currency}
            categories={data.categories}
            products={data.products}
            initial={bundle}
            onSubmit={async (values: BundleSubmit) => {
              if (bundle) {
                await update({ bundleId: bundle._id as Id<"bundles">, expectedVersion: opened ?? bundle.version, ...values })
                toast.success(t("saved"))
              } else {
                await create(values)
                toast.success(t("created"))
              }
              router.push(LIST)
            }}
          />
        )}
      />
    </div>
  )
}

function Opened({ version, render }: { version: number | null; render: (opened: number | null) => ReactNode }) {
  const [opened] = useState(version)
  return render(opened)
}

export function BundleEditorPage({ bundleId }: { bundleId?: string }) {
  return (
    <QueryBoundary fallback={(retry) => <ErrorState onRetry={retry} />}>
      <EditorPage bundleId={bundleId} />
    </QueryBoundary>
  )
}

"use client"

import { useTranslations } from "next-intl"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { cn } from "cn"
import { SALE_STATUSES, type SaleStatus } from "../../../convex/lib/sales/active"

export type StatusFilter = "all" | SaleStatus
const FILTERS: readonly StatusFilter[] = ["all", ...SALE_STATUSES]

/** The status filter of the Offers and Bundles lists, kept in the address (`?status=`). */
export function useStatusFilter(): StatusFilter {
  const raw = useSearchParams().get("status")
  return raw !== null && (FILTERS as readonly string[]).includes(raw) ? (raw as StatusFilter) : "all"
}

/** Small status chips inside 44px tap targets (shared by Offers and Bundles; same labels). */
export function StatusFilterPills({ filter, label }: { filter: StatusFilter; label: string }) {
  const t = useTranslations("Sales")
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  return (
    <div role="toolbar" aria-label={label} className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
      {FILTERS.map((key) => (
        <button
          key={key}
          type="button"
          aria-pressed={filter === key}
          onClick={() => {
            const next = new URLSearchParams(params)
            next.delete("open")
            if (key === "all") next.delete("status")
            else next.set("status", key)
            const qs = next.toString()
            router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
          }}
          className="group flex min-h-11 shrink-0 items-center rounded-full focus-ring"
        >
          <span
            className={cn(
              "flex h-8 items-center rounded-full border px-3 text-xs font-medium whitespace-nowrap transition-colors",
              filter === key ? "chip-selected" : "bg-card group-hover:bg-muted",
            )}
          >
            {key === "all" ? t("filters.all") : t(`status.${key}`)}
          </span>
        </button>
      ))}
    </div>
  )
}

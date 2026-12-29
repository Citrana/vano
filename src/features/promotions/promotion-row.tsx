"use client"

import type { ReactNode } from "react"
import { StatusTag } from "@/components/data-table/status-tag"
import type { SaleStatus } from "../../../convex/lib/sales/active"

/**
 * One slim row of the Offers and Bundles lists: the text area opens the details
 * panel (a real button, so keyboard and screen readers work), the ⋯ menu stays a
 * separate 44px control. Phones: two lines; computers: one line.
 */
export function PromotionRow({
  name,
  status,
  summary,
  dates,
  menu,
  notes,
  onOpen,
  openLabel,
}: {
  name: string
  status: SaleStatus
  summary: string
  dates: string
  menu: ReactNode
  notes?: ReactNode
  onOpen: () => void
  openLabel: string
}) {
  return (
    <li className="flex flex-col gap-1 py-1.5 ps-4 pe-1">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpen}
          aria-label={openLabel}
          className="focus-ring grid min-h-11 min-w-0 flex-1 gap-x-4 gap-y-0.5 rounded-md text-start md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.4fr)] md:items-center"
        >
          <span className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 truncate text-sm font-semibold">{name}</span>
            <StatusTag kind="sale" status={status} />
          </span>
          <span className="truncate text-sm tabular-nums">{summary}</span>
          <span className="truncate text-xs text-muted-foreground">{dates}</span>
        </button>
        {menu}
      </div>
      {notes}
    </li>
  )
}

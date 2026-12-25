"use client"

import { PlusIcon, ShoppingCartIcon, XIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSyncExternalStore } from "react"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "cn"
import { fabVisible, FAB_COLLAPSED_KEY, parseCollapsed, RECORD_PAGE } from "./fab-rule"
import { useSalesAccess } from "./use-sales-access"

const listeners = new Set<() => void>()
let chosen = false

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function readCollapsed(): boolean {
  if (chosen) return true
  try {
    return parseCollapsed(localStorage.getItem(FAB_COLLAPSED_KEY))
  } catch {
    return false
  }
}

/**
 * "Record a sale", floating at the bottom right of every dashboard page
 * (mounted once by `SellerShell`). Above the phone bottom bar and any phone
 * sticky footer (`--bottom-bar`, `--fab-lift`); pages leave room under their
 * content. Hidden on the Record a sale page and without `ownSales.manage`.
 * From `sm` it shows a label with a small x that shrinks it to the cart icon
 * (remembered in this browser); phones always show the icon.
 */
export function RecordSaleFab() {
  const t = useTranslations("SalesRecords")
  const pathname = usePathname()
  const access = useSalesAccess()
  const collapsed = useSyncExternalStore(subscribe, readCollapsed, () => false)
  if (!fabVisible(pathname, access)) return null

  function collapse() {
    chosen = true
    try {
      localStorage.setItem(FAB_COLLAPSED_KEY, "1")
    } catch {
      /* storage blocked: collapsed until the page reloads */
    }
    listeners.forEach((listener) => listener())
  }

  return (
    <div
      data-print-hide
      className="fixed right-4 bottom-[calc(var(--bottom-bar,0px)+var(--fab-lift,0px)+1rem)] z-30 md:right-6 md:bottom-6"
    >
      <Link
        href={RECORD_PAGE}
        aria-label={t("record")}
        className={cn(
          buttonVariants({ size: "lg" }),
          "size-14 rounded-full p-0 shadow-float",
          !collapsed && "sm:h-12 sm:w-auto sm:gap-2 sm:px-5",
        )}
      >
        <span className="relative flex">
          <ShoppingCartIcon aria-hidden />
          {!collapsed ? <PlusIcon aria-hidden className="absolute -top-1.5 -right-1.5 hidden size-3 stroke-[3] sm:block" /> : null}
        </span>
        <span className={cn("sr-only", !collapsed && "sm:not-sr-only")}>{t("record")}</span>
      </Link>
      {!collapsed ? (
        <button
          type="button"
          onClick={collapse}
          aria-label={t("fab.hideLabel")}
          title={t("fab.hideLabel")}
          className="focus-ring absolute -top-2.5 -left-2.5 hidden size-7 items-center justify-center rounded-full border bg-card text-muted-foreground shadow-float hover:text-foreground before:absolute before:-inset-2 before:content-[''] sm:flex"
        >
          <XIcon className="size-4" aria-hidden />
        </button>
      ) : null}
    </div>
  )
}

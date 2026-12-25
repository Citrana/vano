"use client"

import { PlusIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "cn"
import { fabVisible, RECORD_PAGE } from "./fab-rule"
import { useSalesAccess } from "./use-sales-access"

/**
 * "Record a sale", floating at the bottom right of every dashboard page
 * (mounted once by `SellerShell`). Above the phone bottom bar and any phone
 * sticky footer (`--bottom-bar`, `--fab-lift`); pages leave room under their
 * content. Hidden on the Record a sale page and without `ownSales.manage`.
 */
export function RecordSaleFab() {
  const t = useTranslations("SalesRecords")
  const pathname = usePathname()
  const access = useSalesAccess()
  if (!fabVisible(pathname, access)) return null
  return (
    <Link
      data-print-hide
      href={RECORD_PAGE}
      aria-label={t("record")}
      className={cn(
        buttonVariants({ size: "lg" }),
        "fixed right-4 bottom-[calc(var(--bottom-bar,0px)+var(--fab-lift,0px)+1rem)] z-30 size-14 rounded-full p-0 shadow-float sm:h-12 sm:w-auto sm:gap-2 sm:px-5 md:right-6 md:bottom-6",
      )}
    >
      <PlusIcon aria-hidden />
      <span className="sr-only sm:not-sr-only">{t("record")}</span>
    </Link>
  )
}

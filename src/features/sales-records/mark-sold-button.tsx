"use client"

import { ReceiptTextIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import type { Id } from "../../../convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import { RecordSaleDialog } from "./record-sale-dialog"
import { useSalesAccess } from "./use-sales-access"

/** "Mark as sold" on the product page (every plan); hidden without `ownSales.manage`. */
export function MarkSoldButton({ productId }: { productId: Id<"products"> }) {
  const t = useTranslations("SalesRecords")
  const access = useSalesAccess()
  const [open, setOpen] = useState(false)
  if (!access.ready || !access.allowed) return null
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <ReceiptTextIcon /> {t("markAsSold")}
      </Button>
      <RecordSaleDialog productId={productId} open={open} onOpenChange={setOpen} />
    </>
  )
}

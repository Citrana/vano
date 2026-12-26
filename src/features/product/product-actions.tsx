"use client"

import { useMutation, useQuery } from "convex/react"
import type { OptimisticLocalStore } from "convex/browser"
import { EyeIcon, EyeOffIcon, MoreVerticalIcon, PencilIcon, ReceiptTextIcon, Trash2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { useState, type ReactNode } from "react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { RecordSaleDialog } from "@/features/sales-records/record-sale-dialog"
import { useSalesAccess } from "@/features/sales-records/use-sales-access"
import { useErrorMessage } from "@/lib/use-error-message"
import { DeleteProductDialog } from "./delete-product-dialog"

export type ActionProduct = {
  _id: Id<"products">
  name: string
  /** Hidden by an admin: the seller can't change it. */
  hidden?: boolean
  hiddenBySeller?: boolean
}

type RowPatch = {
  soldOut?: boolean
  featured?: boolean
  fewLeft?: boolean
  backInStock?: boolean
  hiddenBySeller?: boolean
}

/** Updates one product in the cached list right away (the server confirms). */
export function patchList(store: OptimisticLocalStore, productId: Id<"products">, patch: RowPatch) {
  const list = store.getQuery(api.products.listMine, {})
  if (list) store.setQuery(api.products.listMine, {}, list.map((p) => (p._id === productId ? { ...p, ...patch } : p)))
}

/**
 * The actions of one product, shared by the row's "⋯" menu and the details
 * panel: Mark as sold, show / hide, delete (Edit is a link). Permissions as
 * always: editing needs `ownProducts.manage`, recording `ownSales.manage`;
 * the server checks again. `dialogs` must be rendered once by the caller.
 */
export function useProductActions(product: ActionProduct, { onDeleted }: { onDeleted?: () => void } = {}) {
  const t = useTranslations("Dashboard")
  const errorMessage = useErrorMessage()
  const sales = useSalesAccess()
  const viewer = useQuery(api.users.viewer, {})
  const canEdit = viewer?.permissions.includes("ownProducts.manage") ?? false
  const [recording, setRecording] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const setHiddenBySeller = useMutation(api.products.setHiddenBySeller).withOptimisticUpdate((store, { productId, hidden }) =>
    patchList(store, productId, { hiddenBySeller: hidden }),
  )
  const toggleHidden = () => {
    const hidden = product.hiddenBySeller !== true
    setHiddenBySeller({ productId: product._id, hidden })
      .then(() => toast.success(hidden ? t("hiddenToast") : t("shownToast")))
      .catch((error) => toast.error(errorMessage(error)))
  }
  const dialogs: ReactNode = (
    <>
      <DeleteProductDialog productId={product._id} name={product.name} open={deleting} onOpenChange={setDeleting} onDeleted={onDeleted} />
      <RecordSaleDialog productId={product._id} open={recording} onOpenChange={setRecording} />
    </>
  )
  return {
    canEdit,
    canSell: sales.allowed,
    canHide: canEdit && !product.hidden,
    toggleHidden,
    markAsSold: () => setRecording(true),
    askDelete: () => setDeleting(true),
    dialogs,
  }
}

/** The "⋯" menu of a row: Edit, Mark as sold, Hide / Show, Delete. */
export function ProductActionsMenu({ product }: { product: ActionProduct }) {
  const t = useTranslations("Dashboard")
  const tCommon = useTranslations("Common")
  const a = useProductActions(product)
  if (!a.canEdit && !a.canSell) return null
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={t("moreActions", { name: product.name })} />}>
          <MoreVerticalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="min-w-48">
          {a.canEdit ? (
            <DropdownMenuItem className="min-h-11" render={<Link href={`/dashboard/products/${product._id}`} />}>
              <PencilIcon /> {tCommon("edit")}
            </DropdownMenuItem>
          ) : null}
          {a.canSell ? (
            <DropdownMenuItem className="min-h-11" onClick={a.markAsSold}>
              <ReceiptTextIcon /> {t("markAsSold")}
            </DropdownMenuItem>
          ) : null}
          {a.canHide ? (
            <DropdownMenuItem className="min-h-11" onClick={a.toggleHidden}>
              {product.hiddenBySeller ? <EyeIcon /> : <EyeOffIcon />}
              {product.hiddenBySeller ? t("showInShop") : t("hideFromShop")}
            </DropdownMenuItem>
          ) : null}
          {a.canEdit ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="min-h-11 text-destructive" onClick={a.askDelete}>
                <Trash2Icon /> {tCommon("delete")}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {a.dialogs}
    </>
  )
}

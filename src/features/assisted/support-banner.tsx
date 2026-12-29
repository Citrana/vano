"use client"

import { useMutation, useQuery } from "convex/react"
import { LifeBuoyIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import { Button } from "@/components/ui/button"
import { useErrorMessage } from "@/lib/use-error-message"

/**
 * Support mode, clearly marked (CLAUDE.md "Assisted shops"): a strip above
 * the seller screens while an admin with `shops.support` helps a shop, with
 * the way out. Shown only to such admins; the server is the real boundary
 * (`supportAccessFor`), so a stale banner never grants anything.
 */
export function SupportBanner() {
  const t = useTranslations("Assisted.banner")
  const errorMessage = useErrorMessage()
  const router = useRouter()
  const viewer = useQuery(api.users.viewer, {})
  const current = useQuery(
    api.admin.assistedShops.current,
    viewer?.permissions.includes("shops.support") ? {} : "skip",
  )
  const exit = useMutation(api.admin.assistedShops.exitSupport)
  if (!current) return null
  const editing = viewer?.shop?.role === "support" && viewer.shop.id === current.shopId

  async function leave() {
    // Leave the seller screens first: once support ends the admin has no shop, and the
    // dashboard gate would otherwise send them to onboarding before this navigation runs.
    router.replace("/admin/shops")
    try {
      await exit({})
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <div role="status" className="bg-plum text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 text-sm">
        <p className="flex min-w-0 items-center gap-2">
          <LifeBuoyIcon className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">
            <strong className="font-semibold">{t("title")}</strong>{" "}
            {editing ? t("editing", { shop: current.name }) : t("closed", { shop: current.name })}
          </span>
        </p>
        <Button size="sm" variant="secondary" onClick={leave}>
          {t("exit")}
        </Button>
      </div>
    </div>
  )
}

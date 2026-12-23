"use client"

import { useMutation, useQuery } from "convex/react"
import { StoreIcon } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import { EmptyState, LoadingState } from "@/components/states/states"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { shopUrl } from "@/lib/site"
import { useErrorMessage } from "@/lib/use-error-message"

/**
 * The review screen of a shop Shopvano set up under the owner's account
 * (CLAUDE.md "Assisted shops"): the shop is hidden from visitors until they
 * accept; declining deletes it.
 */
export function OfferReview() {
  const t = useTranslations("Assisted.offer")
  const tc = useTranslations("Common")
  const format = useFormatter()
  const errorMessage = useErrorMessage()
  const router = useRouter()
  const offer = useQuery(api.assistedShops.offer, {})
  const accept = useMutation(api.assistedShops.acceptOffer)
  const decline = useMutation(api.assistedShops.declineOffer)
  const [pending, setPending] = useState(false)
  const [confirming, setConfirming] = useState(false)

  if (offer === undefined) return <LoadingState className="min-h-[40vh]" />
  if (offer === null) return <EmptyState icon={<StoreIcon />} title={t("noneTitle")} body={t("noneBody")} />

  async function run(action: "accept" | "decline") {
    setPending(true)
    try {
      if (action === "accept") {
        await accept({})
        toast.success(t("accepted"))
        router.replace("/dashboard")
      } else {
        await decline({})
        toast.success(t("declined"))
        router.replace("/onboarding")
      }
    } catch (error) {
      toast.error(errorMessage(error))
      setPending(false)
    }
  }

  return (
    <Card className="mx-auto w-full max-w-md gap-5">
      <div className="flex items-center gap-3">
        <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted">
          {offer.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
            <img src={offer.logoUrl} alt="" className="size-full object-cover" />
          ) : (
            <StoreIcon className="size-6 text-muted-foreground" aria-hidden />
          )}
        </span>
        <div className="flex min-w-0 flex-col">
          <h1 className="font-heading text-xl font-bold tracking-tight break-words">{offer.shopName}</h1>
          <span className="truncate text-sm text-muted-foreground">{shopUrl(offer.slug)}</span>
        </div>
      </div>
      <p className="text-sm">{t("body")}</p>
      {offer.expiresAt ? (
        <p className="text-sm text-muted-foreground">
          {t("expires", { date: format.dateTime(offer.expiresAt, { dateStyle: "medium" }) })}
        </p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button size="lg" disabled={pending} onClick={() => run("accept")}>
          {t("accept")}
        </Button>
        <Button size="lg" variant="outline" disabled={pending} onClick={() => setConfirming(true)}>
          {t("decline")}
        </Button>
      </div>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogTitle>{t("declineTitle", { shop: offer.shopName })}</DialogTitle>
          <DialogDescription>{t("declineBody")}</DialogDescription>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{tc("cancel")}</DialogClose>
            <Button variant="destructive" disabled={pending} onClick={() => run("decline")}>
              {t("declineConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

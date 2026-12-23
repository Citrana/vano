"use client"

import { useMutation, useQuery } from "convex/react"
import { LifeBuoyIcon } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { useNow } from "@/features/billing/use-billing"
import { useErrorMessage } from "@/lib/use-error-message"
import { ClaimLink } from "./claim-link"

/**
 * In the admin shop drawer (CLAUDE.md "Assisted shops"): whether the shop
 * lets Shopvano support in (waiting for its owner, or "Let Shopvano help me" on),
 * the claim link of an unclaimed shop, and the way into support mode. The
 * server checks again (`enterSupport`); never on a shop the admin owns.
 */
export function ShopSupportCard({ shopId }: { shopId: Id<"shops"> }) {
  const t = useTranslations("Assisted.admin")
  const format = useFormatter()
  const errorMessage = useErrorMessage()
  const router = useRouter()
  const now = useNow()
  const status = useQuery(api.admin.assistedShops.status, { shopId })
  const enter = useMutation(api.admin.assistedShops.enterSupport)
  const renew = useMutation(api.admin.assistedShops.renewClaim)
  const revoke = useMutation(api.admin.assistedShops.revokeClaim)
  const [token, setToken] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  if (!status) return null

  const granted = status.supportUntil !== null && status.supportUntil > now
  const allowed = status.assistedState !== null || granted

  async function run(action: () => Promise<void>) {
    setPending(true)
    try {
      await action()
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setPending(false)
    }
  }

  const stateText =
    status.assistedState === "unclaimed"
      ? t("stateUnclaimed")
      : status.assistedState === "pendingAcceptance"
        ? t("statePending", { date: status.offerExpiresAt ? format.dateTime(status.offerExpiresAt, { dateStyle: "medium" }) : "" })
        : granted && status.supportUntil !== null
          ? t("stateGranted", { date: format.dateTime(status.supportUntil, { dateStyle: "medium", timeStyle: "short" }) })
          : t("stateClosed")

  return (
    <Card>
      <CardTitle className="flex items-center gap-2">
        <LifeBuoyIcon className="size-4" aria-hidden />
        {t("supportTitle")}
      </CardTitle>
      <p className="text-sm text-muted-foreground">{stateText}</p>
      <div>
        <Button
          disabled={!allowed || pending || status.inSupport}
          onClick={() =>
            run(async () => {
              await enter({ shopId })
              router.push("/dashboard")
            })
          }
        >
          {status.inSupport ? t("inSupport") : t("openSupport")}
        </Button>
      </div>
      {status.assistedState === "unclaimed" && status.claim ? (
        <div className="flex flex-col gap-3 border-t pt-4">
          <p className="text-sm">
            {status.claim.status === "pending" && status.claim.expiresAt > now
              ? t("claimPending", { email: status.claim.email, date: format.dateTime(status.claim.expiresAt, { dateStyle: "medium" }) })
              : status.claim.status === "revoked"
                ? t("claimRevoked")
                : t("claimExpired")}
          </p>
          {token ? <ClaimLink token={token} /> : null}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() =>
                run(async () => {
                  const result = await renew({ shopId })
                  setToken(result.token)
                  toast.success(result.emailSent ? t("renewedEmailed") : t("renewed"))
                })
              }
            >
              {t("renewClaim")}
            </Button>
            {status.claim.status === "pending" ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() =>
                  run(async () => {
                    await revoke({ shopId })
                    setToken(null)
                    toast.success(t("revoked"))
                  })
                }
              >
                {t("revokeClaim")}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </Card>
  )
}

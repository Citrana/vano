"use client"

import { useConvexAuth, useMutation, useQuery } from "convex/react"
import { LinkIcon, StoreIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { api } from "../../../convex/_generated/api"
import { claimPath } from "../../../convex/lib/assisted"
import { EmptyState, LoadingState } from "@/components/states/states"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { withNext } from "@/features/auth/next-param"
import { useNow } from "@/features/billing/use-billing"
import { useErrorMessage } from "@/lib/use-error-message"

/**
 * The page of a claim link (CLAUDE.md "Assisted shops"): Shopvano set up a shop
 * for someone with no account. Signed out → create the account (sign-up
 * proves the address with its code) or sign in, then come back here; signed
 * in → "Take over my shop". The server checks the address matches, so the
 * link alone never gives the shop to anyone. Expired, cancelled and used
 * links each explain themselves.
 */
export function ClaimShop({ token }: { token: string }) {
  const t = useTranslations("Assisted.claim")
  const { isLoading, isAuthenticated } = useConvexAuth()
  const preview = useQuery(api.assistedShops.claimPreview, { token })
  const claim = useMutation(api.assistedShops.claimShop)
  const errorMessage = useErrorMessage()
  const router = useRouter()
  const now = useNow()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const here = claimPath(token)

  if (preview === undefined || isLoading) return <LoadingState className="min-h-[40vh]" />

  const unusable =
    preview.state === "invalid"
      ? "invalid"
      : preview.state === "claimed"
        ? "used"
        : preview.state === "pending" && preview.expiresAt <= now
          ? "expired"
          : preview.state === "pending"
            ? null
            : preview.state
  if (preview.state === "invalid" || unusable) {
    return (
      <EmptyState
        className="w-full max-w-sm"
        icon={<LinkIcon />}
        title={t(`${unusable ?? "invalid"}Title`)}
        body={t(`${unusable ?? "invalid"}Body`)}
        action={
          <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>
            {t("goDashboard")}
          </Link>
        }
      />
    )
  }

  async function take() {
    setError(null)
    setBusy(true)
    try {
      await claim({ token })
      router.replace("/dashboard")
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <Card className="w-full max-w-sm gap-5">
      <div className="flex items-center gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted">
          {preview.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
            <img src={preview.logoUrl} alt="" className="size-full object-cover" />
          ) : (
            <StoreIcon className="size-5 text-muted-foreground" aria-hidden />
          )}
        </span>
        <h1 className="font-heading text-xl font-bold tracking-tight break-words">
          {t("title", { shop: preview.shopName })}
        </h1>
      </div>
      <p className="text-sm text-muted-foreground">{t("body")}</p>
      <p className="text-sm">{t("useAddress", { email: preview.maskedEmail })}</p>
      {isAuthenticated ? (
        <>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <Button size="lg" disabled={busy} onClick={take}>
            {t("take", { shop: preview.shopName })}
          </Button>
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <Link href={withNext("/signup", here)} className={buttonVariants({ size: "lg" })}>
            {t("createAccount")}
          </Link>
          <Link href={withNext("/login", here)} className={buttonVariants({ variant: "outline", size: "lg" })}>
            {t("signIn")}
          </Link>
        </div>
      )}
    </Card>
  )
}

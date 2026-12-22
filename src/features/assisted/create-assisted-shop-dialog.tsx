"use client"

import { useConvex, useMutation } from "convex/react"
import { ConvexError } from "convex/values"
import { PlusIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import { normalizeEmail } from "../../../convex/lib/credentials"
import { ERROR_CODES, type ErrorCode } from "../../../convex/lib/errors"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ShopForm, type ShopSubmit } from "@/features/shop/shop-form"
import { useErrorMessage } from "@/lib/use-error-message"
import { ClaimLink } from "./claim-link"

/** Problems the shop form can show next to one of its own fields. */
const FORM_CODES: readonly ErrorCode[] = [
  "SLUG_INVALID",
  "SLUG_RESERVED",
  "SLUG_TAKEN",
  "NAME_INVALID",
  "PHONE_INVALID",
  "CITY_INVALID",
  "COUNTRY_INVALID",
  "CATEGORIES_REQUIRED",
]

type Step =
  | { kind: "form" }
  | { kind: "confirm"; mode: "new" | "existing"; values: ShopSubmit }
  | { kind: "done"; mode: "new" | "existing"; token: string | null; emailSent: boolean }

/**
 * "Create assisted shop" (CLAUDE.md "Assisted shops"): the admin fills in
 * the seller's name, email, WhatsApp number and shop. Before anything is
 * written, `preview` runs the same checks as the creation (limits, an
 * account that already has a shop, a taken link…) and its error shows here;
 * then the admin confirms. A new email gets a claim link, an existing
 * account an offer to accept.
 */
export function CreateAssistedShopDialog() {
  const t = useTranslations("Assisted.admin")
  const tc = useTranslations("Common")
  const te = useTranslations("Errors")
  const errorMessage = useErrorMessage()
  const convex = useConvex()
  const create = useMutation(api.admin.assistedShops.create)
  const [open, setOpen] = useState(false)
  const [ownerName, setOwnerName] = useState("")
  const [ownerEmail, setOwnerEmail] = useState("")
  const [emailError, setEmailError] = useState<string | null>(null)
  const [problem, setProblem] = useState<ErrorCode | null>(null)
  const [step, setStep] = useState<Step>({ kind: "form" })
  const [pending, setPending] = useState(false)

  function reset(next: boolean) {
    setOpen(next)
    if (!next) {
      setStep({ kind: "form" })
      setProblem(null)
      setEmailError(null)
      setOwnerName("")
      setOwnerEmail("")
    }
  }

  async function check(values: ShopSubmit) {
    setProblem(null)
    const email = normalizeEmail(ownerEmail)
    if (email === null) {
      setEmailError(te("EMAIL_INVALID"))
      return
    }
    setEmailError(null)
    const result = await convex.query(api.admin.assistedShops.preview, { ...values, ownerEmail: email, ownerName: ownerName || undefined })
    if (result.ok) {
      setStep({ kind: "confirm", mode: result.mode, values })
      return
    }
    const code = (ERROR_CODES as readonly string[]).includes(result.code) ? (result.code as ErrorCode) : "NOT_FOUND"
    // A problem with one of the form's fields shows next to it; the rest shows here.
    if (FORM_CODES.includes(code)) throw new ConvexError({ code })
    setProblem(code)
  }

  async function confirm() {
    if (step.kind !== "confirm") return
    setPending(true)
    try {
      const result = await create({ ...step.values, ownerEmail: normalizeEmail(ownerEmail) ?? ownerEmail, ownerName: ownerName || undefined })
      setStep({ kind: "done", mode: result.mode, token: result.token, emailSent: result.emailSent })
    } catch (error) {
      // The creation re-checks everything: show what it found and go back to the form.
      setStep({ kind: "form" })
      toast.error(errorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <PlusIcon />
        {t("open")}
      </Button>
      <Dialog open={open} onOpenChange={reset}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogTitle>{t("title")}</DialogTitle>
        {step.kind === "form" || step.kind === "confirm" ? (
          <div hidden={step.kind !== "form"} className="flex flex-col gap-5">
            <DialogDescription>{t("intro")}</DialogDescription>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="ownerName" label={t("ownerName")}>
                {(p) => <Input {...p} value={ownerName} autoComplete="off" onChange={(e) => setOwnerName(e.target.value)} />}
              </Field>
              <Field id="ownerEmail" label={t("ownerEmail")} required error={emailError ?? undefined} help={t("ownerEmailHelp")}>
                {(p) => (
                  <Input
                    {...p}
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                  />
                )}
              </Field>
            </div>
            {problem ? (
              <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
                {te(problem)}
              </p>
            ) : null}
            <ShopForm mode="create" submitLabel={t("check")} onSubmit={check} />
          </div>
        ) : null}
        {step.kind === "confirm" ? (
          <div className="flex flex-col gap-4">
            <DialogDescription>
              {step.mode === "new"
                ? t("confirmNew", { shop: step.values.name, email: ownerEmail })
                : t("confirmExisting", { shop: step.values.name, email: ownerEmail })}
            </DialogDescription>
            <DialogFooter>
              <Button variant="outline" disabled={pending} onClick={() => setStep({ kind: "form" })}>
                {tc("back")}
              </Button>
              <Button disabled={pending} onClick={confirm}>
                {pending ? t("creating") : t("create")}
              </Button>
            </DialogFooter>
          </div>
        ) : null}
        {step.kind === "done" ? (
          <div className="flex flex-col gap-4">
            <DialogDescription>{step.mode === "new" ? t("doneNew") : t("doneExisting")}</DialogDescription>
            {step.token ? (
              <>
                <p className="text-sm">{step.emailSent ? t("emailed", { email: ownerEmail }) : t("notEmailed")}</p>
                <ClaimLink token={step.token} />
                <p className="text-xs text-muted-foreground">{t("shownOnce")}</p>
              </>
            ) : (
              <p className="text-sm">{step.emailSent ? t("offerEmailed", { email: ownerEmail }) : t("offerNotEmailed")}</p>
            )}
            <DialogFooter>
              <DialogClose render={<Button />}>{tc("close")}</DialogClose>
            </DialogFooter>
          </div>
        ) : null}
      </DialogContent>
      </Dialog>
    </>
  )
}

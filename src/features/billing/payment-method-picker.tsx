"use client"

import { useMutation, useQuery } from "convex/react"
import { CreditCardIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { useMemo, useState } from "react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { BillingPeriod } from "../../../convex/lib/billingPeriods"
import { methodsFor, type PaymentMethod } from "../../../convex/lib/paymentMethods"
import { SupportLink } from "@/components/support/support-link"
import { NativeSelect } from "@/components/ui/native-select"
import mpesaLogo from "@/assets/images/logo/M-PESA_LOGO-01.svg.webp"
import { countryName, countryOptions } from "@/features/shop/countries"
import { useErrorMessage } from "@/lib/use-error-message"

const DEFAULT_COUNTRY = "KE"

/** The official logo file when we have one; the standard card icon otherwise. */
function MethodLogo({ method }: { method: PaymentMethod }) {
  if (method === "mpesa") return <Image src={mpesaLogo} alt="" className="h-7 w-auto" />
  return <CreditCardIcon className="size-6" aria-hidden />
}

/**
 * "How do you want to pay?": a country, then that country's payment methods
 * (`convex/lib/paymentMethods.ts`) as logo + name buttons. The choice only
 * starts the checkout (`billing.startCheckout`); the amount and plan come
 * from the server, and the provider's name is never shown.
 */
export function PaymentMethodPicker({
  plan,
  period = 1,
  available,
}: {
  plan: "pro" | "business"
  period?: BillingPeriod
  available: boolean
}) {
  const t = useTranslations("Billing.change")
  const locale = useLocale()
  const router = useRouter()
  const errorMessage = useErrorMessage()
  const shop = useQuery(api.shops.myShop, {})
  const startCheckout = useMutation(api.billing.startCheckout)
  const countries = useMemo(() => countryOptions(locale), [locale])
  const [chosen, setChosen] = useState<string | null>(null)
  const [starting, setStarting] = useState<PaymentMethod | null>(null)

  const country = chosen ?? shop?.country ?? DEFAULT_COUNTRY
  const methods = methodsFor(country)

  async function pay(method: PaymentMethod) {
    setStarting(method)
    try {
      const paymentId = await startCheckout({ plan, period, country, method })
      router.push(`/dashboard/plan/checkout/${paymentId}`)
    } catch (error) {
      toast.error(errorMessage(error))
      setStarting(null)
    }
  }

  return (
    <section aria-labelledby="pay-title" className="flex flex-col gap-3">
      <h3 id="pay-title" className="text-sm font-semibold">
        {t("payTitle")}
      </h3>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="text-muted-foreground">{t("chooseCountry")}</span>
        <NativeSelect value={country} onChange={(event) => setChosen(event.target.value)} disabled={starting !== null}>
          <optgroup label="—">
            {countries.priority.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="A–Z">
            {countries.rest.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </optgroup>
        </NativeSelect>
      </label>

      {methods.length === 0 ? (
        <p role="status" className="flex flex-col items-start gap-1 rounded-lg bg-secondary p-3 text-sm">
          <span>{t("notAvailable", { country: countryName(country, locale) })}</span>
          <SupportLink context="payments" text="label" />
        </p>
      ) : (
        <div role="group" aria-label={t("chooseMethod")} className="grid gap-2 sm:grid-cols-2">
          {methods.map((method) => (
            <button
              key={method}
              type="button"
              disabled={!available || starting !== null}
              onClick={() => pay(method)}
              className="focus-ring flex min-h-14 items-center justify-center gap-3 rounded-md border bg-card px-4 py-2 text-base font-semibold transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50"
            >
              <MethodLogo method={method} />
              <span>{starting === method ? t("starting") : t(`methods.${method}`)}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

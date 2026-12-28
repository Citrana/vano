"use client"

import { useQuery } from "convex/react"
import { CoinsIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { api } from "../../../convex/_generated/api"
import { isSwitchable } from "../../../convex/lib/currencyChange"
import { SWITCHABLE_CURRENCIES, type Currency } from "../../../convex/lib/money"
import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { NativeSelect } from "@/components/ui/native-select"
import { CurrencyChangeDialog } from "./currency-change-dialog"

/**
 * "Currency" in Shop settings (CLAUDE.md "Money"): pick another currency,
 * Save, then confirm what changes. Owner and Managers (`ownShop.manage`)
 * only; hidden from support mode and read-only on a suspended shop.
 */
export function CurrencyCard({ currency, disabled = false }: { currency: Currency; disabled?: boolean }) {
  const t = useTranslations("CurrencyChange")
  const tCur = useTranslations("Currencies")
  const viewer = useQuery(api.users.viewer, {})
  const [target, setTarget] = useState<Currency>(currency)
  const [open, setOpen] = useState(false)

  const allowed = viewer?.permissions.includes("ownShop.manage") && viewer.shop?.role !== "support"
  if (!allowed) return null

  // The current currency is listed too, even when it can't be switched back to (CDF, EUR).
  const options: Currency[] = isSwitchable(currency) ? [...SWITCHABLE_CURRENCIES] : [currency, ...SWITCHABLE_CURRENCIES]

  return (
    <Card className="gap-3">
      <CardTitle className="flex items-center gap-2">
        <CoinsIcon className="size-4" aria-hidden />
        {t("title")}
      </CardTitle>
      <p className="text-sm text-muted-foreground">{t("body")}</p>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex flex-col gap-1.5 sm:w-64">
          <span className="text-sm font-medium">{t("label")}</span>
          <NativeSelect
            value={target}
            disabled={disabled}
            onChange={(e) => setTarget(e.target.value as Currency)}
          >
            {options.map((c) => (
              <option key={c} value={c} disabled={c === currency && target !== currency && !isSwitchable(c)}>
                {tCur(c)}
              </option>
            ))}
          </NativeSelect>
        </label>
        <Button disabled={disabled || target === currency || !isSwitchable(target)} onClick={() => setOpen(true)}>
          {t("save")}
        </Button>
      </div>
      {open ? (
        <CurrencyChangeDialog
          from={currency}
          to={target}
          onClose={() => {
            setOpen(false)
          }}
        />
      ) : null}
    </Card>
  )
}

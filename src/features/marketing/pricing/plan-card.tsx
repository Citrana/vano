import { CheckIcon, MessageCircleIcon } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { OpenShopCta } from "@/features/marketing/shared/open-shop-cta"
import { talkHref } from "@/features/marketing/shared/site-config"
import { formatPlanPrice, type Plan } from "./plans"

export async function PlanCard({ plan, locale }: { plan: Plan; locale: string }) {
  const t = await getTranslations("Pricing")
  const highlight = plan.highlight === true
  const headingId = `plan-${plan.id}`

  return (
    <article
      aria-labelledby={headingId}
      className={cn(
        "relative flex h-full flex-col gap-5 rounded-xl border bg-card p-6",
        // Pro: a stronger plum line (border + 1px ring, no layout shift).
        highlight && "border-plum/60 ring-1 ring-plum/60",
      )}
    >
      {highlight ? <Badge className="absolute -top-3 left-6 h-7 px-3 text-sm">{t("mostPopular")}</Badge> : null}
      <div className="flex flex-col gap-1">
        <h2 id={headingId} className="text-xl font-extrabold">
          {plan.name}
        </h2>
        <p className="text-base text-muted-foreground">{t(`plans.${plan.id}.tagline`)}</p>
      </div>
      <div className="flex flex-col">
        {plan.priceMinor === null ? (
          <>
            <p className="font-heading text-3xl font-extrabold tracking-tight">{t("customPrice")}</p>
            <p className="text-sm text-muted-foreground">{t("plans.enterprise.priceNote")}</p>
          </>
        ) : (
          <p className="flex items-baseline gap-1">
            <span className="font-heading text-4xl font-extrabold tracking-tight tabular-nums">{formatPlanPrice(plan.priceMinor, locale)}</span>
            {plan.priceMinor > 0 ? <span className="text-base text-muted-foreground">{t("perMonth")}</span> : null}
          </p>
        )}
        {plan.periodSavingPercent !== null ? (
          <p className="mt-1 text-sm text-muted-foreground">{t("periodNote", { percent: plan.periodSavingPercent })}</p>
        ) : null}
      </div>
      <ul className="flex flex-1 flex-col gap-2.5">
        {plan.features.map((f) => (
          <li key={f.key} className="flex items-start gap-2 text-base">
            <CheckIcon className="mt-0.5 size-5 shrink-0 text-success" strokeWidth={3} aria-hidden />
            <span>
              {f.label}
              {f.hint ? <span className="block text-sm text-muted-foreground">{f.hint}</span> : null}
            </span>
          </li>
        ))}
      </ul>
      {/* mt-auto pins the button to the card bottom so all cards line up. */}
      <div className="mt-auto">
        {plan.cta === "talk" ? (
          <a
            href={talkHref(t("enterpriseMessage"))}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline", size: "lg", className: "w-full" })}
          >
            <MessageCircleIcon aria-hidden />
            {t("ctaTalk")}
          </a>
        ) : plan.cta === "buy" ? (
          <div className="flex flex-col gap-2">
            <OpenShopCta variant="outline" plan={plan.id === "business" ? "business" : undefined} label={t("ctaBuy", { plan: plan.name })} className="w-full" />
            <p className="text-center text-sm text-muted-foreground">{t("buyNote")}</p>
          </div>
        ) : (
          <OpenShopCta
            variant={highlight ? "default" : "outline"}
            label={plan.cta === "free" ? t("ctaFree") : t("ctaTrial")}
            className="w-full"
          />
        )}
      </div>
    </article>
  )
}

"use client"

import { useTranslations } from "next-intl"
import type { FeatureFlag } from "../../../convex/lib/planFeatures"
import { PlanLockCard } from "@/features/billing/plan-lock-card"

export type AnalyticsFeature = Extract<FeatureFlag, "salesInsights" | "shopStats" | "salesRefunds" | "customerList" | "salesAttribution" | "offerResults">

/** The existing lock card for one Analytics part: "Available on {plan}" and an upgrade (a member who can't buy is told to ask the owner). */
export function AnalyticsLock({ feature }: { feature: AnalyticsFeature }) {
  const t = useTranslations("Analytics.lock")
  return (
    <PlanLockCard
      feature={feature}
      title={(plan) => t(`${feature}.title`, { plan })}
      body={t(`${feature}.body`)}
      action={(plan) => t("action", { plan })}
    />
  )
}

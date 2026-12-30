"use client"

import { useQuery } from "convex/react"
import { useTranslations } from "next-intl"
import { useCallback, useSyncExternalStore } from "react"
import { api } from "../../../convex/_generated/api"
import { canShopDo } from "../../../convex/lib/entitlements"
import { daysLeft } from "../../../convex/lib/plans"
import { toPlanLimits } from "../../../convex/lib/planFeatures"
import { visibleNav, type NavCounts } from "@/components/shell/nav/nav-model"
import { useMyBilling, useNow, useShopLimits } from "@/features/billing/use-billing"
import { usePlanName, useUpgradePlanNames } from "@/features/billing/use-plan-catalog"
import { supportHref } from "@/features/marketing/shared/site-config"
import { DIVIDER_BEFORE, sectionHref, SELLER_NAV, type SellerNavBadge, type SellerNavItem, type SellerSection, type SellerTab } from "./seller-nav"

/**
 * Live counts for seller menu badges. Counts come from real tables, never
 * from notifications (CLAUDE.md "Notifications"). None yet: a new badge
 * adds a `SellerNavBadge` key and its field here.
 */
export function useSellerNavCounts(): NavCounts<SellerNavBadge> {
  return {}
}

const SECTION_ITEM_KEYS: Record<string, true> = { sales: true, promotions: true, settings: true, plan: true }

/**
 * Everything the seller menus draw: the items the viewer may open, which
 * ones need a plan feature the shop lacks, badge counts and labels.
 */
export function useSellerNav() {
  const t = useTranslations("Seller")
  const tb = useTranslations("Billing")
  const ts = useTranslations("Support")
  const viewer = useQuery(api.users.viewer, {})
  const billing = useShopLimits()
  const upgradePlan = useUpgradePlanNames()
  const counts = useSellerNavCounts()
  const planName = usePlanName()
  // null for roles that can't see billing; the Plan item is hidden for them anyway.
  const myBilling = useMyBilling()
  const now = useNow()
  const permissions = viewer?.permissions ?? []
  // A tabbed item opens its first tab the viewer may open; Help is a mailto: only its subject needs the viewer's language.
  const all = visibleNav(permissions, SELLER_NAV).map((item) =>
    item.external
      ? { ...item, href: supportHref(ts("subject.dashboard")) }
      : item.key in SECTION_ITEM_KEYS
        ? { ...item, href: sectionHref(item.key as SellerSection, permissions) }
        : item,
  )
  const items = all.filter((item) => !item.external)
  const help = all.find((item) => item.external) ?? null
  // Locks show only once the plan is known, so they never flash.
  const limits = billing ? toPlanLimits(billing.limits) : null

  const locked = useCallback(
    (item: SellerNavItem) =>
      item.feature !== undefined &&
      limits !== null &&
      canShopDo(limits, { kind: "feature", feature: item.feature }) !== null,
    [limits],
  )

  return {
    viewer,
    items,
    help,
    counts,
    locked,
    label: (item: SellerNavItem) => t(`nav.${item.key}`),
    tabsLabel: t("tabsLabel"),
    tabLabel: (tab: SellerTab) => t(`tabs.${tab.key}`),
    /** Whether a tab's page needs a plan feature the shop lacks. */
    tabLocked: (tab: SellerTab) =>
      tab.feature !== undefined && limits !== null && canShopDo(limits, { kind: "feature", feature: tab.feature }) !== null,
    tabLockLabel: (tab: SellerTab) => (tab.feature ? t("locked", { plan: upgradePlan(tab.feature) }) : ""),
    actionLabel: () => t("nav.recordSaleAction"),
    lockLabel: (item: SellerNavItem) => (item.feature ? t("locked", { plan: upgradePlan(item.feature) }) : ""),
    /** "Pro · 30 days left" under "Plan & billing"; just the plan name when nothing is running; nothing while loading. */
    sublabel: (item: SellerNavItem) => {
      if (item.key !== "plan" || !myBilling) return null
      const name = planName(myBilling.effectivePlan)
      const running = (myBilling.status === "trialing" || myBilling.status === "active") && myBilling.periodEnd !== null
      return running ? t("nav.planLine", { plan: name, left: tb("daysLeft", { count: daysLeft(myBilling.periodEnd!, now) }) }) : name
    },
    separatorBefore: (item: SellerNavItem) => item.key === DIVIDER_BEFORE,
  }
}

// Desktop sidebar collapsed or not: a per-browser convenience (CLAUDE.md
// "Browser storage"); storage may be blocked, so it falls back to open.
const COLLAPSED_KEY = "vano.sellerNav.collapsed"
const listeners = new Set<() => void>()
/** This tab's choice (also works when storage is blocked). */
let chosen: boolean | undefined

function readCollapsed(): boolean {
  if (chosen !== undefined) return chosen
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === "1"
  } catch {
    return false
  }
}

function subscribe(onChange: () => void) {
  // Another tab changed it: follow the stored value.
  const onStorage = () => {
    chosen = undefined
    onChange()
  }
  listeners.add(onChange)
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener("storage", onStorage)
  }
}

export function useSidebarCollapsed(): [boolean, (next: boolean) => void] {
  const collapsed = useSyncExternalStore(subscribe, readCollapsed, () => false)
  const set = useCallback((next: boolean) => {
    chosen = next
    try {
      window.localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0")
    } catch {
      // Storage blocked: the choice lasts until the page reloads.
    }
    listeners.forEach((listener) => listener())
  }, [])
  return [collapsed, set]
}

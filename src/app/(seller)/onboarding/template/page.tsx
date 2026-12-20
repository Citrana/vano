"use client"

import { use } from "react"
import { Brand } from "@/components/shell/brand"
import { SellerGate } from "@/features/auth/gates"
import { SignOutButton } from "@/features/auth/sign-out-button"
import { BUSINESS_CHECKOUT_HREF, startPlanParam } from "@/features/billing/start-plan"
import { LanguageSwitcher } from "@/features/i18n/language-switcher"
import { TemplateStep } from "@/features/shop-templates/onboarding/template-step"

/**
 * Onboarding, step 2 (CLAUDE.md "Shop templates"): choose a template for
 * the shop just created. Then the dashboard, or the Business payment for
 * a "Get Business" sign-up.
 */
export default function OnboardingTemplatePage({ searchParams }: { searchParams: Promise<{ plan?: string | string[] }> }) {
  const startPlan = startPlanParam(use(searchParams).plan)
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between px-4">
        <Brand />
        <div className="flex items-center gap-1">
          <LanguageSwitcher />
          <SignOutButton />
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-4 pb-10">
        <SellerGate need="shop">
          <TemplateStep next={startPlan ? BUSINESS_CHECKOUT_HREF : "/dashboard"} />
        </SellerGate>
      </main>
    </div>
  )
}

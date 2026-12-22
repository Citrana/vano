"use client"

import { Brand } from "@/components/shell/brand"
import { OfferReview } from "@/features/assisted/offer-review"
import { SellerGate } from "@/features/auth/gates"
import { SignOutButton } from "@/features/auth/sign-out-button"
import { LanguageSwitcher } from "@/features/i18n/language-switcher"

/** A shop Shopvano set up under this account, waiting for the owner's answer (CLAUDE.md "Assisted shops"). */
export default function OfferPage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex h-14 w-full max-w-2xl items-center justify-between px-4">
        <Brand />
        <div className="flex items-center gap-1">
          <LanguageSwitcher />
          <SignOutButton />
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-4 pb-10">
        <SellerGate need="offer">
          <OfferReview />
        </SellerGate>
      </main>
    </div>
  )
}

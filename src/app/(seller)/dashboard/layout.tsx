import { SellerGate } from "@/features/auth/gates"
import { BillingBanner } from "@/features/billing/billing-banner"
import { SellerPageGuard } from "@/features/seller-nav/page-guard"
import { SellerShell } from "@/features/seller-nav/seller-shell"
import { AnnouncementBanner } from "@/features/shop/announcement-banner"
import { ShopSuspendedBanner } from "@/features/shop/shop-suspended-banner"

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <SellerGate need="shop">
      <SellerShell>
        <div data-print-hide>
          <AnnouncementBanner />
          <ShopSuspendedBanner />
          <BillingBanner />
        </div>
        {/* Room for the bottom bar (`--bottom-bar`, set by SellerShell) and the floating Record a sale button. */}
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-[calc(var(--bottom-bar)+6rem)] md:pb-24">
          <SellerPageGuard>{children}</SellerPageGuard>
        </main>
      </SellerShell>
    </SellerGate>
  )
}

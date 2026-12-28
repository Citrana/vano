"use client"

import { PanelLeftCloseIcon, PanelLeftOpenIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import type { ReactNode } from "react"
import { cn } from "cn"
import { Brand } from "@/components/shell/brand"
import { SideNav } from "@/components/shell/nav/side-nav"
import { ProfileMenu } from "@/components/shell/profile-menu"
import { Button } from "@/components/ui/button"
import { SupportBanner } from "@/features/assisted/support-banner"
import { NotificationBell } from "@/features/notifications/notification-bell"
import { ShopSwitcher } from "@/features/team/shop-switcher"
import { RecordSaleFab } from "@/features/sales-records/record-sale-fab"
import { SellerBottomBar } from "./seller-bottom-bar"
import { HelpLink } from "./help-link"
import { SELLER_HOME } from "./seller-nav"
import { useSellerNav, useSidebarCollapsed } from "./use-seller-nav"

/**
 * Seller frame. Top bar: logo, shop switcher (team accounts), bell, avatar
 * menu (admin, language, sign out). From `md`: a flat, collapsible left sidebar (Help above the collapse button). Phones: a bottom
 * bar + "More" sheet. All three menus come from `SELLER_NAV`.
 *
 * `RecordSaleFab` floats bottom right on every page; `--fab-lift` raises it above a phone's sticky
 * footer (`data-sticky-footer`).
 *
 * `--bottom-bar` is the bottom bar's height (0 from `md`): sticky footers
 * and the page's bottom padding use it so nothing hides under the bar.
 */
export function SellerShell({ children }: { children: ReactNode }) {
  const t = useTranslations("Seller")
  const nav = useSellerNav()
  const [collapsed, setCollapsed] = useSidebarCollapsed()
  const { viewer } = nav

  return (
    <div className="flex flex-1 flex-col [--bottom-bar:calc(4rem+env(safe-area-inset-bottom))] max-sm:has-[[data-sticky-footer]]:[--fab-lift:4.25rem] md:[--bottom-bar:0px]">
      <SupportBanner />
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="flex h-14 items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-3">
            <Brand href={SELLER_HOME} className="text-xl sm:text-2xl" />
            <ShopSwitcher />
          </div>
          {viewer ? (
            <div className="flex items-center gap-1">
              <NotificationBell allHref="/dashboard/notifications" />
              <ProfileMenu email={viewer.email} isAdmin={viewer.isAdmin} />
            </div>
          ) : null}
        </div>
      </header>

      <div className="flex flex-1">
        <aside
          id="seller-sidebar"
          className={cn(
            "sticky top-14 hidden h-[calc(100dvh-3.5rem)] shrink-0 flex-col justify-between gap-4 overflow-y-auto border-r bg-card py-4 md:flex",
            collapsed ? "w-16 px-2" : "w-60 px-3",
          )}
        >
          <SideNav
            items={nav.items}
            ariaLabel={t("menu")}
            separatorBefore={nav.separatorBefore}
            label={nav.label}
            counts={nav.counts}
            badgeLabel={(count) => t("badge", { count })}
            locked={nav.locked}
            lockLabel={nav.lockLabel}
            actionLabel={nav.actionLabel}
            sublabel={nav.sublabel}
            collapsed={collapsed}
          />
          <div className="flex flex-col gap-1">
          <HelpLink item={nav.help} collapsed={collapsed} />
          <Button
            variant="ghost"
            size={collapsed ? "icon" : "default"}
            className={cn("text-muted-foreground", collapsed ? "self-center" : "justify-start")}
            aria-controls="seller-sidebar"
            aria-expanded={!collapsed}
            title={collapsed ? t("expand") : undefined}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? <PanelLeftOpenIcon /> : <PanelLeftCloseIcon />}
            <span className={cn(collapsed && "sr-only")}>{collapsed ? t("expand") : t("collapse")}</span>
          </Button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </div>

      <SellerBottomBar nav={nav} />
      <RecordSaleFab />
    </div>
  )
}

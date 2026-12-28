"use client"

import { useTranslations } from "next-intl"
import { cn } from "cn"
import type { SellerNavItem } from "./seller-nav"

/** "Help": a small mailto link at the bottom of the menu (the support item). */
export function HelpLink({
  item,
  collapsed,
  onNavigate,
}: {
  item: SellerNavItem | null
  collapsed?: boolean
  onNavigate?: () => void
}) {
  const t = useTranslations("Seller")
  if (!item) return null
  const Icon = item.icon
  return (
    <a
      href={item.href}
      onClick={onNavigate}
      title={collapsed ? t("nav.help") : undefined}
      className={cn(
        "focus-ring flex min-h-11 items-center gap-2 rounded-md px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:min-h-8 [&_svg]:size-3.5 [&_svg]:shrink-0",
        collapsed && "justify-center px-0",
      )}
    >
      <Icon aria-hidden />
      <span className={cn(collapsed && "sr-only")}>{t("nav.help")}</span>
    </a>
  )
}

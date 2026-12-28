"use client"

import { LockIcon } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import type { ReactNode } from "react"
import { cn } from "cn"
import { sectionOfTab, visibleTabs } from "./seller-nav"
import { useSellerNav } from "./use-seller-nav"

/**
 * The tab bar of a merged section (Sales, Promotions, Settings). It shows
 * only on a tab's own page (never on editors or checkout), lists only the
 * tabs the viewer's role can open, and is hidden when just one is left.
 * Tabs are links: the pages are the old ones, unchanged.
 */
export function SectionTabs({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const nav = useSellerNav()
  const section = sectionOfTab(pathname)
  const tabs = section && nav.viewer ? visibleTabs(section, nav.viewer.permissions) : []
  const path = pathname.replace(/\/+$/, "")
  return (
    <>
      {tabs.length > 1 ? (
        <nav aria-label={nav.tabsLabel} className="-mx-4 mb-5 overflow-x-auto px-4">
          <ul className="flex w-max min-w-full gap-1 border-b pb-2">
            {tabs.map((tab) => {
              const active = path === tab.href
              const locked = nav.tabLocked(tab)
              return (
                <li key={tab.key}>
                  <Link
                    href={tab.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "focus-ring flex min-h-11 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:min-h-9",
                      active && "bg-secondary font-semibold text-foreground hover:bg-secondary",
                    )}
                  >
                    {nav.tabLabel(tab)}
                    {locked ? (
                      <>
                        <LockIcon aria-hidden className="size-3.5" />
                        <span className="sr-only">{nav.tabLockLabel(tab)}</span>
                      </>
                    ) : null}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      ) : null}
      {children}
    </>
  )
}

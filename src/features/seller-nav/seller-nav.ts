import {
  ChartColumnIcon,
  CreditCardIcon,
  HouseIcon,
  LifeBuoyIcon,
  PackageIcon,
  WarehouseIcon,
  PaletteIcon,
  PlusIcon,
  ReceiptTextIcon,
  SettingsIcon,
  TagIcon,
} from "lucide-react"
import type { FeatureFlag } from "../../../convex/lib/planFeatures"
import type { Permission } from "../../../convex/lib/permissions"
import type { PermissionRequirement } from "../../../convex/lib/access"
import { contactEmail } from "../marketing/shared/site-config"
import type { NavItem } from "../../components/shell/nav/nav-model"

/**
 * The seller menu (CLAUDE.md "UI"): the only list of seller pages. The
 * desktop sidebar, the phone bottom bar and its "More" sheet are all built
 * from it. Adding a page = one line here + `Seller.nav.<key>` in EN and FR.
 * One flat list (no group titles); Sales, Promotions and Settings hold tabs
 * (`SELLER_TABS`) that reuse the old pages with their own permission / plan.
 *
 * - `ready: false` until the page ships (never shown).
 * - `permission`: hidden from users without it.
 * - `feature`: a plan feature the page needs. The item shows a lock and
 *   still opens the page, which explains the plan ("Available on …").
 * - `mobile: "tab"`: one of the phone bottom-bar tabs (keep it to 4).
 * - `badge`: a live count from `useSellerNavCounts`.
 */
/** Live counts that can badge a seller item (none yet: add a key and its source in `useSellerNavCounts`). */
export type SellerNavBadge = never

export type SellerNavKey = "home" | "analytics" | "products" | "stock" | "sales" | "promotions" | "look" | "plan" | "settings" | "support"

export type SellerTabKey = "sales" | "customers" | "offers" | "bundles" | "discountCodes" | "promoBar" | "shop" | "team" | "activity" | "planOverview" | "paymentHistory"

export type SellerNavItem = NavItem<SellerNavKey, never, SellerNavBadge>

/** A tab of a merged page: it reuses the old page's permission and plan feature as they were. */
export type SellerTab = {
  key: SellerTabKey
  href: string
  permission: Permission
  feature?: FeatureFlag
}

export type SellerSection = "sales" | "promotions" | "settings" | "plan"

export const SELLER_HOME = "/dashboard"

/** Tabs of the merged pages, in order. The menu item, the guard and the tab bar all read this. */
export const SELLER_TABS: Record<SellerSection, readonly SellerTab[]> = {
  sales: [
    { key: "sales", href: "/dashboard/sales", permission: "ownSales.manage" },
    { key: "customers", href: "/dashboard/sales/customers", permission: "ownCustomers.view" },
  ],
  promotions: [
    { key: "offers", href: "/dashboard/promotions/offers", permission: "ownOffers.manage", feature: "salesPromotions" },
    { key: "bundles", href: "/dashboard/promotions/bundles", permission: "ownOffers.manage", feature: "salesPromotions" },
    { key: "discountCodes", href: "/dashboard/promotions/discount-codes", permission: "ownOffers.manage", feature: "discountCodes" },
    { key: "promoBar", href: "/dashboard/promotions/promo-bar", permission: "ownOffers.manage" },
  ],
  plan: [
    { key: "planOverview", href: "/dashboard/plan", permission: "ownBilling.manage" },
    { key: "paymentHistory", href: "/dashboard/plan/history", permission: "ownBilling.manage" },
  ],
  settings: [
    { key: "shop", href: "/dashboard/settings/shop", permission: "ownShop.manage" },
    { key: "team", href: "/dashboard/settings/team", permission: "ownTeam.manage", feature: "teamRoles" },
    { key: "activity", href: "/dashboard/settings/activity", permission: "ownActivity.view", feature: "teamRoles" },
  ],
}

const tabPermissions = (section: SellerSection) => SELLER_TABS[section].map((tab) => tab.permission)

/** Tabs the viewer may open, in order. */
export function visibleTabs(section: SellerSection, permissions: readonly string[]): SellerTab[] {
  return SELLER_TABS[section].filter((tab) => permissions.includes(tab.permission))
}

/** Where a tabbed menu item opens: its first tab the viewer may open (else its first tab). */
export function sectionHref(section: SellerSection, permissions: readonly string[]): string {
  return (visibleTabs(section, permissions)[0] ?? SELLER_TABS[section][0]).href
}

/** The section a page belongs to (the tab bar shows only on a tab's own address), else null. */
export function sectionOfTab(pathname: string): SellerSection | null {
  const path = pathname.replace(/\/+$/, "")
  for (const section of Object.keys(SELLER_TABS) as SellerSection[]) {
    if (SELLER_TABS[section].some((tab) => tab.href === path)) return section
  }
  return null
}

export const SELLER_NAV: readonly SellerNavItem[] = [
  { key: "home", href: SELLER_HOME, icon: HouseIcon, permission: "ownShop.view", exact: true, mobile: "tab", ready: true },
  // Sales, stats and reports in one page; each part checks its own permission and plan on the server.
  { key: "analytics", href: "/dashboard/analytics", icon: ChartColumnIcon, permission: ["ownSales.manage", "ownReports.view", "ownStats.view"], ready: true },
  { key: "products", href: "/dashboard/products", icon: PackageIcon, permission: "ownProducts.view", mobile: "tab", ready: true },
  // What's left and what's selling; every team role may open it, only some may change it (`ownStock.manage`).
  { key: "stock", href: "/dashboard/stock", icon: WarehouseIcon, permission: "ownStock.view", ready: true },
  { key: "sales", href: "/dashboard/sales", icon: ReceiptTextIcon, permission: tabPermissions("sales"), match: ["/dashboard/sales"], action: { href: "/dashboard/sales/record", icon: PlusIcon }, mobile: "tab", ready: true },
  { key: "promotions", href: "/dashboard/promotions/offers", icon: TagIcon, permission: tabPermissions("promotions"), match: ["/dashboard/promotions"], mobile: "tab", ready: true },
  { key: "look", href: "/dashboard/look", icon: PaletteIcon, permission: "ownLook.manage", ready: true },
  // Plan, payments and billing (tabs Plan | Payment history); the item shows the plan and days left under its label.
  { key: "plan", href: "/dashboard/plan", icon: CreditCardIcon, permission: tabPermissions("plan"), match: ["/dashboard/plan"], ready: true },
  { key: "settings", href: "/dashboard/settings/shop", icon: SettingsIcon, permission: tabPermissions("settings"), match: ["/dashboard/settings"], ready: true },
  // A mailto, not a page ("Help" at the bottom of the menu): `useSellerNav` adds the translated subject. Open to every role.
  { key: "support", href: `mailto:${contactEmail}`, icon: LifeBuoyIcon, external: true, ready: true },
]

/** The menu item a tabbed section hangs under. */
export const SECTION_ITEM: Record<SellerSection, SellerNavKey> = { sales: "sales", promotions: "promotions", settings: "settings", plan: "plan" }

/** The list items start a new block with a thin divider before them. */
export const DIVIDER_BEFORE: SellerNavKey = "settings"

/** Seller pages not in the menu that need more than their menu item (CLAUDE.md "Team accounts"). */
const EXTRA_PAGES: readonly { prefix: string; permission: PermissionRequirement }[] = [
  // The product form (new / edit); the list only needs to view products.
  { prefix: "/dashboard/products/", permission: "ownProducts.manage" },
]

/**
 * What a seller page needs (the menu item's permission, or a stricter
 * extra rule): the longest matching prefix wins; null = any seller page
 * that isn't role-specific (e.g. notifications). Pure; the dashboard
 * layout's guard uses it. Hiding a page is never security.
 */
export function pagePermission(pathname: string): PermissionRequirement | null {
  const path = pathname.replace(/\/+$/, "") || "/"
  const rules = [
    ...SELLER_NAV.filter((item) => !item.external && !(item.key in SECTION_ITEM)).map((item) => ({
      prefix: item.href,
      exact: item.exact === true,
      permission: item.permission,
    })),
    // Each tab's page needs its own permission (the menu item holds any of them).
    ...Object.values(SELLER_TABS).flatMap((tabs) => tabs.map((tab) => ({ prefix: tab.href, exact: false, permission: tab.permission }))),
    ...EXTRA_PAGES.map((page) => ({ ...page, exact: false })),
  ]
  let best: { length: number; permission: PermissionRequirement | undefined } | null = null
  for (const rule of rules) {
    const matches = rule.exact
      ? path === rule.prefix
      : rule.prefix.endsWith("/")
        ? path.startsWith(rule.prefix)
        : path === rule.prefix || path.startsWith(`${rule.prefix}/`)
    if (matches && (best === null || rule.prefix.length > best.length)) best = { length: rule.prefix.length, permission: rule.permission }
  }
  return best?.permission ?? null
}

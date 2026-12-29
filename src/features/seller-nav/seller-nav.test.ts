import { describe, expect, test } from "vitest"
import en from "../../../messages/en.json"
import fr from "../../../messages/fr.json"
import { SELLER_PERMISSIONS } from "../../../convex/lib/permissions"
import { TEAM_ROLES } from "../../../convex/lib/team"
import { isNavActive, splitForMobile, visibleNav } from "../../components/shell/nav/nav-model"
import { pagePermission, sectionHref, sectionOfTab, SELLER_NAV, SELLER_TABS, visibleTabs } from "./seller-nav"

const ready = SELLER_NAV.filter((i) => i.ready)
const find = (key: string) => SELLER_NAV.find((i) => i.key === key)!
const menu = (permissions: readonly string[]) =>
  visibleNav(permissions, SELLER_NAV)
    .filter((i) => !i.external)
    .map((i) => i.key)
const role = (r: keyof typeof TEAM_ROLES) => TEAM_ROLES[r]
const tabs = (section: keyof typeof SELLER_TABS, permissions: readonly string[]) =>
  visibleTabs(section, permissions).map((t) => t.key)

describe("seller nav", () => {
  test("one flat list in the agreed order, Help last, no group titles", () => {
    expect(SELLER_NAV.map((i) => i.key)).toEqual(["home", "analytics", "products", "stock", "sales", "promotions", "look", "plan", "settings", "support"])
    expect(SELLER_NAV.some((i) => "group" in i)).toBe(false)
    expect((en.Seller as Record<string, unknown>).groups).toBeUndefined()
  })

  test("links are unique, pages under /dashboard, Help is a mailto open to every role", () => {
    expect(new Set(SELLER_NAV.map((i) => i.href)).size).toBe(SELLER_NAV.length)
    for (const item of SELLER_NAV) expect(item.href.startsWith(item.external ? "mailto:" : "/dashboard")).toBe(true)
    const support = find("support")
    expect(support.external).toBe(true)
    expect(support.permission).toBeUndefined()
    expect(visibleNav([], SELLER_NAV).map((i) => i.key)).toEqual(["support"])
    expect(pagePermission("/dashboard/support")).toBeNull()
  })

  test("every item and tab has an EN/FR label", () => {
    for (const item of SELLER_NAV) {
      expect(en.Seller.nav[item.key]).toBeTruthy()
      expect(fr.Seller.nav[item.key]).toBeTruthy()
    }
    expect(en.Seller.nav.help).toBeTruthy()
    expect(fr.Seller.nav.help).toBeTruthy()
    for (const tab of Object.values(SELLER_TABS).flat()) {
      expect(en.Seller.tabs[tab.key]).toBeTruthy()
      expect(fr.Seller.tabs[tab.key]).toBeTruthy()
    }
  })

  test("a shop owner sees every item", () => {
    expect(visibleNav(SELLER_PERMISSIONS, SELLER_NAV)).toEqual(ready)
  })

  test("each team role sees its own menu", () => {
    expect(menu(role("manager"))).toEqual(["home", "analytics", "products", "stock", "sales", "promotions", "look", "settings"])
    expect(menu(role("seller"))).toEqual(["home", "analytics", "products", "stock", "sales"])
    expect(menu(role("editor"))).toEqual(["home", "products", "stock", "promotions", "look"])
    // Viewers see analytics and the stock (view only): no Sales.
    expect(menu(role("viewer"))).toEqual(["home", "analytics", "stock"])
    expect(menu(["ownShop.view", "ownShop.manage"])).toEqual(["home", "settings"])
  })

  test("tabs keep each old page's role limits", () => {
    expect(tabs("sales", SELLER_PERMISSIONS)).toEqual(["sales", "customers"])
    expect(tabs("sales", role("viewer"))).toEqual([])
    expect(tabs("promotions", SELLER_PERMISSIONS)).toEqual(["offers", "bundles", "discountCodes", "promoBar"])
    expect(tabs("settings", SELLER_PERMISSIONS)).toEqual(["shop", "team", "activity"])
    // Team is owner only; Activity is for Managers.
    expect(tabs("settings", role("manager"))).toEqual(["shop", "activity"])
    expect(tabs("settings", role("editor"))).toEqual([])
    expect(tabs("settings", role("seller"))).toEqual([])
  })

  test("Customers is on every plan, the others keep their plan feature", () => {
    const feature = (key: string) => Object.values(SELLER_TABS).flat().find((t) => t.key === key)?.feature
    expect(feature("customers")).toBeUndefined()
    expect(feature("sales")).toBeUndefined()
    expect(feature("offers")).toBe("salesPromotions")
    expect(feature("discountCodes")).toBe("discountCodes")
    expect(feature("team")).toBe("teamRoles")
    expect(feature("activity")).toBe("teamRoles")
  })

  test("a tabbed item opens its first tab the viewer can open", () => {
    expect(sectionHref("settings", SELLER_PERMISSIONS)).toBe("/dashboard/settings/shop")
    expect(sectionHref("settings", ["ownActivity.view"])).toBe("/dashboard/settings/activity")
    expect(sectionHref("sales", ["ownCustomers.view"])).toBe("/dashboard/sales/customers")
  })

  test("the tab bar belongs to a tab's own address only", () => {
    expect(sectionOfTab("/dashboard/promotions/offers")).toBe("promotions")
    expect(sectionOfTab("/dashboard/sales/customers/")).toBe("sales")
    expect(sectionOfTab("/dashboard/promotions/bundles")).toBe("promotions")
    expect(sectionOfTab("/dashboard/promotions/promo-bar")).toBe("promotions")
    expect(sectionOfTab("/dashboard/promotions/offers/new")).toBeNull()
    expect(sectionOfTab("/dashboard/promotions/bundles/new")).toBeNull()
    expect(sectionOfTab("/dashboard/sales/record")).toBeNull()
    expect(sectionOfTab("/dashboard/plan/checkout/p1")).toBeNull()
    expect(sectionOfTab("/dashboard/plan")).toBe("plan")
    expect(sectionOfTab("/dashboard/plan/history/")).toBe("plan")
  })

  test("pagePermission: each page keeps its own permission", () => {
    expect(pagePermission("/dashboard/settings/shop/qr")).toBe("ownShop.manage")
    expect(pagePermission("/dashboard")).toBe("ownShop.view")
    expect(pagePermission("/dashboard/products")).toBe("ownProducts.view")
    expect(pagePermission("/dashboard/products/new")).toBe("ownProducts.manage")
    expect(pagePermission("/dashboard/stock")).toBe("ownStock.view")
    expect(pagePermission("/dashboard/promotions/offers/xyz")).toBe("ownOffers.manage")
    expect(pagePermission("/dashboard/promotions/bundles/xyz")).toBe("ownOffers.manage")
    expect(pagePermission("/dashboard/promotions/promo-bar")).toBe("ownOffers.manage")
    expect(pagePermission("/dashboard/promotions/discount-codes/new")).toBe("ownOffers.manage")
    expect(pagePermission("/dashboard/plan")).toBe("ownBilling.manage")
    expect(pagePermission("/dashboard/plan/history")).toBe("ownBilling.manage")
    expect(pagePermission("/dashboard/plan/checkout/p1")).toBe("ownBilling.manage")
    expect(pagePermission("/dashboard/settings/team")).toBe("ownTeam.manage")
    expect(pagePermission("/dashboard/settings/activity")).toBe("ownActivity.view")
    expect(pagePermission("/dashboard/settings/shop")).toBe("ownShop.manage")
    expect(pagePermission("/dashboard/sales")).toBe("ownSales.manage")
    expect(pagePermission("/dashboard/sales/record")).toBe("ownSales.manage")
    expect(pagePermission("/dashboard/sales/customers")).toBe("ownCustomers.view")
    expect(pagePermission("/dashboard/analytics")).toEqual(["ownSales.manage", "ownReports.view", "ownStats.view"])
    expect(pagePermission("/dashboard/notifications")).toBeNull()
  })

  test("Plan & billing is owner only and sits just before Settings", () => {
    expect(find("plan").permission).toEqual(["ownBilling.manage", "ownBilling.manage"])
    expect(SELLER_TABS.plan.map((tab) => tab.href)).toEqual(["/dashboard/plan", "/dashboard/plan/history"])
    expect(menu(SELLER_PERMISSIONS)).toContain("plan")
    for (const r of ["manager", "seller", "editor", "viewer"] as const) expect(menu(role(r))).not.toContain("plan")
    const keys = SELLER_NAV.map((i) => i.key)
    expect(keys.indexOf("plan")).toBe(keys.indexOf("settings") - 1)
  })

  test("Analytics: Editors never see it; Seller, Viewer and Manager do", () => {
    const sees = (r: keyof typeof TEAM_ROLES) => menu(role(r)).includes("analytics")
    expect({ manager: sees("manager"), seller: sees("seller"), editor: sees("editor"), viewer: sees("viewer") }).toEqual({ manager: true, seller: true, editor: false, viewer: true })
  })

  test("phones: Home, Products, Sales and Promotions tabs, the rest in More", () => {
    const { tabs: bar, more } = splitForMobile(ready)
    expect(bar.map((i) => i.key)).toEqual(["home", "products", "sales", "promotions"])
    expect(more.map((i) => i.key)).toEqual(["analytics", "stock", "look", "plan", "settings", "support"])
  })

  test("the current page is highlighted, sub-pages included", () => {
    const active = (path: string) => ready.filter((i) => isNavActive(i, path)).map((i) => i.key)
    expect(active("/dashboard")).toEqual(["home"])
    expect(active("/dashboard/products/abc")).toEqual(["products"])
    expect(active("/dashboard/promotions/offers/xyz")).toEqual(["promotions"])
    expect(active("/dashboard/promotions/discount-codes")).toEqual(["promotions"])
    expect(active("/dashboard/sales")).toEqual(["sales"])
    expect(active("/dashboard/sales/record")).toEqual(["sales"])
    expect(active("/dashboard/sales/customers")).toEqual(["sales"])
    expect(active("/dashboard/plan/checkout/p1")).toEqual(["plan"])
    expect(active("/dashboard/plan")).toEqual(["plan"])
    expect(active("/dashboard/plan/history")).toEqual(["plan"])
    expect(active("/dashboard/settings/shop")).toEqual(["settings"])
    expect(active("/dashboard/settings/team")).toEqual(["settings"])
    expect(active("/dashboard/look")).toEqual(["look"])
    expect(active("/dashboard/analytics")).toEqual(["analytics"])
    expect(active("/dashboard/notifications")).toEqual([])
  })

  test("Sales has a quick Record a sale action", () => {
    expect(find("sales").action?.href).toBe("/dashboard/sales/record")
  })
})

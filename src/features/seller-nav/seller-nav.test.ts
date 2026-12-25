import { describe, expect, test } from "vitest"
import en from "../../../messages/en.json"
import fr from "../../../messages/fr.json"
import { SELLER_PERMISSIONS } from "../../../convex/lib/permissions"
import { TEAM_ROLES } from "../../../convex/lib/team"
import { isNavActive, splitForMobile, visibleNav } from "../../components/shell/nav/nav-model"
import { pagePermission, SELLER_NAV, SELLER_NAV_GROUPS } from "./seller-nav"

const ready = SELLER_NAV.filter((i) => i.ready)
const find = (key: string) => SELLER_NAV.find((i) => i.key === key)!

describe("seller nav", () => {
  test("keys and links are unique, pages under /dashboard, support is a mailto", () => {
    expect(new Set(SELLER_NAV.map((i) => i.key)).size).toBe(SELLER_NAV.length)
    expect(new Set(SELLER_NAV.map((i) => i.href)).size).toBe(SELLER_NAV.length)
    for (const item of SELLER_NAV) {
      expect(item.href.startsWith(item.external ? "mailto:" : "/dashboard")).toBe(true)
    }
  })

  test("Contact support is open to every role and is not a page", () => {
    const support = find("support")
    expect(support.external).toBe(true)
    expect(support.permission).toBeUndefined()
    for (const permissions of Object.values(TEAM_ROLES)) {
      expect(visibleNav(permissions, SELLER_NAV).map((i) => i.key)).toContain("support")
    }
    expect(visibleNav([], SELLER_NAV).map((i) => i.key)).toContain("support")
    expect(pagePermission("/dashboard/support")).toBeNull()
  })

  test("every item has a group and an EN/FR label", () => {
    for (const item of SELLER_NAV) {
      expect(SELLER_NAV_GROUPS).toContain(item.group)
      expect(en.Seller.nav[item.key]).toBeTruthy()
      expect(fr.Seller.nav[item.key]).toBeTruthy()
    }
    for (const group of SELLER_NAV_GROUPS) {
      expect(en.Seller.groups[group]).toBeTruthy()
      expect(fr.Seller.groups[group]).toBeTruthy()
    }
  })

  test("a shop owner sees every ready page, and only ready pages", () => {
    expect(visibleNav(SELLER_PERMISSIONS, SELLER_NAV)).toEqual(ready)
    expect(visibleNav(SELLER_PERMISSIONS, SELLER_NAV).map((i) => i.key)).toContain("team")
  })

  test("items need their permission", () => {
    const keys = visibleNav(["ownShop.view", "ownShop.manage"], SELLER_NAV).map((i) => i.key)
    expect(keys).toEqual(["home", "settings", "support"])
    // Contact support is the one item with no permission.
    expect(visibleNav([], SELLER_NAV).map((i) => i.key)).toEqual(["support"])
  })

  test("each team role sees its own menu (CLAUDE.md \"Team accounts\")", () => {
    const menu = (role: keyof typeof TEAM_ROLES) => visibleNav(TEAM_ROLES[role], SELLER_NAV).map((i) => i.key)
    expect(menu("manager")).toEqual(["home", "products", "look", "settings", "offers", "discountCodes", "sales", "customers", "analytics", "activity", "support"])
    expect(menu("seller")).toEqual(["home", "products", "sales", "customers", "analytics", "support"])
    expect(menu("editor")).toEqual(["home", "products", "look", "offers", "discountCodes", "support"])
    expect(menu("viewer")).toEqual(["home", "analytics", "support"])
  })

  test("pagePermission: the menu item's, or the stricter product form rule", () => {
    expect(pagePermission("/dashboard")).toBe("ownShop.view")
    expect(pagePermission("/dashboard/products")).toBe("ownProducts.view")
    expect(pagePermission("/dashboard/products/new")).toBe("ownProducts.manage")
    expect(pagePermission("/dashboard/products/abc")).toBe("ownProducts.manage")
    expect(pagePermission("/dashboard/offers/xyz")).toBe("ownOffers.manage")
    expect(pagePermission("/dashboard/billing/checkout/p1")).toBe("ownBilling.manage")
    expect(pagePermission("/dashboard/team")).toBe("ownTeam.manage")
    // The "Sold? Record it" link page follows the Sales page: owner and roles that can sell only.
    expect(pagePermission("/dashboard/sales/record")).toBe("ownSales.manage")
    expect(pagePermission("/dashboard/analytics")).toEqual(["ownSales.manage", "ownReports.view", "ownStats.view"])
    expect(pagePermission("/dashboard/notifications")).toBeNull()
  })

  test("Analytics: Editors never see it; Seller, Viewer and Manager do", () => {
    const sees = (role: keyof typeof TEAM_ROLES) => visibleNav(TEAM_ROLES[role], SELLER_NAV).some((i) => i.key === "analytics")
    expect({ manager: sees("manager"), seller: sees("seller"), editor: sees("editor"), viewer: sees("viewer") }).toEqual({ manager: true, seller: true, editor: false, viewer: true })
    expect(SELLER_NAV.some((i) => i.href.includes("/stats") || i.href.includes("/reports"))).toBe(false)
  })

  test("phones: Home, Products, Look and Offers tabs, the rest in More", () => {
    const { tabs, more } = splitForMobile(ready)
    expect(tabs.map((i) => i.key).sort()).toEqual(["home", "look", "offers", "products"])
    expect(more.map((i) => i.key)).toEqual(["settings", "discountCodes", "sales", "customers", "analytics", "plan", "team", "activity", "support"])
  })

  test("the current page is highlighted, sub-pages included", () => {
    const active = (path: string) => ready.filter((i) => isNavActive(i, path)).map((i) => i.key)
    expect(active("/dashboard")).toEqual(["home"])
    expect(active("/dashboard/products")).toEqual(["products"])
    expect(active("/dashboard/products/new")).toEqual(["products"])
    expect(active("/dashboard/products/abc")).toEqual(["products"])
    expect(active("/dashboard/offers/xyz")).toEqual(["offers"])
    expect(active("/dashboard/sales")).toEqual(["sales"])
    expect(active("/dashboard/sales/record")).toEqual(["sales"])
    expect(active("/dashboard/customers")).toEqual(["customers"])
    expect(active("/dashboard/billing/checkout/p1")).toEqual(["plan"])
    expect(active("/dashboard/look")).toEqual(["look"])
    expect(active("/dashboard/settings")).toEqual(["settings"])
    expect(active("/dashboard/analytics")).toEqual(["analytics"])
    expect(active("/dashboard/notifications")).toEqual([])
  })

  test("Sales has a quick Record a sale action", () => {
    expect(find("sales").action?.href).toBe("/dashboard/sales/record")
  })

  test("locked pages name a plan feature", () => {
    expect(find("offers").feature).toBe("salesPromotions")
    // Recording sales is on every plan: the Sales page is never locked.
    expect(find("sales").feature).toBeUndefined()
    expect(find("customers").feature).toBe("customerList")
    // Analytics has a free part: each of its sections is locked on its own, never the page.
    expect(find("analytics").feature).toBeUndefined()
    expect(find("look").feature).toBeUndefined()
  })
})

import { describe, expect, it } from "vitest"
import { buildBundleMessage } from "./whatsapp"

const t = (key: string, v: Record<string, string> = {}) =>
  ({
    orderGreetingBundle: "Hello bundle",
    orderGreetingBundleNamed: `Hello bundle: ${v.name}`,
    orderBundle: `Bundle: ${v.count} items = ${v.price}`,
    orderBundleItem: `- ${v.item}`,
    orderBundleLoose: "Single items:",
    orderBundleTotal: `Total: ${v.total}`,
    orderBundleSave: `You save: ${v.saving}`,
    orderLink: `Link: ${v.url}`,
  })[key] as string

describe("buildBundleMessage", () => {
  it("lists each bundle, the single items, the total and the saving", () => {
    const msg = buildBundleMessage(t as never, {
      lines: [
        { name: "Dress", size: "M", color: null, unit: "KSh 500", bundle: 0 },
        { name: "Bag", size: null, color: "Red", unit: "KSh 400", bundle: 0 },
        { name: "Belt", size: null, color: null, unit: "KSh 300", bundle: null },
      ],
      bundles: 1,
      count: 2,
      bundlePrice: "KSh 800",
      total: "KSh 1,100",
      saving: "KSh 100",
      url: "https://x.test/shop",
      name: "Duo",
    })
    expect(msg.split("\n")).toEqual([
      "Hello bundle: Duo",
      "Bundle: 2 items = KSh 800",
      "- Dress M",
      "- Bag Red",
      "Single items:",
      "- Belt — KSh 300",
      "Total: KSh 1,100",
      "You save: KSh 100",
      "Link: https://x.test/shop",
    ])
  })

  it("says just \"this bundle\" when the bundle has no name", () => {
    const msg = buildBundleMessage(t as never, { lines: [], bundles: 0, count: 2, bundlePrice: "", total: "KSh 0", saving: null, url: "u", name: "  " })
    expect(msg.split("\n")[0]).toBe("Hello bundle")
  })
})

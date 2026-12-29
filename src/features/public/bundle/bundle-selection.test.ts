import { describe, expect, it } from "vitest"
import { bundleLinkState, canOrder, isFull, isLocked, optionsReady, remove, restore, select, stillToChoose } from "./bundle-selection"

describe("bundle selection", () => {
  it("selects up to N, one of each product", () => {
    let picks = select([], { productId: "a" }, 2)
    picks = select(picks, { productId: "b" }, 2)
    expect(isFull(picks, 2)).toBe(true)
    expect(select(picks, { productId: "c" }, 2)).toEqual(picks)
    expect(select(picks, { productId: "a", size: "M" }, 2)).toEqual([{ productId: "a", size: "M" }, { productId: "b" }])
  })
  it("orders only at exactly N and counts what is left", () => {
    const one = [{ productId: "a" }]
    expect(canOrder(one, 2)).toBe(false)
    expect(stillToChoose(one, 2)).toBe(1)
    expect(canOrder([...one, { productId: "b" }], 2)).toBe(true)
    expect(stillToChoose([...one, { productId: "b" }], 2)).toBe(0)
  })
  it("greys other products when full, until one is removed", () => {
    const picks = [{ productId: "a" }, { productId: "b" }]
    expect(isLocked(picks, 2, "c")).toBe(true)
    expect(isLocked(picks, 2, "a")).toBe(false)
    expect(isLocked(remove(picks, "a"), 2, "c")).toBe(false)
  })
  it("needs a size and colour when the product has some", () => {
    expect(optionsReady({ sizes: ["M"], colors: [] }, {})).toBe(false)
    expect(optionsReady({ sizes: ["M"], colors: ["red"] }, { size: "M" })).toBe(false)
    expect(optionsReady({ sizes: ["M"], colors: ["red"] }, { size: "M", color: "red" })).toBe(true)
    expect(optionsReady({ sizes: [], colors: [] }, {})).toBe(true)
  })
  it("restores only what is still available, once, up to N", () => {
    const saved = [{ productId: "a" }, { productId: "gone" }, { productId: "a" }, { productId: "b" }, { productId: "c" }]
    expect(restore(saved, new Set(["a", "b", "c"]), 2)).toEqual([{ productId: "a" }, { productId: "b" }])
  })
})

describe("bundleLinkState", () => {
  const deals = [{ id: "a" }, { id: "b" }];
  it("tells a usable bundle, a gone one and no bundle", () => {
    expect(bundleLinkState(deals, "a")).toBe("ok");
    expect(bundleLinkState(deals, "zzz")).toBe("ended");
    expect(bundleLinkState([], "a")).toBe("ended");
    expect(bundleLinkState(deals, null)).toBe("none");
    expect(bundleLinkState(deals, "")).toBe("none");
  });
});

import { describe, expect, it } from "vitest";
import { allocateBundle, priceBasket } from "./pricing";
import { bundleNameProblem, bundlePriceProblem, bundleQuantityProblem, bundleWarning, eligibleProducts } from "./rules";

describe("priceBasket", () => {
  const units = [500, 400, 300];
  it("asks for more below N", () => {
    const r = priceBasket([500, 400], 3, 1000);
    expect(r).toMatchObject({ bundles: 0, total: 900, saving: 0, missing: 1 });
  });
  it("applies at N", () => {
    const r = priceBasket(units, 3, 1000);
    expect(r).toMatchObject({ bundles: 1, total: 1000, saving: 200, missing: 0 });
  });
  it("charges items beyond a full bundle normally (7 = 2 bundles + 1)", () => {
    const r = priceBasket([100, 900, 800, 700, 600, 500, 400], 3, 1000);
    expect(r.bundles).toBe(2);
    expect(r.loose).toEqual([0]);
    expect(r.total).toBe(2000 + 100);
    expect(r.missing).toBe(2);
  });
  it("bundles the dearest items so the customer pays least", () => {
    const r = priceBasket([100, 100, 100, 900, 900, 900], 3, 1000);
    expect(r.groups[0]!.every((i) => i >= 3)).toBe(true);
    expect(r.total).toBe(1000 + 300);
  });
  it("never bundles when it is not lower", () => {
    const r = priceBasket([100, 100, 100], 3, 300);
    expect(r).toMatchObject({ bundles: 0, total: 300, saving: 0 });
  });
  it("empty basket", () => {
    expect(priceBasket([], 3, 1000)).toMatchObject({ bundles: 0, total: 0, missing: 3 });
  });
});

describe("allocateBundle", () => {
  it("adds up exactly", () => {
    for (const price of [1000, 999, 1001, 7]) {
      const parts = allocateBundle([500, 400, 300], price);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(price);
      expect(parts.every((p) => p > 0)).toBe(true);
    }
  });
});

describe("rules", () => {
  it("validates numbers", () => {
    expect(bundleQuantityProblem(1)).toBe("range");
    expect(bundleQuantityProblem(3)).toBeNull();
    expect(bundleNameProblem("x")).toBe("length");
    expect(bundlePriceProblem(2, 3)).toBe("price");
    expect(bundlePriceProblem(1000, 3)).toBeNull();
  });
  it("warns when the price is not lower than the cheapest N", () => {
    expect(bundleWarning([100, 200, 300, 900], 3, 600)).toBe("notLower");
    expect(bundleWarning([100, 200, 300, 900], 3, 599)).toBeNull();
    expect(bundleWarning([100], 3, 50)).toBeNull();
  });
  it("lists eligible, in-stock members", () => {
    const products = [
      { _id: "a", category: "tops" as const, price: 1, soldOut: false },
      { _id: "b", category: "tops" as const, price: 1, soldOut: true },
      { _id: "c", category: "tops" as const, price: 1, soldOut: false },
    ];
    const group = { kind: "products" as const, productIds: ["a", "b"] as never[] };
    expect(eligibleProducts(group as never, products as never).map((p) => p._id)).toEqual(["a"]);
  });
});

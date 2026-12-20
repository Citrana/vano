import { describe, expect, test } from "vitest";
import { offerTiles } from "./offers";

describe("offer tiles", () => {
  const sale = (id: string, name: string, target: { kind: "products" | "category" | "shop"; category?: "shoes" }) => ({ _id: id, name, target });
  test("one tile per sale that lowers a visible product: biggest discount first, its photo and link", () => {
    const tiles = offerTiles(
      [sale("a", " Weekend ", { kind: "shop" }), sale("b", "Shoes", { kind: "category", category: "shoes" }), sale("c", "Unused", { kind: "shop" })],
      [
        { coverUrl: null, applied: { saleId: "a", percent: 10 } },
        { coverUrl: "a2", applied: { saleId: "a", percent: 20 } },
        { coverUrl: "b1", applied: { saleId: "b", percent: 40 } },
        { coverUrl: "x", applied: null },
      ],
    );
    expect(tiles).toEqual([
      { name: "Shoes", percent: 40, coverUrl: "b1", link: { kind: "category", category: "shoes" } },
      { name: "Weekend", percent: 20, coverUrl: "a2", link: { kind: "sale" } },
    ]);
  });
  test("no live sale lowers anything: no tiles", () => {
    expect(offerTiles([sale("a", "A", { kind: "shop" })], [{ coverUrl: "x", applied: null }])).toEqual([]);
  });
});

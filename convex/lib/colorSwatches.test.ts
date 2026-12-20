import { describe, expect, test } from "vitest";
import { colorSwatch } from "./colorSwatches";
import { isNewProduct, NEW_BADGE_DAYS } from "./looks/sections";

describe("colorSwatch", () => {
  test("a stored key gives its dot (solid colour, or the multicolor gradient)", () => {
    expect(colorSwatch("black")).toBe("#1a1a1a");
    expect(colorSwatch("multicolor")).toContain("conic-gradient");
  });
  test("anything that is not a key is null", () => {
    expect(colorSwatch("Black")).toBeNull();
    expect(colorSwatch("wax print")).toBeNull();
    expect(colorSwatch("")).toBeNull();
  });
});

describe("isNewProduct", () => {
  test("new for NEW_BADGE_DAYS after it was added", () => {
    const day = 86_400_000;
    expect(isNewProduct(0, 0)).toBe(true);
    expect(isNewProduct(0, NEW_BADGE_DAYS * day - 1)).toBe(true);
    expect(isNewProduct(0, NEW_BADGE_DAYS * day)).toBe(false);
    expect(isNewProduct(10, 0)).toBe(false);
  });
});

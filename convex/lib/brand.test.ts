import { describe, expect, test } from "vitest";
import { applyBrand, BRAND_DOMAIN, BRAND_NAME, fillBrand, renameOldBrand } from "./brand";

describe("brand", () => {
  test("fills the placeholders, only those", () => {
    expect(fillBrand("Join on {brand}: {domain}/x {other}")).toBe(`Join on ${BRAND_NAME}: ${BRAND_DOMAIN}/x {other}`);
  });

  test("fills a whole messages tree without touching the input", () => {
    const input = { A: { b: "{brand}", c: ["{domain}"] }, n: 1 };
    expect(applyBrand(input)).toEqual({ A: { b: BRAND_NAME, c: [BRAND_DOMAIN] }, n: 1 });
    expect(input.A.b).toBe("{brand}");
  });
});

describe("renameOldBrand", () => {
  test("renames the old name in stored texts, nothing else", () => {
    const stored = { en: "Your Vano link", fr: "Votre lien Vano", n: 3, other: "Vanoxyz" };
    expect(renameOldBrand(stored)).toEqual({ en: `Your ${BRAND_NAME} link`, fr: `Votre lien ${BRAND_NAME}`, n: 3, other: "Vanoxyz" });
  });
});

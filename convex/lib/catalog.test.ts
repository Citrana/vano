import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";
import { CATEGORY_GROUPS, CATEGORY_KEYS } from "./catalog";
import { CODE_PREFIX } from "./productCode";

describe("categories", () => {
  it("has a unique key list", () => {
    expect(new Set(CATEGORY_KEYS).size).toBe(CATEGORY_KEYS.length);
  });

  it("puts every category in exactly one picker group", () => {
    const grouped = CATEGORY_GROUPS.flatMap((g) => g.categories);
    expect([...grouped].sort()).toEqual([...CATEGORY_KEYS].sort());
  });

  it("has a product code prefix for each, unique", () => {
    for (const key of CATEGORY_KEYS) expect(CODE_PREFIX[key]).toBeTruthy();
    expect(new Set(Object.values(CODE_PREFIX)).size).toBe(CATEGORY_KEYS.length);
  });

  it("is translated in English and French, groups included", () => {
    for (const messages of [en, fr] as { Categories: Record<string, unknown> & { groups: Record<string, unknown> } }[]) {
      for (const key of CATEGORY_KEYS) expect(messages.Categories[key]).toBeTruthy();
      for (const g of CATEGORY_GROUPS) expect(messages.Categories.groups[g.key]).toBeTruthy();
    }
  });
});

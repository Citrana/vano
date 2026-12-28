import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";
import { CATEGORIES, CATEGORY_GROUPS, CATEGORY_GROUP_KEYS, CATEGORY_KEYS, categoryHasSizes, usedCategoriesOf } from "./catalog";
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

  it("keeps the original keys (products stored before the central list stay valid)", () => {
    for (const key of ["clothes", "shoes", "bags", "underwear", "accessories", "phones", "computers", "audio", "cameras", "tv", "home", "beauty", "jewelry", "furniture", "appliances", "kids", "sports", "food", "books", "other"]) {
      expect(CATEGORY_KEYS).toContain(key);
    }
  });

  it("orders keys by group, with Other last", () => {
    const groupIndex = (key: string) => CATEGORY_GROUP_KEYS.indexOf(CATEGORIES.find((c) => c.key === key)!.group);
    const indexes = CATEGORY_KEYS.map(groupIndex);
    expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
    expect(CATEGORY_KEYS[CATEGORY_KEYS.length - 1]).toBe("other");
  });

  it("knows which categories usually have sizes", () => {
    expect(categoryHasSizes("clothes")).toBe(true);
    expect(categoryHasSizes("shoes")).toBe(true);
    expect(categoryHasSizes("phones")).toBe(false);
    expect(categoryHasSizes("other")).toBe(false);
  });

  it("lists used categories once, in the central order", () => {
    expect(usedCategoriesOf([{ category: "shoes" }, { category: "clothes" }, { category: "shoes" }])).toEqual(["clothes", "shoes"]);
    expect(usedCategoriesOf([])).toEqual([]);
  });
});

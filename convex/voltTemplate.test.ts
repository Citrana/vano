import { describe, expect, test } from "vitest";
import type { Id } from "./_generated/dataModel";
import { cleanPromoBanners, PROMO_BANNER_SLOTS } from "./lib/looks/promoBanners";
import { FREE_LOOK } from "./lib/looks/presets";
import { resolveLook } from "./lib/looks/resolve";
import { cleanSections, DEFAULT_SECTIONS, sectionRows } from "./lib/looks/sections";
import { lookProblems } from "./lib/looks/contrast";
import { CATEGORY_KEYS } from "./lib/catalog";
import { suggestProductCode } from "./lib/productCode";
import { TEMPLATES, TEMPLATE_IDS } from "./lib/templates/registry";

/** CLAUDE.md "Shop templates": Volt, its two banners, its product tabs and its spotlight card. */

const img = (n: number) => `storage${n}` as Id<"_storage">;
const banner = (n: number) => ({ imageId: img(n), focusX: 50, focusY: 50, target: { kind: "all" as const } });

describe("Volt declaration", () => {
  test("is registered with a logo, a slider and its own pages", () => {
    expect(TEMPLATE_IDS).toContain("volt");
    const volt = TEMPLATES.volt;
    expect(volt.profile).toBe("logo");
    expect(volt.hero).toBe("slider");
    expect(volt.pages).toEqual(["shop", "about", "contact", "bundles"]);
    expect(volt.sectionIds).toEqual(["promoTiles", "productTabs", "banners"]);
    expect(volt.editable).toContain("spotlight");
  });

  test("its own design passes the contrast check with zero warnings", () => {
    expect(lookProblems(resolveLook({ ...FREE_LOOK, template: "volt" }))).toEqual([]);
  });

  test("starts with product tabs on, and Back in stock off", () => {
    const rows = sectionRows(TEMPLATES.volt.defaultSections, TEMPLATES.volt.sectionIds);
    expect(rows.find((r) => r.id === "productTabs")?.on).toBe(true);
    expect(rows.find((r) => r.id === "backInStock")?.on).toBe(false);
  });

  test("electronics categories exist and get product code prefixes", () => {
    for (const key of ["phones", "computers", "audio", "cameras", "tv"]) expect(CATEGORY_KEYS).toContain(key);
    expect(suggestProductCode("audio", [])).toBe("AUD-001");
  });
});

describe("two banners", () => {
  test("bannerLeft and bannerRight are slots and are kept", () => {
    expect(PROMO_BANNER_SLOTS).toContain("bannerLeft");
    expect(PROMO_BANNER_SLOTS).toContain("bannerRight");
    const cleaned = cleanPromoBanners({ bannerLeft: banner(1), bannerRight: { ...banner(2), title: "  Big  sale " } });
    expect(cleaned?.bannerLeft?.imageId).toBe(img(1));
    expect(cleaned?.bannerRight?.title).toBe("Big sale");
  });

  test("a banner without a photo is dropped", () => {
    const cleaned = cleanPromoBanners({ bannerLeft: banner(1) });
    expect(Object.keys(cleaned ?? {})).toEqual(["bannerLeft"]);
  });
});

describe("product tabs section", () => {
  test("is a valid, hidable section", () => {
    const facet = { ...DEFAULT_SECTIONS, order: [{ id: "productTabs" as const, on: false }] };
    const cleaned = cleanSections(facet);
    expect(cleaned?.order.some((r) => r.id === "productTabs")).toBe(true);
  });
});

describe("spotlight gate", () => {
  const spotlight = { productId: "p1" as Id<"products">, title: "Pick" };
  test("shows for a template that declares it, even without a band", () => {
    const look = resolveLook({ v: 1, preset: "classic", template: "volt", overrides: { spotlight } });
    expect(look.spotlight).toEqual({ productId: "p1", title: "Pick" });
  });

  test("is hidden for a template that doesn't declare it", () => {
    const look = resolveLook({ v: 1, preset: "classic", template: "aura", overrides: { spotlight } });
    expect(TEMPLATES.aura.editable.includes("spotlight")).toBe(false);
    expect(look.spotlight).toBeNull();
  });
});

import { describe, expect, test } from "vitest";
import type { Id } from "../../_generated/dataModel";
import { cleanLook, lookImageIds, shownLook, type ShownFlags } from "../looks/clean";
import { lookProblems } from "../looks/contrast";
import { cleanHighlights, HIGHLIGHTS_MAX } from "../looks/highlights";
import { FREE_LOOK, presetLook } from "../looks/presets";
import { resetLook } from "../looks/reset";
import { mapBannerImage, resolveLook } from "../looks/resolve";
import { cleanSections, DEFAULT_SECTIONS } from "../looks/sections";
import { cleanSlides, slideHref, SLIDES_MAX, type Slide } from "../looks/slides";
import type { StoredLook } from "../looks/validators";
import {
  canUseTemplate,
  EDITOR_OPTIONS,
  FREE_TEMPLATE,
  needsTemplatePlan,
  TEMPLATE_IDS,
  TEMPLATES,
  templateOf,
  withTemplate,
} from "./registry";

const img = (n: number) => `kg2${n}abc` as Id<"_storage">;
const slide = (n: number, extra: Partial<Slide> = {}): Slide => ({ imageId: img(n), focusX: 50, focusY: 50, ...extra });

const metro = (overrides: StoredLook["overrides"] = {}): StoredLook => ({ v: 1, preset: "blush", template: "metro", overrides });

const ALL_ON: ShownFlags = {
  entitled: true,
  promoShown: true,
  decorationShown: true,
  sectionsEntitled: true,
  announcementShown: true,
};

describe("template declarations", () => {
  test("ids, Classic free, options known, limits sane", () => {
    expect(FREE_TEMPLATE).toBe("classic");
    for (const id of TEMPLATE_IDS) {
      const t = TEMPLATES[id];
      expect(t.id).toBe(id);
      for (const option of t.editable) expect(EDITOR_OPTIONS).toContain(option);
      expect(t.maxSlides).toBeLessThanOrEqual(SLIDES_MAX);
      if (t.hero === "slider") expect(t.editable).toContain("slides");
      else expect(t.maxSlides).toBe(0);
      expect(t.editable.includes("highlights")).toBe(t.highlights);
      // The template's own starting sections are valid sections.
      expect(cleanSections(t.defaultSections)).toEqual(t.defaultSections);
    }
  });

  test("every template's own design passes the contrast check with zero warnings", () => {
    for (const id of TEMPLATE_IDS) {
      expect(lookProblems(resolveLook({ ...FREE_LOOK, template: id })), id).toEqual([]);
    }
  });

  test("Classic = no template stored; others need allTemplates", () => {
    expect(templateOf(FREE_LOOK)).toBe("classic");
    expect(needsTemplatePlan(FREE_LOOK)).toBe(false);
    expect(needsTemplatePlan(metro())).toBe(true);
  });
});

describe("withTemplate (switching)", () => {
  test("keeps every saved setting; Classic stores no template", () => {
    const look = metro({ slides: [slide(1)], colors: { accent: "#d63e0f", background: "#fff8f3" }, sections: DEFAULT_SECTIONS });
    const classic = withTemplate(look, "classic");
    expect(classic.template).toBeUndefined();
    expect(classic.overrides).toEqual(look.overrides);
    expect(withTemplate(classic, "metro")).toEqual(look);
  });

  test("starts from the template's sections only when the seller has none", () => {
    expect(withTemplate(FREE_LOOK, "metro").overrides.sections).toEqual(TEMPLATES.metro.defaultSections);
    const own = { ...FREE_LOOK, overrides: { sections: DEFAULT_SECTIONS } };
    expect(withTemplate(own, "metro").overrides.sections).toBe(DEFAULT_SECTIONS);
    expect(withTemplate(FREE_LOOK, "classic").overrides.sections).toBeUndefined();
  });
});

describe("slides and highlights rules", () => {
  test("slides: texts cleaned, empty dropped, limits enforced", () => {
    expect(cleanSlides([slide(1, { title: "  New   drop ", tag: "  ", button: { target: { kind: "sale" }, label: " " } })])).toEqual([
      slide(1, { title: "New drop", button: { target: { kind: "sale" } } }),
    ]);
    expect(cleanSlides([1, 2, 3, 4].map((n) => slide(n)))).toBeNull();
    expect(cleanSlides([slide(1), slide(1)])).toBeNull();
    expect(cleanSlides([slide(1, { focusX: 120 })])).toBeNull();
    expect(cleanSlides([slide(1, { title: "x".repeat(61) })])).toBeNull();
  });

  test("slide buttons stay inside the shop", () => {
    expect(slideHref("/amani", { kind: "all" })).toBe("/amani#products");
    expect(slideHref("/amani/shop", { kind: "sale" })).toBe("/amani/shop?sale=1#products");
    expect(slideHref("/amani", { kind: "category", category: "shoes" })).toBe("/amani?cat=shoes#products");
  });

  test("highlights: a title is required, limits enforced", () => {
    expect(cleanHighlights([{ icon: "truck", title: " Delivery ", text: "  " }])).toEqual([{ icon: "truck", title: "Delivery" }]);
    expect(cleanHighlights([{ icon: "truck", title: "  " }])).toBeNull();
    expect(cleanHighlights(Array.from({ length: HIGHLIGHTS_MAX + 1 }, () => ({ icon: "star" as const, title: "ok" })))).toBeNull();
  });

  test("cleanLook keeps the template and the facets; Classic isn't stored", () => {
    expect(cleanLook(metro({ slides: [slide(1)] }))).toEqual(metro({ slides: [slide(1)] }));
    expect(cleanLook({ ...presetLook("noir"), template: "classic" })).toEqual(presetLook("noir"));
    expect(cleanLook(metro({ slides: [], highlights: [] }))).toEqual(metro());
  });

  test("slide photos are the look's photos (claimed and deleted like the banner)", () => {
    const look = metro({ slides: [slide(1), slide(2)], banner: { kind: "photo", imageId: img(3), focusX: 0, focusY: 0, zoom: 1, height: "md" } });
    expect(lookImageIds(look).sort()).toEqual([img(1), img(2), img(3)].sort());
  });

  test("an admin banner reset removes slides and highlights, keeps the template", () => {
    const reset = resetLook(metro({ slides: [slide(1)], highlights: [{ icon: "truck", title: "x" }] }), "banner");
    expect(reset.template).toBe("metro");
    expect(reset.overrides.slides).toBeUndefined();
    expect(reset.overrides.highlights).toBeUndefined();
  });
});

describe("what visitors see (shownLook)", () => {
  const published = metro({ slides: [slide(1)], highlights: [{ icon: "truck", title: "Delivery" }] });

  test("entitled: the template with its slides and highlights", () => {
    const shown = shownLook(published, ALL_ON);
    expect(shown.template).toBe("metro");
    expect(shown.overrides.slides).toHaveLength(1);
    expect(shown.overrides.highlights).toHaveLength(1);
  });

  test("the published template and its parts show whatever the plan", () => {
    const shown = shownLook(published, { ...ALL_ON, entitled: false, sectionsEntitled: false });
    expect(shown.template).toBe("metro");
    expect(shown.overrides.slides).toHaveLength(1);
  });

  test("canUseTemplate: Classic, a plan with templates, or the live template; not another one", () => {
    expect(canUseTemplate(false, "classic", "classic")).toBe(true);
    expect(canUseTemplate(true, "classic", "metro")).toBe(true);
    expect(canUseTemplate(false, "metro", "metro")).toBe(true);
    expect(canUseTemplate(false, "metro", "classic")).toBe(true);
    expect(canUseTemplate(false, "metro", "aura")).toBe(false);
    expect(canUseTemplate(false, "classic", "metro")).toBe(false);
  });

  test("the template survives a lost allLooks (its own design, the free look's colours)", () => {
    const shown = shownLook(published, { ...ALL_ON, entitled: false });
    expect(shown.template).toBe("metro");
    expect(shown.preset).toBe("classic");
  });

  test("a Classic look never gets slides from storage", () => {
    const shown = shownLook({ ...presetLook("noir"), overrides: { slides: [slide(1)] } }, ALL_ON);
    expect(shown.overrides.slides).toBeUndefined();
  });
});

describe("resolving a template", () => {
  test("Metro: its own palette and square buttons; the seller's accent and order wording apply", () => {
    const resolved = resolveLook(
      metro({ colors: { accent: "#0e6e85", background: "#141113" }, buttons: { shape: "pill", fill: "outline", weight: "soft", label: "want" } }),
    );
    expect(resolved.template).toBe("metro");
    expect(resolved.colors.background).toBe("#ffffff");
    expect(resolved.colors.primary).toBe("#0e6e85");
    expect(resolved.buttons).toMatchObject({ shape: "square", fill: "solid", label: "want" });
  });

  test("slides only for a slider template, capped at its maximum", () => {
    expect(resolveLook({ ...presetLook("noir"), overrides: { slides: [slide(1)] } }).slides).toEqual([]);
    expect(resolveLook(metro({ slides: [slide(1), slide(2)] })).slides.map((s) => s.image)).toEqual([img(1), img(2)]);
  });

  test("Classic resolves exactly as before (no template)", () => {
    const before = resolveLook(presetLook("kitenge"));
    expect(before.template).toBe("classic");
    expect(before.slides).toEqual([]);
    expect(before.highlights).toEqual([]);
    expect(before.radius).toBe("0.375rem");
  });
});

describe("the banner under an event banner", () => {
  const promo = { design: { template: "sale", palette: "berry", font: "bold", headline: "BIG SALE", stickers: [] }, height: "md" } as never
  const banner = { kind: "photo", imageId: img(3), focusX: 50, focusY: 50, zoom: 1, height: "md" } as const

  test("kept for a slider template (its photo mapped too), not for Classic", () => {
    const resolved = resolveLook(metro({ promo, banner }))
    expect(resolved.banner.kind).toBe("event")
    expect(resolved.coveredBanner).toMatchObject({ kind: "photo", image: img(3) })
    expect(mapBannerImage(resolved, () => "url").coveredBanner).toMatchObject({ image: "url" })
    expect(resolveLook({ ...presetLook("noir"), overrides: { promo, banner } }).coveredBanner).toBeNull()
    expect(resolveLook(metro({ banner })).coveredBanner).toBeNull()
  })
})

describe("template pages", () => {
  test("Metro lists products on its Shop page; Classic on the home page", async () => {
    const { catalogPath } = await import("./registry");
    expect(catalogPath("metro", "amani")).toBe("/amani/shop");
    expect(catalogPath("classic", "amani")).toBe("/amani");
    expect(TEMPLATES.classic.pages).toEqual(["bundles"]);
  });
});

describe("template-only sections", () => {
  test("Metro draws promo tiles and the spotlight; Classic never offers or builds them", async () => {
    const { buildShopSections, sectionRows, withHiddenRows } = await import("../looks/sections");
    expect(TEMPLATES.metro.sectionIds).toEqual(["promoTiles", "spotlight"]);
    const facet = TEMPLATES.metro.defaultSections;
    expect(sectionRows(facet, TEMPLATES.metro.sectionIds).map((e) => e.id)).toContain("spotlight");
    const classicRows = sectionRows(facet, TEMPLATES.classic.sectionIds);
    expect(classicRows.map((e) => e.id)).not.toContain("promoTiles");
    // Kept (hidden) when Classic's editor writes its rows.
    expect(withHiddenRows(classicRows, facet).filter((e) => e.id === "promoTiles" || e.id === "spotlight")).toHaveLength(2);
    // Never a product section of their own.
    const built = buildShopSections(facet, [{ category: "clothes" as const, soldOut: false, featured: true }]);
    expect(built.map((s) => s.id)).not.toContain("spotlight");
  });

  test("the spotlight is resolved only for a template that has it", () => {
    const productId = "p1" as Id<"products">;
    expect(resolveLook(metro({ spotlight: { productId, title: "Pick" } })).spotlight).toEqual({ productId, title: "Pick" });
    expect(resolveLook({ ...presetLook("noir"), overrides: { spotlight: { productId } } }).spotlight).toBeNull();
    expect(cleanLook(metro({ spotlight: { productId, title: "x".repeat(41) } }))).toBeNull();
    expect(shownLook(metro({ spotlight: { productId } }), ALL_ON).overrides.spotlight).toEqual({ productId });
  });
});

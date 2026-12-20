import { describe, expect, test } from "vitest";
import type { Id } from "../../_generated/dataModel";
import { cleanLook, lookImageIds, shownLook } from "./clean";
import { cleanHeroCards, HERO_TITLE_MAX, heroCardsComplete, startingPrice, type HeroCardsFacet } from "./heroCards";
import { resetLook } from "./reset";
import { mapBannerImage, resolveLook } from "./resolve";
import type { StoredLook } from "./validators";

const img = (n: number) => `kg2${n}abc` as Id<"_storage">;
const card = (n: number) => ({ imageId: img(n), title: `Card ${n}`, target: { kind: "all" as const } });
const full: HeroCardsFacet = { large: { ...card(1), badge: "New drop" }, top: card(2), bottom: card(3) };
const aura = (heroCards?: HeroCardsFacet): StoredLook => ({ v: 1, preset: "classic", template: "aura", overrides: heroCards ? { heroCards } : {} });

describe("hero cards", () => {
  test("texts are cleaned; badge and button only on the large card; a half-filled draft is kept", () => {
    expect(cleanHeroCards({ large: { ...card(1), title: "  New   in ", badge: " ", buttonLabel: "Shop" } })).toEqual({
      large: { ...card(1), title: "New in", buttonLabel: "Shop" },
    });
    expect(cleanHeroCards({ top: { ...card(2), badge: "x", buttonLabel: "y" } })).toEqual({ top: card(2) });
    expect(cleanHeroCards({ large: { target: { kind: "sale" } } })).toEqual({ large: { target: { kind: "sale" } } });
  });

  test("refused: a too long title, the same photo twice", () => {
    expect(cleanHeroCards({ large: { ...card(1), title: "x".repeat(HERO_TITLE_MAX + 1) } })).toBeNull();
    expect(cleanHeroCards({ large: card(1), top: card(1) })).toBeNull();
  });

  test("complete = three cards, each with a photo and a title", () => {
    expect(heroCardsComplete(full)).toBe(true);
    expect(heroCardsComplete(undefined)).toBe(false);
    expect(heroCardsComplete({ large: card(1), top: card(2) })).toBe(false);
    expect(heroCardsComplete({ ...full, bottom: { target: { kind: "all" }, title: "No photo" } })).toBe(false);
    expect(heroCardsComplete({ ...full, bottom: { ...card(3), title: "  " } })).toBe(false);
  });

  test("their photos are the look's photos; cleanLook keeps them, an admin banner reset removes them", () => {
    expect(lookImageIds(aura(full)).sort()).toEqual([img(1), img(2), img(3)].sort());
    expect(cleanLook(aura(full))).toEqual(aura(full));
    expect(cleanLook(aura({}))).toEqual(aura());
    expect(resetLook(aura(full), "banner").overrides.heroCards).toBeUndefined();
  });

  test("drawn only when complete and only by a card template; the covered banner is kept", () => {
    expect(resolveLook(aura(full)).heroCards.map((c) => c.slot)).toEqual(["large", "top", "bottom"]);
    expect(resolveLook(aura({ large: card(1) })).heroCards).toEqual([]);
    expect(resolveLook({ ...aura(full), template: "metro" }).heroCards).toEqual([]);
    // A missing photo drops the whole card hero, never one card.
    expect(mapBannerImage(resolveLook(aura(full)), (id) => (id === img(2) ? null : "url")).heroCards).toEqual([]);
  });

  test("visitors get them only while the plan has the template", () => {
    const flags = { entitled: true, promoShown: true, decorationShown: true, sectionsEntitled: true, announcementShown: true };
    expect(shownLook(aura(full), { ...flags, templateEntitled: true }).overrides.heroCards).toEqual(full);
    expect(shownLook(aura(full), { ...flags, templateEntitled: false }).overrides.heroCards).toBeUndefined();
  });

  test("starting price: the cheapest thing the card opens, sale price counted, sold out ignored", () => {
    const products = [
      { price: 500, category: "shoes", soldOut: false },
      { price: 900, category: "bags", soldOut: false, sale: { price: 300 } },
      { price: 100, category: "shoes", soldOut: true },
    ];
    expect(startingPrice(products, { kind: "all" })).toBe(300);
    expect(startingPrice(products, { kind: "category", category: "shoes" })).toBe(500);
    expect(startingPrice(products, { kind: "sale" })).toBe(300);
    expect(startingPrice(products, { kind: "category", category: "clothes" })).toBeNull();
  });
});

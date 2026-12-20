import { describe, expect, test } from "vitest";
import {
  COLOR_KEYS,
  cleanColors,
  colorBackground,
  colorHex,
  colorLabel,
  colorsProblem,
  normalizeLegacyColor,
  normalizeLegacyColors,
  sortColors,
} from "./colors";

describe("colour list", () => {
  test("17 swatches plus multicolor, unique, every dot has a valid hex", () => {
    expect(new Set(COLOR_KEYS).size).toBe(COLOR_KEYS.length);
    expect(COLOR_KEYS).toHaveLength(18);
    expect(COLOR_KEYS.at(-1)).toBe("multicolor");
    for (const key of COLOR_KEYS) {
      expect(colorBackground(key)).not.toBeNull();
      if (key !== "multicolor") expect(colorHex(key)).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(colorHex("multicolor")).toBeNull();
    expect(colorBackground("nope")).toBeNull();
  });

  test("cleanColors keeps known keys once, in list order", () => {
    expect(cleanColors(["red", "Black", "red", "nope", "black"])).toEqual(["black", "red"]);
    expect(sortColors(["multicolor", "red", "black"])).toEqual(["black", "red", "multicolor"]);
  });

  test("colorsProblem refuses anything that is not a key", () => {
    expect(colorsProblem(["red", "blue"])).toBeNull();
    expect(colorsProblem([])).toBeNull();
    expect(colorsProblem(["Red"])).toBe("invalid");
    expect(colorsProblem(["red", "maroon"])).toBe("invalid");
  });
});

describe("normalizeLegacyColor", () => {
  test.each([
    ["Red", "red", "key"],
    ["  NOIR ", "black", "exact"],
    ["bleu marine", "navy", "exact"],
    ["Maroon", "burgundy", "exact"],
    ["Turquoise", "blue", "exact"],
    ["navy", "navy", "key"],
    ["dark red", "red", "nearest"],
    ["#202850", "navy", "nearest"],
    ["Zorglub", "multicolor", "fallback"],
  ])("%s → %s (%s)", (input, key, how) => {
    expect(normalizeLegacyColor(input)).toEqual({ key, how });
  });

  test("every alias resolves to its own key", () => {
    for (const key of COLOR_KEYS) expect(normalizeLegacyColor(key).key).toBe(key);
  });

  test("a list is deduped and ordered", () => {
    expect(normalizeLegacyColors(["Rouge", "red", "Noir", "???"])).toEqual(["black", "red", "multicolor"]);
  });
});

describe("colorLabel", () => {
  test("uses the language's label, falls back to the raw value", () => {
    expect(colorLabel("black", { black: "Noir" })).toBe("Noir");
    expect(colorLabel("Maroon", { black: "Noir" })).toBe("Maroon");
    expect(colorLabel("red", {})).toBe("red");
  });
});

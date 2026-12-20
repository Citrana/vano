/**
 * Product colours (CLAUDE.md "Product details"): a fixed list of named
 * swatches. Products store the **keys** (`products.colors`), never typed
 * words, so filters, counts, dots and the WhatsApp message all agree.
 * Pure; the only place swatch values and the legacy-name mapping live.
 * Labels are `Colors.<key>` in the messages.
 */

export const COLOR_KEYS = [
  "black",
  "white",
  "grey",
  "beige",
  "brown",
  "red",
  "burgundy",
  "orange",
  "yellow",
  "green",
  "olive",
  "blue",
  "navy",
  "pink",
  "purple",
  "gold",
  "silver",
  "multicolor",
] as const;

export type ColorKey = (typeof COLOR_KEYS)[number];

/** The dot colour of each key. `multicolor` is drawn by `colorBackground`. */
const SWATCH_HEX: Record<Exclude<ColorKey, "multicolor">, string> = {
  black: "#1a1a1a",
  white: "#ffffff",
  grey: "#8a8a8a",
  beige: "#d9c4a3",
  brown: "#7a4b2a",
  red: "#c62828",
  burgundy: "#6d1a2f",
  orange: "#ef7d22",
  yellow: "#f2c230",
  green: "#2e7d4f",
  olive: "#6b6b2a",
  blue: "#1e63c4",
  navy: "#1f2a52",
  pink: "#f19bb5",
  purple: "#7b3fa0",
  gold: "#c9a227",
  silver: "#c0c0c0",
};

const MULTICOLOR_BACKGROUND =
  "conic-gradient(#c62828, #f2c230, #2e7d4f, #1e63c4, #7b3fa0, #c62828)";

/** Words (EN / FR, lower case, accents kept) that mean exactly one key. */
const ALIASES: Record<ColorKey, readonly string[]> = {
  black: ["black", "noir", "noire"],
  white: ["white", "blanc", "blanche", "ivory", "ivoire"],
  grey: ["grey", "gray", "gris", "grise", "charcoal", "anthracite"],
  beige: ["beige", "cream", "crème", "creme", "tan", "nude", "sand", "sable", "khaki", "kaki"],
  brown: ["brown", "marron", "brun", "chocolate", "chocolat", "camel", "coffee", "café"],
  red: ["red", "rouge"],
  burgundy: ["burgundy", "bordeaux", "maroon", "wine", "vin", "plum", "prune"],
  orange: ["orange", "coral", "corail", "peach", "pêche"],
  yellow: ["yellow", "jaune", "mustard", "moutarde"],
  green: ["green", "vert", "verte", "emerald", "émeraude", "mint", "menthe", "teal"],
  olive: ["olive", "army", "military", "militaire"],
  blue: ["blue", "bleu", "bleue", "sky blue", "bleu ciel", "turquoise", "cyan", "light blue", "royal blue"],
  navy: ["navy", "marine", "bleu marine", "navy blue", "dark blue", "bleu foncé"],
  pink: ["pink", "rose", "fuchsia", "magenta", "salmon", "saumon"],
  purple: ["purple", "violet", "violette", "lilac", "lilas", "lavender", "lavande", "mauve"],
  gold: ["gold", "or", "doré", "dorée", "golden"],
  silver: ["silver", "argent", "argenté", "argentée"],
  multicolor: ["multicolor", "multicolour", "multicolore", "multi", "multi-color", "multi-colour", "colorful", "colourful", "mixed", "printed", "imprimé", "floral"],
};

const ALIAS_INDEX: ReadonlyMap<string, ColorKey> = new Map(
  COLOR_KEYS.flatMap((key) => ALIASES[key].map((word) => [word, key] as const)),
);

const KEY_SET: ReadonlySet<string> = new Set(COLOR_KEYS);

export function isColorKey(value: string): value is ColorKey {
  return KEY_SET.has(value);
}

/** Dot colour of a key; null for anything that isn't one (or `multicolor`, see `colorBackground`). */
export function colorHex(key: string): string | null {
  return isColorKey(key) && key !== "multicolor" ? SWATCH_HEX[key] : null;
}

/** CSS `background` for a key's dot (solid colour or the multicolor gradient); null if unknown. */
export function colorBackground(key: string): string | null {
  if (key === "multicolor") return MULTICOLOR_BACKGROUND;
  return colorHex(key);
}

/** A key's position in the fixed list (unknown = after all of them). */
function order(key: string): number {
  const i = COLOR_KEYS.indexOf(key as ColorKey);
  return i === -1 ? COLOR_KEYS.length : i;
}

/** Sorts keys in the fixed list's order (`multicolor` last). */
export function sortColors<T extends string>(keys: readonly T[]): T[] {
  return [...keys].sort((a, b) => order(a) - order(b));
}

/** Known keys only, no duplicates, in the list's order. Unknown values are dropped. */
export function cleanColors(keys: readonly string[]): string[] {
  return COLOR_KEYS.filter((key) => keys.includes(key));
}

/** "invalid" when any value isn't a key, "duplicate" never (cleaned first), else null. */
export function colorsProblem(keys: readonly string[]): "invalid" | null {
  return keys.every(isColorKey) ? null : "invalid";
}

const normalizeWord = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ");

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export type LegacyColor = { key: ColorKey; how: "key" | "exact" | "nearest" | "fallback" };

/**
 * Turns an old free-text colour ("Noir", "bleu marine", "Maroon", "#336699")
 * into a key: already a key, a known EN / FR name, the nearest swatch for
 * a hex value, or `multicolor` for anything unrecognised.
 */
export function normalizeLegacyColor(text: string): LegacyColor {
  const word = normalizeWord(text);
  if (isColorKey(word)) return { key: word, how: "key" };
  const known = ALIAS_INDEX.get(word);
  if (known) return { key: known, how: "exact" };
  const rgb = hexToRgb(word);
  if (rgb) {
    let best: ColorKey = "multicolor";
    let bestDistance = Infinity;
    for (const [key, hex] of Object.entries(SWATCH_HEX) as [ColorKey, string][]) {
      const other = hexToRgb(hex)!;
      const d = (rgb[0] - other[0]) ** 2 + (rgb[1] - other[1]) ** 2 + (rgb[2] - other[2]) ** 2;
      if (d < bestDistance) {
        best = key;
        bestDistance = d;
      }
    }
    return { key: best, how: "nearest" };
  }
  // "dark red", "rouge foncé": the first known word inside it.
  for (const part of word.split(/[\s/,&+-]+/)) {
    const hit = ALIAS_INDEX.get(part);
    if (hit) return { key: hit, how: "nearest" };
  }
  return { key: "multicolor", how: "fallback" };
}

/** A list of old values as clean keys (deduped, list order). */
export function normalizeLegacyColors(values: readonly string[]): string[] {
  return cleanColors(values.map((value) => normalizeLegacyColor(value).key));
}

/**
 * The text for a stored colour in a language. Pass the `Colors` messages
 * of that language; a value that isn't a key (an old recorded sale) is
 * shown as typed.
 */
export function colorLabel(value: string, labels: Readonly<Record<string, string>>): string {
  return isColorKey(value) ? (labels[value] ?? value) : value;
}

import { cleanOption } from "../salesRecords/rules";
import { BASKET_MAX } from "./rules";
import { priceBasket } from "./pricing";

/**
 * A basket for one bundle, priced from the server's own data (CLAUDE.md
 * "Bundles"). Pure: the public basket (visitors) and the recorded sale
 * (sellers) prepare their `candidates` their own way and share this rule.
 * The browser sends only product ids, sizes and colours, never a price.
 */

export type Candidate = {
  _id: string;
  name: string;
  /** What a customer pays for it alone now (sale price when one runs). */
  unit: number;
  sizes: readonly string[];
  colors: readonly string[];
  /** Pieces left when counted, else null (not limited). */
  pieces: number | null;
};

export type BasketItem = { productId: string; size?: string; color?: string };

export type BasketLine = {
  productId: string;
  name: string;
  size: string | null;
  color: string | null;
  unit: number;
  /** The bundle (0-based) this item belongs to, null = pays its own price. */
  bundle: number | null;
};

export type BasketProblem = "empty" | "tooMany" | "duplicate" | "unknown" | "option" | "stock";

export type BasketResult =
  | { ok: false; problem: BasketProblem }
  | {
      ok: true;
      lines: BasketLine[];
      bundles: number;
      total: number;
      saving: number;
      missing: number;
      /** "addMore" below a full bundle, "applied" once one is made, "none" when a full basket saves nothing. */
      hint: "addMore" | "applied" | "none";
      /** Exactly the bundle's number of items: the order can go ahead. */
      ready: boolean;
    };

/**
 * `exact` (the shop's "choose N" screen): one of each product, at most N
 * items. Without it (a seller recording several bundles) any basket of
 * up to `BASKET_MAX` items is priced.
 */
export function buildBasket(
  candidates: readonly Candidate[],
  items: readonly BasketItem[],
  bundle: { quantity: number; price: number },
  options: { exact?: boolean } = {},
): BasketResult {
  if (items.length === 0) return { ok: false, problem: "empty" };
  if (items.length > (options.exact ? bundle.quantity : BASKET_MAX)) return { ok: false, problem: "tooMany" };
  if (options.exact && new Set(items.map((i) => i.productId)).size !== items.length) return { ok: false, problem: "duplicate" };
  const byId = new Map(candidates.map((c) => [c._id, c]));
  const taken = new Map<string, number>();
  const picked: { c: Candidate; size: string | null; color: string | null }[] = [];
  for (const item of items) {
    const c = byId.get(item.productId);
    if (!c) return { ok: false, problem: "unknown" };
    const size = cleanOption(item.size, c.sizes);
    const color = cleanOption(item.color, c.colors);
    if (!size.ok || !color.ok) return { ok: false, problem: "option" };
    const count = (taken.get(c._id) ?? 0) + 1;
    taken.set(c._id, count);
    if (c.pieces !== null && count > c.pieces) return { ok: false, problem: "stock" };
    picked.push({ c, size: size.value ?? null, color: color.value ?? null });
  }
  const result = priceBasket(
    picked.map((p) => p.c.unit),
    bundle.quantity,
    bundle.price,
  );
  const which = new Map<number, number>();
  result.groups.forEach((g, n) => g.forEach((i) => which.set(i, n)));
  const lines = picked.map((p, i) => ({
    productId: p.c._id,
    name: p.c.name,
    size: p.size,
    color: p.color,
    unit: p.c.unit,
    bundle: which.get(i) ?? null,
  }));
  const hint = result.bundles > 0 ? "applied" : items.length < bundle.quantity ? "addMore" : "none";
  return { ok: true, lines, bundles: result.bundles, total: result.total, saving: result.saving, missing: result.missing, hint, ready: items.length === bundle.quantity };
}

/**
 * The "choose N" rules of a bundle screen (CLAUDE.md "Bundles"), pure: one
 * of each product, at most N, the order goes ahead only at exactly N. The
 * price is never worked out here; the server does it (`public.bundleBasket`).
 */

export type Pick = { productId: string; size?: string; color?: string }

export const isPicked = (picks: readonly Pick[], productId: string): boolean => picks.some((p) => p.productId === productId)

export const isFull = (picks: readonly Pick[], quantity: number): boolean => picks.length >= quantity

/** Items still to choose (0 when full). */
export const stillToChoose = (picks: readonly Pick[], quantity: number): number => Math.max(0, quantity - picks.length)

/** The order button is on only with exactly N items. */
export const canOrder = (picks: readonly Pick[], quantity: number): boolean => picks.length === quantity

/** A product tile is greyed out ("Bundle full") when the bundle is full and it isn't one of the picks. */
export const isLocked = (picks: readonly Pick[], quantity: number, productId: string): boolean =>
  isFull(picks, quantity) && !isPicked(picks, productId)

/** Select: adds the pick (never beyond N, never twice); an existing pick of the product is replaced by its new options. */
export function select(picks: readonly Pick[], pick: Pick, quantity: number): Pick[] {
  if (isPicked(picks, pick.productId)) return picks.map((p) => (p.productId === pick.productId ? pick : p));
  return isFull(picks, quantity) ? [...picks] : [...picks, pick];
}

export const remove = (picks: readonly Pick[], productId: string): Pick[] => picks.filter((p) => p.productId !== productId);

/** A size and a colour are required when the product has some. */
export function optionsReady(product: { sizes: readonly string[]; colors: readonly string[] }, pick: { size?: string; color?: string }): boolean {
  return (product.sizes.length === 0 || !!pick.size) && (product.colors.length === 0 || !!pick.color);
}

/** Keeps only picks that are still in the bundle (a restored selection may be out of date), cut to N. */
export function restore(saved: readonly Pick[], available: ReadonlySet<string>, quantity: number): Pick[] {
  const seen = new Set<string>();
  const out: Pick[] = [];
  for (const p of saved) {
    if (!available.has(p.productId) || seen.has(p.productId) || out.length >= quantity) continue;
    seen.add(p.productId);
    out.push(p);
  }
  return out;
}

/** A bundle link's state: no bundle asked for, a usable one, or one that has ended / was removed. */
export function bundleLinkState(deals: readonly { id: string }[], id: string | null | undefined): "none" | "ok" | "ended" {
  if (!id) return "none";
  return deals.some((d) => d.id === id) ? "ok" : "ended";
}

import type { Category } from "../catalog";

/**
 * The running Offers as tiles (CLAUDE.md "Shop templates": Metro's promo
 * tiles show live Offers first). One tile per live sale that actually
 * lowers at least one product visitors see: its name (the seller's label,
 * shown publicly only here; empty = the template's default), its biggest
 * discount, the newest photo among its items and where it leads (the
 * sale's category, else every item on sale). Biggest discount first. Pure.
 */
export type PublicOffer = {
  name: string;
  percent: number;
  coverUrl: string | null;
  link: { kind: "sale" } | { kind: "category"; category: Category };
};

export const OFFER_TILES_MAX = 3;

export function offerTiles(
  sales: readonly { _id: string; name: string; target: { kind: "products" | "category" | "shop"; category?: Category } }[],
  products: readonly { coverUrl: string | null; applied: { saleId: string; percent: number } | null }[],
): PublicOffer[] {
  const tiles: PublicOffer[] = [];
  for (const sale of sales) {
    const items = products.filter((p) => p.applied?.saleId === sale._id);
    if (items.length === 0) continue;
    tiles.push({
      name: sale.name.trim(),
      percent: Math.max(...items.map((p) => p.applied?.percent ?? 0)),
      coverUrl: items.find((p) => p.coverUrl !== null)?.coverUrl ?? null,
      link: sale.target.kind === "category" && sale.target.category ? { kind: "category", category: sale.target.category } : { kind: "sale" },
    });
  }
  return tiles.sort((a, b) => b.percent - a.percent).slice(0, OFFER_TILES_MAX);
}

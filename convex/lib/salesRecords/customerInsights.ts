/**
 * Customer insights (CLAUDE.md "Sales tracking"), pure: filter segments,
 * "Usually buys" and the note rule. Built from recorded sales only.
 */

export const SEGMENTS = ["all", "new", "repeat", "top", "once", "inactive"] as const;
export type Segment = (typeof SEGMENTS)[number];

/** A first purchase this recent makes a customer "New". */
export const NEW_DAYS = 30;
/** No purchase for this long makes a customer "Inactive". */
export const INACTIVE_DAYS = 60;
/** "Top spenders": this share of the customers, by total spent. */
export const TOP_SHARE = 0.1;
/** The customer's private note: at most this many characters. */
export const NOTE_MAX = 500;
/** "Usually buys" appears from this many purchases. */
export const USUALLY_MIN_PURCHASES = 2;

const DAY_MS = 86_400_000;

export function customerNoteProblem(note: string | undefined): "tooLong" | null {
  return (note?.trim().length ?? 0) > NOTE_MAX ? "tooLong" : null;
}

/** Whole days between two instants (never negative). */
export function daysSince(at: number, now: number): number {
  return Math.max(0, Math.floor((now - at) / DAY_MS));
}

export type SegmentCustomer = { key: string; orders: number; spent: number; firstAt: number; lastAt: number };

/** Keys of the top spenders of a single-currency list (ties at the cut-off all count). */
export function topSpenders(customers: readonly SegmentCustomer[]): Set<string> {
  const paying = customers.filter((c) => c.spent > 0).sort((a, b) => b.spent - a.spent);
  if (paying.length === 0) return new Set();
  const count = Math.max(1, Math.ceil(paying.length * TOP_SHARE));
  const cutoff = paying[count - 1].spent;
  return new Set(paying.filter((c) => c.spent >= cutoff).map((c) => c.key));
}

/** The segments one customer belongs to (`all` always). */
export function segmentsOf(c: SegmentCustomer, now: number, top: ReadonlySet<string>): Segment[] {
  const out: Segment[] = ["all"];
  if (daysSince(c.firstAt, now) < NEW_DAYS) out.push("new");
  if (c.orders >= 2) out.push("repeat");
  if (c.orders === 1) out.push("once");
  if (top.has(c.key)) out.push("top");
  if (daysSince(c.lastAt, now) >= INACTIVE_DAYS) out.push("inactive");
  return out;
}

export function isInactive(lastAt: number, now: number): boolean {
  return daysSince(lastAt, now) >= INACTIVE_DAYS;
}

/** Live counts for the pills, and which keys each segment holds. */
export function segmentIndex(customers: readonly SegmentCustomer[], now: number) {
  const top = topSpenders(customers);
  const members: Record<Segment, Set<string>> = {
    all: new Set(),
    new: new Set(),
    repeat: new Set(),
    top: new Set(),
    once: new Set(),
    inactive: new Set(),
  };
  for (const c of customers) for (const s of segmentsOf(c, now, top)) members[s].add(c.key);
  const counts = Object.fromEntries(SEGMENTS.map((s) => [s, members[s].size])) as Record<Segment, number>;
  return { members, counts };
}

export type PurchaseItem = {
  category: string;
  size?: string;
  color?: string;
  quantity: number;
  /** Money paid after returns, minor units, one currency. */
  total: number;
};

export type Tally = { value: string; count: number };

export type UsuallyBuys = {
  colors: Tally[];
  categories: Tally[];
  /** Sizes grouped by category, never merged across categories. */
  sizes: { category: string; sizes: Tally[] }[];
  /** Average spend per purchase (minor units). */
  typicalSpend: number;
};

function tally(values: readonly string[]): Tally[] {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  // Map keeps first-seen order, and sort is stable: ties keep that order.
  return [...counts].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count);
}

/**
 * What a customer usually buys, from their purchases (one currency). Null
 * before `USUALLY_MIN_PURCHASES` purchases. Only details that exist are
 * counted, each purchase line counts once whatever its quantity.
 */
export function usuallyBuys(items: readonly PurchaseItem[], purchases: number): UsuallyBuys | null {
  if (purchases < USUALLY_MIN_PURCHASES || items.length === 0) return null;
  const sizesByCategory = new Map<string, string[]>();
  for (const i of items) {
    if (!i.size) continue;
    sizesByCategory.set(i.category, [...(sizesByCategory.get(i.category) ?? []), i.size]);
  }
  const categories = tally(items.map((i) => i.category));
  const spent = items.reduce((sum, i) => sum + i.total, 0);
  return {
    colors: tally(items.flatMap((i) => (i.color ? [i.color] : []))),
    categories,
    sizes: categories.flatMap((c) => {
      const sizes = sizesByCategory.get(c.value);
      return sizes ? [{ category: c.value, sizes: tally(sizes) }] : [];
    }),
    typicalSpend: Math.round(spent / purchases),
  };
}

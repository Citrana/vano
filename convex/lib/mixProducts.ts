/**
 * The mixed product order of public shops (CLAUDE.md "Mixed product
 * order"): one pure function every template uses. Same seed = same order,
 * so the order holds while a visitor browses; a new seed (a new visit)
 * gives a new one.
 */

/** Products a seller may keep first. */
export const MIX_FIRST_MAX = 3;

/** Small seeded generator (mulberry32): numbers in [0, 1). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The items in a seeded random order. Items where `isFirst` is true come
 * first, in their given order (at most `MIX_FIRST_MAX`); the others are
 * shuffled. Never adds, drops or repeats an item; the input isn't changed.
 */
export function mixProducts<T>(items: readonly T[], seed: number, isFirst: (item: T) => boolean = () => false): T[] {
  const first: T[] = [];
  const rest: T[] = [];
  for (const item of items) (first.length < MIX_FIRST_MAX && isFirst(item) ? first : rest).push(item);
  const random = seeded(seed);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [...first, ...rest];
}

import { itemOf, type Drop } from "./bingo-drops";

export type DropWorth = (drop: Drop) => number;

/** What a drop sells for. What can't be sold is worth what it's made into, or
 * else its high alchemy value. */
export async function loadDropWorth(
  prices: Record<string, number>,
): Promise<DropWorth> {
  const { MADE_INTO, HIGH_ALCH } = await import("../../data/item-worth");
  return ({ proof, tile }) => {
    const itemId = itemOf(proof, tile);
    if (itemId === null) return 0;
    if (prices[itemId]) return prices[itemId];
    const [coins, ...parts] = MADE_INTO[itemId] ?? [0];
    const made = parts.reduce(
      (sum, [id, times]) => sum + times * (prices[id] ?? 0),
      coins,
    );
    return Math.max(made, HIGH_ALCH[itemId] ?? 0);
  };
}

const MILLION = 1_000_000;

export function formatGp(gp: number): string {
  const [size, letter] =
    gp >= 1000 * MILLION
      ? [1000 * MILLION, "b"]
      : gp >= MILLION
        ? [MILLION, "m"]
        : [1000, "k"];
  const n = gp / size;
  // 2.13b, 20.6m, 448m
  const digits = letter === "b" ? 2 : letter === "m" && n < 100 ? 1 : 0;
  return `${n.toFixed(digits)}${letter} gp`;
}

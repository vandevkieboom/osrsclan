import type { ItemRequirement } from "./board.js";

/**
 * How often one item may be approved for a team on a tile, shared by
 * everything that has to agree on it: accepting a drop, the review queue, and
 * approving.
 *
 * Two kinds of tile limit this: `require_unique_items` (every item once) and
 * `item_requirements` (every row up to its amount). All other tiles have no
 * limit per item.
 */
export interface ItemLimit {
  itemIds: number[];
  requiredAmount: number;
}

export interface LimitedTile {
  requireUniqueItems: boolean;
  itemRequirements: ItemRequirement[] | null;
}

/** Approved submissions per item id, for one team on one tile. */
export type ItemCounts = ReadonlyMap<number, number>;

/** Null when this tile doesn't limit items, or doesn't list this one. */
export function limitsForItem(
  tile: LimitedTile,
  itemId: number,
): ItemLimit[] | null {
  if (tile.itemRequirements) {
    const rows = tile.itemRequirements
      .filter((r) => r.itemIds.includes(itemId))
      .map((r) => ({ itemIds: r.itemIds, requiredAmount: r.requiredAmount }));
    return rows.length > 0 ? rows : null;
  }
  return tile.requireUniqueItems
    ? [{ itemIds: [itemId], requiredAmount: 1 }]
    : null;
}

/** Whether every place this item could count toward is already filled. */
export function isItemFull(
  limits: ItemLimit[] | null,
  counts: ItemCounts,
): boolean {
  return (
    limits !== null &&
    limits.every(
      (l) =>
        l.itemIds.reduce((sum, id) => sum + (counts.get(id) ?? 0), 0) >=
        l.requiredAmount,
    )
  );
}

/**
 * Splits one team's pending submissions on one tile (oldest first) into what
 * a reviewer should see now and what waits behind it.
 *
 * A second drop of an item that only counts once is kept rather than refused,
 * in case the first gets rejected. Showing both would leave it to the
 * reviewer to notice they are the same, so the later one stays out of the
 * queue: it is closed when the first is approved (see api/admin/submissions)
 * and shows up here by itself when the first is rejected.
 */
export function splitReserves<T extends { itemId: number | null }>(
  tile: LimitedTile,
  counts: ItemCounts,
  pendingOldestFirst: T[],
): { visible: T[]; reserves: T[] } {
  const visible: T[] = [];
  const reserves: T[] = [];
  const claimed = new Map(counts);
  for (const sub of pendingOldestFirst) {
    const limits = sub.itemId === null ? null : limitsForItem(tile, sub.itemId);
    // Already full on approved drops alone: there is nothing to wait for, so
    // hiding it would hide it forever.
    if (sub.itemId === null || !limits || isItemFull(limits, counts)) {
      visible.push(sub);
    } else if (isItemFull(limits, claimed)) {
      reserves.push(sub);
    } else {
      claimed.set(sub.itemId, (claimed.get(sub.itemId) ?? 0) + 1);
      visible.push(sub);
    }
  }
  return { visible, reserves };
}

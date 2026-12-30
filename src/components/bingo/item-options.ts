import type { ItemRequirementsStatus } from "../../services/board";

/** For approvals from before an item had to be picked. */
export const OTHER_ITEM_NAME = "Other item";
/** The mystery box, a box with a question mark. */
export const OTHER_ITEM_ICON_ID = 6199;

/** One choice in the "which item does this screenshot show?" dropdown. */
export interface ItemOption {
  itemId: number;
  name: string;
  label: string;
  /** The team already has as many of this item as the tile can use. */
  full: boolean;
}

/**
 * The items a screenshot can be tagged with, for players and reviewers alike.
 * Empty for a tile that lists no items at all.
 */
export function buildItemOptions(
  tile: {
    itemRequirementsStatus: ItemRequirementsStatus | null;
    /** The items listed on the tile. */
    itemIds: number[];
    /** The items that can't be used again: what the team already has approved. */
    usedUpItemIds: number[];
  },
  itemName: (itemId: number) => string,
): ItemOption[] {
  if (!tile.itemRequirementsStatus) {
    return tile.itemIds.map((itemId) => {
      const name = itemName(itemId);
      const full = tile.usedUpItemIds.includes(itemId);
      return { itemId, name, label: full ? `${name} (already have it)` : name, full };
    });
  }

  const rows = tile.itemRequirementsStatus.perItem;
  const ids = Array.from(new Set(rows.flatMap((r) => r.itemIds)));
  return ids.map((itemId) => {
    // An item can be listed in several sets; it's only full once all of them
    // have enough, so the count shown is the one that still needs it.
    const own = rows.filter((r) => r.itemIds.includes(itemId));
    const open = own.find((r) => r.currentAmount < r.requiredAmount);
    const row = open ?? own[0];
    const count = `${row.currentAmount}/${row.requiredAmount}`;
    const shared = row.itemIds.length > 1;
    // An unnamed row is stored as "Item 4708" (see tiles-panel).
    const name =
      shared || /^Item \d+$/.test(row.name) ? itemName(itemId) : row.name;
    return {
      itemId,
      name,
      label: `${name} (${shared ? `${row.name} ` : ""}${count})`,
      full: !open,
    };
  });
}

/** The item to start the dropdown on: with a single one there is no choice. */
export function onlyItemId(options: ItemOption[]): number | null {
  return options.length === 1 && !options[0].full ? options[0].itemId : null;
}

import { useEffect, useState } from "react";

// Same public CDN the item icons come from: a plain { "4708": "Ahrim's hood" }
// map of every item in the game. The site itself only stores ids.
const ITEM_NAMES_URL = "https://static.runelite.net/cache/item/names.json";

export type ItemNames = Record<string, string>;
let request: Promise<ItemNames> | null = null;

function loadItemNames(): Promise<ItemNames> {
  request ??= fetch(ITEM_NAMES_URL)
    .then((res) => {
      if (!res.ok) throw new Error(`Failed to load item names (${res.status})`);
      return res.json() as Promise<ItemNames>;
    })
    .catch((err) => {
      request = null; // so the next component that needs names tries again
      throw err;
    });
  return request;
}

/** Every item's name by its id; null until it's there, or can't be reached. */
export function useItemNameList(enabled = true): ItemNames | null {
  const [names, setNames] = useState<ItemNames | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    loadItemNames()
      .then((loaded) => {
        if (!cancelled) setNames(loaded);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return names;
}

/**
 * Item id → name. Only downloaded (once per visit) when `enabled`, since most
 * tiles never need it. Falls back to "Item #4708" until it's there, or if it
 * can't be reached: picking an item has to keep working either way.
 */
export function useItemNames(enabled: boolean): (itemId: number) => string {
  const names = useItemNameList(enabled);
  return (itemId) => names?.[itemId] ?? `Item #${itemId}`;
}

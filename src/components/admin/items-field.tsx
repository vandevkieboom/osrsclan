import { useMemo, useState } from "react";
import { useItemNameList, type ItemNames } from "../../hooks/useItemNames";
import { itemIconUrl } from "../../services/board";
import { ChipField, type ChipGroup } from "./chip-field";

const MAX_RESULTS = 40;

/**
 * One id per name. Noted and other versions of an item share its name; the
 * normal one has the lowest id. Another version can still be added by its id.
 */
function idsByName(names: ItemNames): [name: string, id: number][] {
  const ids = new Map<string, number>();
  // Object keys that are numbers always come lowest first.
  for (const [id, name] of Object.entries(names)) {
    if (!ids.has(name)) ids.set(name, Number(id));
  }
  return [...ids];
}

/** Names that start with what was typed first, the shortest on top. */
function searchItems(items: [string, number][], query: string): number[] {
  const q = query.toLowerCase();
  const matches = items
    .map(([name, id]) => ({ name, id, at: name.toLowerCase().indexOf(q) }))
    .filter((m) => m.at >= 0)
    .sort(
      (a, b) =>
        Number(a.at > 0) - Number(b.at > 0) || a.name.length - b.name.length,
    );
  return matches.slice(0, MAX_RESULTS).map((m) => m.id);
}

/** Splits text into item ids and whatever isn't one. */
function readIds(text: string): { ids: number[]; rest: string[] } {
  const ids: number[] = [];
  const rest: string[] = [];
  for (const part of text.split(/[\s,;]+/).filter(Boolean)) {
    const isId = /^\d{1,9}$/.test(part) && Number(part) > 0;
    if (isId) ids.push(Number(part));
    else rest.push(part);
  }
  return { ids, rest };
}

function ItemIcon({ id }: { id: number }) {
  return (
    <img src={itemIconUrl(id)} alt="" loading="lazy" className="ms-item-icon" />
  );
}

/** Picks the items that count for a tile. The first one is its picture. */
export function ItemsField({
  value,
  onChange,
  onLeave,
}: {
  value: number[];
  onChange: (value: number[]) => void;
  /** With the final list: an id still in the box is added on the way out. */
  onLeave?: (value: number[]) => void;
}) {
  const [query, setQuery] = useState("");
  const names = useItemNameList();
  const items = useMemo(() => idsByName(names ?? {}), [names]);

  const isUnknown = (id: number) => names !== null && !names[id];
  const label = (id: number) => {
    if (!names) return `Item ${id}`;
    const name = names[id];
    if (!name) return `${id} not found`;
    const isShared = value.some((v) => v !== id && names[v] === name);
    return isShared ? `${name} (${id})` : name;
  };
  const withAdded = (ids: number[]) => [...new Set([...value, ...ids])];

  const typed = query.trim();
  const typedId = readIds(typed).ids[0];
  const found = typed && names ? searchItems(items, typed) : [];
  // An id goes first, so Enter adds that and not an item with it in its name.
  const results =
    String(typedId) === typed
      ? [typedId, ...found.filter((id) => id !== typedId)]
      : found;
  const groups: ChipGroup[] = [
    {
      label: "Items",
      options: results
        .filter((id) => !value.includes(id))
        .map((id) => ({
          key: String(id),
          label: label(id),
          icon: isUnknown(id) ? null : <ItemIcon id={id} />,
        })),
    },
  ];

  return (
    <ChipField
      label="Items"
      placeholder="Name or ID"
      chips={value.map((id, i) => ({
        key: String(id),
        label: label(id),
        icon: isUnknown(id) ? null : <ItemIcon id={id} />,
        isBad: isUnknown(id),
        onSelect:
          i === 0
            ? undefined
            : () => onChange([id, ...value.filter((v) => v !== id)]),
      }))}
      groups={groups}
      query={query}
      onQueryChange={(text) => {
        // Without the space left over from "12922, ".
        const next = text.trimStart();
        // "12922," is done, "12922" may still be on its way to 129221.
        const { ids, rest } = readIds(next);
        if (/[\s,;]/.test(next) && ids.length > 0 && rest.length === 0) {
          onChange(withAdded(ids));
          setQuery("");
        } else {
          setQuery(next);
        }
      }}
      onPick={(key) => onChange(withAdded([Number(key)]))}
      onRemove={(key) => onChange(value.filter((id) => String(id) !== key))}
      onPaste={(e) => {
        const { ids, rest } = readIds(e.clipboardData.getData("text"));
        // A name with a number in it, like "3rd age pickaxe" or "Logs 5".
        if (ids.length === 0 || (rest.length > 0 && ids.length < 2)) return;
        e.preventDefault();
        onChange(withAdded(ids));
        // What wasn't an id stays in the box, instead of silently going away.
        setQuery(rest.join(" "));
      }}
      onLeave={() => {
        const next = String(typedId) === typed ? withAdded([typedId]) : value;
        if (next !== value) onChange(next);
        setQuery("");
        onLeave?.(next);
      }}
    />
  );
}

import { useEffect, useState } from "react";
import type { DropData } from "../../data/drop-sources";
import {
  hiscoresNames,
  loadDropData,
  metricsForSource,
  sourceIconUrl,
  sourcesForItems,
} from "../bingo/tile-bosses";
import { ChipField } from "./chip-field";

const MAX_RESULTS = 40;

interface Group {
  label: string;
  names: string[];
}

/** Names that start with what was typed come first, the shortest on top
 * ("Revenants" above "Revenant cyclops"), then any other match. */
function search(names: string[], query: string): string[] {
  const q = query.toLowerCase();
  const matches = names.filter((n) =>
    [n, ...hiscoresNames(n)].some((x) => x.toLowerCase().includes(q)),
  );
  const starts = matches
    .filter((n) => n.toLowerCase().startsWith(q))
    .sort((a, b) => a.length - b.length);
  return [...starts, ...matches.filter((n) => !starts.includes(n))];
}

const isBoss = (name: string) => metricsForSource(name).length > 0;

function resultGroups(
  query: string,
  picked: string[],
  itemIds: number[],
  data: DropData,
): Group[] {
  const free = data.sources.filter((n) => !picked.includes(n));
  const bosses = free.filter(isBoss);
  if (query) {
    const others = free.filter((n) => !isBoss(n));
    return [
      { label: "Bosses", names: search(bosses, query) },
      {
        label: "Monsters and other",
        names: search(others, query).slice(0, MAX_RESULTS),
      },
    ];
  }
  const suggested = sourcesForItems(itemIds, data)
    .filter((n) => !picked.includes(n))
    .slice(0, MAX_RESULTS);
  return [
    { label: "Drops these items", names: suggested },
    { label: "Bosses", names: bosses.filter((n) => !suggested.includes(n)) },
  ];
}

function SourceIcon({ name, data }: { name: string; data: DropData | null }) {
  const url = sourceIconUrl(name, data);
  // An empty spot keeps the names below each other.
  if (!url) return <span className="ms-item-icon" aria-hidden="true" />;
  return <img src={url} alt="" loading="lazy" className="ms-item-icon" />;
}

/** Picks the bosses or monsters a tile's drops have to come from. */
export function OnlyFromField({
  value,
  itemIds,
  onChange,
  onLeave,
}: {
  value: string[];
  itemIds: number[];
  onChange: (value: string[]) => void;
  onLeave?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [data, setData] = useState<DropData | null>(null);

  useEffect(() => {
    loadDropData().then(setData, () => {});
  }, []);

  const typed = query.trim();
  const groups = data ? resultGroups(typed, value, itemIds, data) : [];
  // Something too new for the list can still be typed in full.
  if (
    typed &&
    data &&
    groups.every((g) => g.names.length === 0) &&
    !value.includes(typed)
  ) {
    groups.push({ label: "Not in the list", names: [typed] });
  }
  const option = (name: string) => ({
    key: name,
    label: name,
    icon: <SourceIcon name={name} data={data} />,
  });

  return (
    <ChipField
      label="Only from"
      placeholder="Any boss or monster"
      chips={value.map(option)}
      groups={groups.map((g) => ({
        label: g.label,
        options: g.names.map(option),
      }))}
      query={query}
      onQueryChange={setQuery}
      onPick={(name) => onChange([...value, name])}
      onRemove={(name) => onChange(value.filter((n) => n !== name))}
      onLeave={() => {
        setQuery("");
        onLeave?.();
      }}
    />
  );
}

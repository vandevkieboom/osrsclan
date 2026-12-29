import { useEffect, useRef, useState } from "react";
import type { DropData } from "../../data/drop-sources";
import {
  hiscoresNames,
  loadDropData,
  metricsForSource,
  sourceIconUrl,
  sourcesForItems,
} from "../bingo/tile-bosses";

const MAX_RESULTS = 40;
/** Past this, it no longer helps to know what drops the items. */
const MAX_SUGGESTIONS = 10;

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
    .slice(0, MAX_SUGGESTIONS);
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
}: {
  value: string[];
  itemIds: number[];
  onChange: (value: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [data, setData] = useState<DropData | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadDropData().then(setData, () => {});
  }, []);

  const typed = query.trim();
  const groups =
    isOpen && data
      ? resultGroups(typed, value, itemIds, data).filter((g) => g.names.length > 0)
      : [];
  const names = groups.flatMap((g) => g.names);
  // Something too new for the list can still be typed in full.
  if (isOpen && typed && data && names.length === 0 && !value.includes(typed)) {
    groups.push({ label: "Not in the list", names: [typed] });
    names.push(typed);
  }

  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function pick(name: string) {
    onChange([...value, name]);
    setQuery("");
    setActive(0);
    inputRef.current?.focus();
  }

  return (
    <div
      className="admin-only-from"
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        setIsOpen(false);
        setQuery("");
      }}
    >
      <div
        className="admin-input admin-only-from-box"
        onClick={() => inputRef.current?.focus()}
      >
        <span className="admin-only-from-label">Only from</span>
        {value.map((name) => (
          <span key={name} className="admin-only-from-chip">
            <SourceIcon name={name} data={data} />
            {name}
            <button
              type="button"
              aria-label={`Remove ${name}`}
              onClick={(e) => {
                e.stopPropagation();
                onChange(value.filter((n) => n !== name));
              }}
            >
              ✕
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-label="Only from"
          placeholder={value.length === 0 ? "Any boss or monster" : ""}
          value={query}
          onFocus={() => setIsOpen(true)}
          onClick={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const step = e.key === "ArrowDown" ? 1 : -1;
              setActive(Math.min(Math.max(active + step, 0), names.length - 1));
            } else if (e.key === "Enter" && isOpen && names[active]) {
              e.preventDefault();
              pick(names[active]);
            } else if (e.key === "Escape") {
              setIsOpen(false);
            } else if (e.key === "Backspace" && !query && value.length > 0) {
              onChange(value.slice(0, -1));
            }
          }}
        />
      </div>
      {names.length > 0 && (
        <div className="ms-panel admin-only-from-panel">
          <div className="ms-list" role="listbox" ref={listRef}>
            {groups.map((group, i) => (
              <div key={group.label}>
                <div className={`ms-group-label${i === 0 ? " ms-group-label--first" : ""}`}>
                  {group.label}
                </div>
                {group.names.map((name) => (
                  <button
                    key={name}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    aria-selected={names[active] === name}
                    className={`ms-item${names[active] === name ? " selected" : ""}`}
                    // Keeps the cursor in the box, so the list stays open.
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pick(name)}
                  >
                    <SourceIcon name={name} data={data} />
                    <span>{name}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

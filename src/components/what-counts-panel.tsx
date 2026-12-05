import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { ranks } from "../data/ranks-data";
import type { RuneProfile } from "../services/runeprofile";
import {
  buildWhatCounts,
  checkedSearchText,
  entrySearchText,
  ownsChip,
  type CheckedEntry,
  type Chip,
  type Entry,
  type Option,
} from "../services/what-counts";

// Static: built once from ranks-data, so the panel always matches the checks.
const RANK_GROUPS = buildWhatCounts(ranks);
const SEARCH_TEXT = new Map(
  RANK_GROUPS.flatMap((g) => [
    ...g.entries.map((e) => [e.id, entrySearchText(e)] as const),
    ...g.checked.map((e) => [e.id, checkedSearchText(e)] as const),
  ]),
);

/** Opening from a tile: which entry to jump to. A new object each click, so
 * clicking the same tile twice still jumps. */
export type WhatCountsFocus = { id: string } | null;

type Props = {
  open: boolean;
  onClose: () => void;
  profile: RuneProfile | null;
  focus?: WhatCountsFocus;
};

const ItemChip = ({ chip, owned }: { chip: Chip; owned: boolean }) => (
  <span
    className={`wc-chip${owned ? " owned" : ""}`}
    title={owned ? "You have this" : undefined}
  >
    {chip.icon && (
      <img
        src={chip.icon}
        alt=""
        loading="lazy"
        onError={(e) => {
          e.currentTarget.style.display = "none";
        }}
      />
    )}
    {chip.label}
    {chip.qty && chip.qty > 1 && <span className="wc-qty">×{chip.qty}</span>}
  </span>
);

const OptionRow = ({
  option,
  profile,
  badge,
}: {
  option: Option;
  profile: RuneProfile | null;
  badge?: "alt" | "full";
}) => (
  <div className="wc-option">
    {option.pick !== undefined && (
      <span className="wc-sep">any {option.pick} of</span>
    )}
    {option.items.map((chip, i) => (
      <Fragment key={chip.label}>
        {i > 0 && (
          <span className="wc-sep">
            {option.pick !== undefined ? "/" : "+"}
          </span>
        )}
        <ItemChip chip={chip} owned={ownsChip(profile, chip)} />
      </Fragment>
    ))}
    {option.oneOf && (
      <>
        <span className="wc-sep">+ one of</span>
        {option.oneOf.map((chip, i) => (
          <Fragment key={chip.label}>
            {i > 0 && <span className="wc-sep">/</span>}
            <ItemChip chip={chip} owned={ownsChip(profile, chip)} />
          </Fragment>
        ))}
      </>
    )}
    {badge === "alt" && <span className="wc-row-badge alt">~ Alternative</span>}
    {badge === "full" && <span className="wc-row-badge full">✓ Full pass</span>}
  </div>
);

const OptionList = ({
  options,
  profile,
  badgeFor,
}: {
  options: Option[];
  profile: RuneProfile | null;
  badgeFor?: (o: Option) => "alt" | "full";
}) => (
  <>
    {options.map((option, i) => (
      <Fragment key={i}>
        {i > 0 && <div className="wc-or">or</div>}
        <OptionRow
          option={option}
          profile={profile}
          badge={badgeFor?.(option)}
        />
      </Fragment>
    ))}
  </>
);

const EntryCard = ({
  entry,
  profile,
}: {
  entry: Entry;
  profile: RuneProfile | null;
}) => (
  <div className="wc-entry" id={`wc-entry-${entry.id}`}>
    <div className="wc-entry-head">
      <img className="wc-entry-icon" src={entry.img} alt="" loading="lazy" />
      <span className="wc-entry-title">{entry.title}</span>
      {entry.badge && <span className="wc-entry-badge">{entry.badge}</span>}
    </div>

    {entry.kind === "simple" && (
      <>
        {entry.main.length > 0 && (
          <>
            <div className="wc-label">Main way</div>
            <OptionList options={entry.main} profile={profile} />
          </>
        )}
        <div className="wc-label">
          {entry.main.length === 0
            ? "Any one of"
            : entry.alternatives.every((o) => o.fullPass)
              ? "Also counts (as a full pass, not an alternative)"
              : "Or instead"}
        </div>
        <OptionList
          options={entry.alternatives}
          profile={profile}
          badgeFor={(o) => (o.fullPass ? "full" : "alt")}
        />
      </>
    )}

    {entry.kind === "pool" && (
      <>
        <div className="wc-pool-label">
          {entry.needed >= entry.pool.length
            ? `Need all ${entry.pool.length} of these:`
            : `Need any ${entry.needed} of these ${entry.pool.length}:`}
        </div>
        <div className="wc-option">
          {entry.pool.map((chip) => (
            <ItemChip
              key={chip.label}
              chip={chip}
              owned={ownsChip(profile, chip)}
            />
          ))}
        </div>
      </>
    )}

    {entry.kind === "slots" && (
      <>
        <div className="wc-note">{entry.note}</div>
        {entry.slots.map((slot) => (
          <div className="wc-slot" key={slot.label}>
            <div className="wc-slot-name">{slot.label}</div>
            <OptionList options={slot.options} profile={profile} />
          </div>
        ))}
      </>
    )}
  </div>
);

const CheckedCard = ({
  entry,
  profile,
}: {
  entry: CheckedEntry;
  profile: RuneProfile | null;
}) => (
  <div className="wc-entry wc-checked" id={`wc-entry-${entry.id}`}>
    <div className="wc-entry-head">
      <img className="wc-entry-icon" src={entry.img} alt="" loading="lazy" />
      <span className="wc-entry-title">{entry.title}</span>
      {entry.badge && <span className="wc-entry-badge">{entry.badge}</span>}
    </div>
    {entry.manual ? (
      <div className="wc-checked-not">
        Can't be read from the collection log; verified by a clan admin.
      </div>
    ) : (
      <div className="wc-option">
        <span className="wc-sep">Needs</span>
        {entry.needs.map((option, i) => (
          <Fragment key={i}>
            {i > 0 && <span className="wc-sep">or</span>}
            {option.items.map((chip, j) => (
              <Fragment key={chip.label}>
                {j > 0 && <span className="wc-sep">+</span>}
                <ItemChip chip={chip} owned={ownsChip(profile, chip)} />
              </Fragment>
            ))}
          </Fragment>
        ))}
      </div>
    )}
    {entry.note && <div className="wc-checked-note">{entry.note}</div>}
  </div>
);

export const WhatCountsPanel = ({
  open,
  onClose,
  profile,
  focus = null,
}: Props) => {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const searchRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  // Jumping to a tile's entry: clear search and filters first so it's
  // actually in the list (state adjusted during render, not in an effect).
  const [seenFocus, setSeenFocus] = useState<WhatCountsFocus>(focus);
  if (focus !== seenFocus) {
    setSeenFocus(focus);
    if (focus) {
      setQuery("");
      setSelected(new Set());
    }
  }

  useEffect(() => {
    if (!open || !focus) return;
    const el = document.getElementById(`wc-entry-${focus.id}`);
    if (!el || !bodyRef.current) return;
    bodyRef.current.scrollTop = el.offsetTop - bodyRef.current.offsetTop - 12;
    el.classList.remove("wc-entry--flash");
    void el.offsetWidth; // restart the animation on a repeat click
    el.classList.add("wc-entry--flash");
    const t = window.setTimeout(
      () => el.classList.remove("wc-entry--flash"),
      1600,
    );
    return () => window.clearTimeout(t);
  }, [open, focus]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    searchRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const q = query.trim().toLowerCase();

  const groups = useMemo(
    () =>
      RANK_GROUPS.filter((g) => selected.size === 0 || selected.has(g.name))
        .map((g) => ({
          ...g,
          entries: g.entries.filter(
            (e) => !q || SEARCH_TEXT.get(e.id)!.includes(q),
          ),
          checked: g.checked.filter(
            (e) => !q || SEARCH_TEXT.get(e.id)!.includes(q),
          ),
        }))
        .filter((g) => g.entries.length > 0 || g.checked.length > 0),
    [q, selected],
  );

  const toggleRank = (name: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  return (
    <>
      <div className={`wc-backdrop${open ? " open" : ""}`} onClick={onClose} />
      <aside
        className={`wc-panel${open ? " open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="wc-title"
        aria-hidden={!open}
      >
        <div className="wc-header">
          <div className="wc-title-row">
            <h2 id="wc-title" className="wc-title">
              What Counts?
            </h2>
            <button
              type="button"
              className="wc-close"
              onClick={onClose}
              aria-label="Close"
            >
              ✕
            </button>
          </div>
          <p className="wc-intro">
            <b>A + B + C</b> means you need all of those items in one row.
            Separate rows are <b>OR</b>: any one row clears it. Armour is
            checked per slot, so mix and match freely. Alternatives count fully
            toward your rank; the <b>~</b> just means you got there another way.
          </p>
          <input
            ref={searchRef}
            className="wc-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search an item (e.g. noxious, torva)…"
            aria-label="Search items"
          />
          <div className="wc-chips">
            {ranks.map((rank) => {
              const active = selected.has(rank.name);
              return (
                <button
                  key={rank.name}
                  type="button"
                  className="wc-rank-chip"
                  aria-pressed={active}
                  onClick={() => toggleRank(rank.name)}
                  style={{
                    borderColor: rank.color,
                    background: active ? `${rank.color}33` : "transparent",
                    color: active ? rank.textColor : undefined,
                  }}
                >
                  {rank.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="wc-body" ref={bodyRef}>
          {groups.map((g) => (
            <section className="wc-group" key={g.name}>
              <h3
                className="wc-group-title"
                style={{
                  color: g.textColor,
                  borderBottomColor: `${g.color}44`,
                }}
              >
                {g.name}
              </h3>
              {g.entries.map((entry) => (
                <EntryCard key={entry.id} entry={entry} profile={profile} />
              ))}
              {g.checked.length > 0 && (
                <>
                  <div className="wc-subhead">How it's checked</div>
                  {g.checked.map((entry) => (
                    <CheckedCard
                      key={entry.id}
                      entry={entry}
                      profile={profile}
                    />
                  ))}
                </>
              )}
            </section>
          ))}

          {groups.length === 0 && (
            <div className="wc-empty">Nothing matches “{query.trim()}”.</div>
          )}
        </div>
      </aside>
    </>
  );
};

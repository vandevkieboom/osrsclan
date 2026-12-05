// Builds the "What counts?" panel (rankings page) straight from the rank
// checks in data/ranks-data.ts, so the list members read can never disagree
// with what rank-checker.ts actually accepts. Add an alternative to a check
// and it shows up here with no other change.
import type { ApiCheck, Item } from "../types/item";
import type { Rank } from "../types/rank";
import { checkRequirement } from "./rank-checker";
import type { RuneProfile } from "./runeprofile";

/** One thing a player can own: an item (any of `names` counts) or a quest. */
export type Chip = {
  label: string;
  icon: string | null;
  /** Collection-log names, any one of which counts as owning this chip. */
  names: string[];
  qty?: number;
  quest?: string;
  /** Owned when all of these combat achievement tasks are done. */
  tasks?: string[];
  /** Untrackable: only an admin's manual verification can confirm it. */
  manual?: boolean;
  /** A level requirement: owned when rank-checker passes this check. */
  check?: ApiCheck;
};

/** One way to meet a requirement: all of `items`, plus one of `oneOf`. */
export type Option = {
  items: Chip[];
  oneOf?: Chip[];
  /** Only `pick` of `items` are needed (a pool rather than a set). */
  pick?: number;
  /** An alternative that counts as a full pass (green), not "~". */
  fullPass?: boolean;
};

type EntryBase = {
  id: string;
  /** The tile's full name, as manual verifications are stored. */
  itemName: string;
  title: string;
  badge: string | null;
  img: string;
};

export type Entry = EntryBase &
  (
    | { kind: "simple"; main: Option[]; alternatives: Option[] }
    | { kind: "pool"; pool: Chip[]; needed: number }
    | {
        kind: "slots";
        slots: { label: string; options: Option[] }[];
        note: string;
        /** Oathplate: shards stand in for pieces you don't have. */
        shards?: boolean;
      }
  );

/** A tile checked by what's behind it (a quest, a level, the parts) rather
 * than the item its name says: "How it's checked" in the panel. */
export type CheckedEntry = EntryBase & {
  /** What is actually needed, as tags. Empty for hand-verified tiles. */
  needs: Option[];
  /** Extra explanation the tags can't carry. */
  note: string | null;
  /** Not readable from the collection log; a clan admin verifies it. */
  manual: boolean;
};

export type RankGroup = {
  name: string;
  color: string;
  textColor: string;
  entries: Entry[];
  checked: CheckedEntry[];
};

const SUFFIX = / \((uncharged|damaged|full)\)$/i;
// Collection-log names that are the same item as another name in a list.
const ALIASES: Record<string, string> = {
  "uncharged trident": "Trident of the seas",
};

export const displayName = (name: string) =>
  ALIASES[name.toLowerCase()] ?? name.replace(SUFFIX, "");

// Wiki image names are case-sensitive and capitalise proper nouns that the
// collection log doesn't. Checked against the wiki 2026-12-05; a missing
// icon just hides (onError in the panel), so this only needs the misses.
const WIKI_ICON_NAMES: Record<string, string> = {
  "trident of the seas": "Trident of the Seas",
  "eye of ayak": "Eye of Ayak",
  "scythe of vitur": "Scythe of Vitur",
  "eye of the duke": "Eye of the Duke",
  "helm of neitiznot": "Helm of Neitiznot",
  "radiant oathplate armour": "Radiant oathplate helm",
};

const wikiIcon = (label: string) => {
  const name =
    WIKI_ICON_NAMES[label.toLowerCase()] ??
    label.replace(/^(Blood|Blue) moon /, "$1 Moon ");
  return `https://oldschool.runescape.wiki/images/${encodeURIComponent(
    name.replace(/ /g, "_"),
  ).replace(/'/g, "%27")}_detail.png`;
};

const QUEST_ICON =
  "https://oldschool.runescape.wiki/images/Quest_point_icon.png";

const textChip = (label: string, icon: string | null = null): Chip => ({
  label,
  icon,
  names: [],
});

const skillIcon = (skill: string) =>
  `https://oldschool.runescape.wiki/images/${encodeURIComponent(skill)}_icon.png`;

/** One chip per distinct item, merging names that are the same item. */
const itemChips = (names: string[]): Chip[] => {
  const byLabel = new Map<string, Chip>();
  for (const name of names) {
    const label = displayName(name);
    const chip = byLabel.get(label);
    if (chip) chip.names.push(name);
    else byLabel.set(label, { label, icon: wikiIcon(label), names: [name] });
  }
  return [...byLabel.values()];
};

const optionKey = (o: Option) =>
  [
    o.pick ?? "",
    ...o.items.map((c) => `${c.label}x${c.qty ?? 1}`),
    "|",
    ...(o.oneOf ?? []).map((c) => c.label),
  ].join(",");

/** Drops rows that read the same (e.g. "Uncharged trident" and "Trident of
 * the seas (full)" listed as two alternatives), merging their names. */
const dedupeOptions = (options: Option[]): Option[] => {
  const byKey = new Map<string, Option>();
  for (const option of options) {
    const key = optionKey(option);
    const seen = byKey.get(key);
    if (!seen) {
      byKey.set(key, option);
      continue;
    }
    option.items.forEach((chip, i) => {
      for (const name of chip.names) {
        if (!seen.items[i].names.includes(name)) seen.items[i].names.push(name);
      }
    });
  }
  return [...byKey.values()];
};

/** Every distinct way to meet a check, each its own row in the panel. */
export const checkToOptions = (check: ApiCheck): Option[] => {
  switch (check.type) {
    case "collection-item":
      return itemChips(check.names).map((chip) => ({ items: [chip] }));
    case "collection-count":
      return [
        {
          items: itemChips(check.names),
          pick:
            check.required < check.names.length ? check.required : undefined,
        },
      ];
    case "collection-quantity":
      return [
        { items: [{ ...itemChips([check.name])[0], qty: check.required }] },
      ];
    case "quest":
      return [
        {
          items: [
            {
              label: check.item ?? `${check.name} (quest)`,
              icon: check.item ? wikiIcon(check.item) : QUEST_ICON,
              names: [],
              quest: check.name,
            },
          ],
        },
      ];
    case "collection-all-plus-any":
      return [{ items: itemChips(check.all), oneOf: itemChips(check.any) }];
    case "combat-achievement-task":
      return [
        {
          items: [
            {
              label:
                check.item ??
                `${check.names.join(" + ")} (combat achievements)`,
              icon: check.item ? wikiIcon(check.item) : null,
              names: [],
              tasks: check.names,
            },
          ],
        },
      ];
    case "manual":
      return [
        {
          items: [
            {
              label: check.name,
              icon: wikiIcon(check.name),
              names: [],
              manual: true,
            },
          ],
        },
      ];
    case "collection-any-group":
      return check.groups.map((group) => ({
        items: itemChips(group),
        pick: check.required < group.length ? check.required : undefined,
      }));
    case "collection-any-of":
      return dedupeOptions([
        ...checkToOptions(check.primary),
        ...check.alternatives.flatMap(checkToOptions),
      ]);
    case "skill-level":
      return [
        {
          items: [
            {
              ...textChip(
                `${check.required} ${check.skill}`,
                skillIcon(check.skill),
              ),
              check,
            },
          ],
        },
      ];
    case "total-level":
      return [
        {
          items: [
            {
              ...textChip(
                `${check.required} total level`,
                "https://oldschool.runescape.wiki/images/Stats_icon.png",
              ),
              check,
            },
          ],
        },
      ];
    case "collection-masori-f":
      return [
        { items: itemChips(["Masori mask", "Masori body", "Masori chaps"]) },
      ];
    default:
      return [];
  }
};

const MASORI_F_NOTE =
  "Plus enough Armadyl armour to fortify them: helmet = 1 plate, chainskirt = 3, chestplate = 4; 8 needed.";

const splitTitle = (name: string) => {
  const m = /^(\d+\/\d+)\s+(.*)$/.exec(name);
  return m ? { badge: m[1], title: m[2] } : { badge: null, title: name };
};

const nameSetKey = (names: string[]) =>
  names
    .map((n) => n.toLowerCase())
    .sort()
    .join("|");

/** "Oathplate helm" -> "Helm", "Virtus robe top" -> "Robe top". */
const slotLabelFrom = (name: string) => {
  const rest = displayName(name).split(" ").slice(1).join(" ") || name;
  return rest.charAt(0).toUpperCase() + rest.slice(1);
};

// Pools that appear as a "1/3 ..." ladder step on one rank and "3/3 ..." on
// another: the full step is still worth listing next to the partial ones.
const ladderPools = (ranks: Rank[]) => {
  const keys = new Set<string>();
  for (const rank of ranks) {
    for (const item of rank.items) {
      const c = item.apiCheck;
      if (c?.type === "collection-item" && c.names.length > 1) {
        keys.add(nameSetKey(c.names));
      }
      if (c?.type === "collection-count" && c.required < c.names.length) {
        keys.add(nameSetKey(c.names));
      }
    }
  }
  return keys;
};

/** The chips of options that are each exactly one item, or null. */
const singleChips = (options: Option[]): Chip[] | null =>
  options.every((o) => o.items.length === 1 && !o.oneOf && !o.pick)
    ? options.map((o) => o.items[0])
    : null;

const classify = (
  item: Item,
  id: string,
  ladders: Set<string>,
): { entry?: Entry; checked?: CheckedEntry } => {
  const c = item.apiCheck;
  const { badge, title } = splitTitle(item.name);
  const base = { id, itemName: item.name, title, badge, img: item.img };

  if (!c) {
    return { checked: { ...base, needs: [], note: null, manual: true } };
  }

  switch (c.type) {
    case "collection-any-of": {
      const main = checkToOptions(c.primary);
      const alternatives = dedupeOptions(
        c.alternatives.flatMap((alt) =>
          checkToOptions(alt).map((o) => ({
            ...o,
            fullPass: !!c.alternativesCountAsPass,
          })),
        ),
      );
      // Equal single-item options ("Blorva or Radiant"): a pick-one list,
      // not a main way with alternatives.
      const pool = singleChips([...main, ...alternatives]);
      if (c.alternativesCountAsPass && pool) {
        return { entry: { ...base, kind: "pool", pool, needed: 1 } };
      }
      return { entry: { ...base, kind: "simple", main, alternatives } };
    }
    case "collection-any-group": {
      const [main, ...alternatives] = checkToOptions(c);
      return {
        entry: {
          ...base,
          kind: "simple",
          main: main ? [main] : [],
          alternatives,
        },
      };
    }
    case "collection-all-checks":
      // Separate requirements that are all needed ("Blorva and Radiant"):
      // "need all of these" when each is one item, else one "A + B" row.
      // Per-slot sets (each slot an any-of) get slots.
      if (!c.checks.some((sub) => sub.type === "collection-any-of")) {
        const pool = singleChips(c.checks.flatMap(checkToOptions));
        if (pool && pool.length === c.checks.length) {
          return {
            entry: { ...base, kind: "pool", pool, needed: pool.length },
          };
        }
        return {
          entry: {
            ...base,
            kind: "simple",
            main: [
              {
                items: c.checks.flatMap(
                  (sub) => checkToOptions(sub)[0]?.items ?? [],
                ),
              },
            ],
            alternatives: [],
          },
        };
      }
      return {
        entry: {
          ...base,
          kind: "slots",
          note: "Every slot is required. Mix and match freely.",
          slots: c.checks.map((sub) => {
            const options = checkToOptions(sub);
            const label =
              (sub.type === "collection-any-of" && sub.label) ||
              options[0]?.items[0]?.label ||
              "Slot";
            return { label, options };
          }),
        },
      };
    case "collection-piece-types": {
      const total = c.pieceGroups.length;
      const shards = c.pieceGroups.some((g) =>
        g.some((n) => n.toLowerCase().startsWith("oathplate")),
      );
      return {
        entry: {
          ...base,
          kind: "slots",
          note:
            c.required < total
              ? `Any ${c.required} of the ${total} slots.`
              : `All ${total} slots are required.`,
          shards,
          slots: c.pieceGroups.map((group) => ({
            label: slotLabelFrom(group[0]),
            options: itemChips(group).map((chip) => ({ items: [chip] })),
          })),
        },
      };
    }
    case "collection-item":
      if (c.names.length > 1) {
        return {
          entry: { ...base, kind: "pool", pool: itemChips(c.names), needed: 1 },
        };
      }
      break;
    case "collection-count":
      if (c.required < c.names.length || ladders.has(nameSetKey(c.names))) {
        return {
          entry: {
            ...base,
            kind: "pool",
            pool: itemChips(c.names),
            needed: c.required,
          },
        };
      }
      break;
  }

  // Not an alternative: list it only if the tile's name hides what's checked.
  // "2/4 Zenyte shards" already says what it checks.
  if (c.type === "collection-quantity") return {};
  const needs = checkToOptions(c);
  if (needs.length === 0) return {};
  const lowerTitle = title.toLowerCase();
  if (
    c.type === "collection-item" &&
    c.names.some((n) => displayName(n).toLowerCase() === lowerTitle)
  ) {
    return {};
  }
  if (c.type === "collection-count") {
    // "3/3 Torva armour" -> Torva pieces: the name already says it.
    const setWord = lowerTitle.split(" ")[0];
    if (c.names.every((n) => n.toLowerCase().startsWith(setWord))) return {};
  }
  return {
    checked: {
      ...base,
      needs,
      note: c.type === "collection-masori-f" ? MASORI_F_NOTE : null,
      manual: false,
    },
  };
};

/**
 * Items no profile data can show (Radiant oathplate armour) get a "How it's
 * checked" card saying a clan admin verifies them.
 */
const adminOnlyCards = (entry: Entry, tileName: string): CheckedEntry[] => {
  const options: Option[] =
    entry.kind === "simple"
      ? [...entry.main, ...entry.alternatives]
      : entry.kind === "pool"
        ? entry.pool.map((c) => ({ items: [c] }))
        : entry.slots.flatMap((s) => s.options);
  return options
    .flatMap((o) => [...o.items, ...(o.oneOf ?? [])])
    .filter((c) => c.manual)
    .map((c, n) => ({
      id: `${entry.id}-admin-${n}`,
      // An admin verifies the tile, so the tile's verification is what shows
      // "Verified by admin" on this card.
      itemName: tileName,
      title: c.label,
      badge: null,
      img: c.icon ?? entry.img,
      needs: [],
      note: null,
      manual: true,
    }));
};

export const buildWhatCounts = (ranks: Rank[]) => {
  const ladders = ladderPools(ranks);
  const groups: RankGroup[] = ranks.map((rank, rankIndex) => {
    const entries: Entry[] = [];
    const checked: CheckedEntry[] = [];
    rank.items.forEach((item, itemIndex) => {
      const { entry, checked: how } = classify(
        item,
        `${rankIndex}-${itemIndex}`,
        ladders,
      );
      if (entry) {
        entries.push(entry);
        for (const card of adminOnlyCards(entry, item.name)) {
          if (!checked.some((c) => c.title === card.title)) checked.push(card);
        }
      }
      if (how) checked.push(how);
    });
    return {
      name: rank.name,
      color: rank.color,
      textColor: rank.textColor,
      entries,
      checked,
    };
  });
  return groups;
};

const optionText = (o: Option) =>
  [...o.items, ...(o.oneOf ?? [])].flatMap((c) => [
    c.label,
    ...c.names,
    ...(c.tasks ?? []),
    c.quest ?? "",
  ]);

/** Everything a search should match for an entry: its name and every item. */
export const entrySearchText = (e: Entry) => {
  const parts: string[] = [e.title];
  if (e.kind === "simple") {
    [...e.main, ...e.alternatives].forEach((o) => parts.push(...optionText(o)));
  } else if (e.kind === "pool") {
    e.pool.forEach((c) => parts.push(c.label, ...c.names));
  } else {
    e.slots.forEach((s) =>
      s.options.forEach((o) => parts.push(...optionText(o))),
    );
  }
  return parts.join(" ").toLowerCase();
};

export const checkedSearchText = (e: CheckedEntry) =>
  [
    e.title,
    ...e.needs.flatMap(optionText),
    e.note ?? "",
    e.manual ? "admin" : "",
  ]
    .join(" ")
    .toLowerCase();

/** Whether the loaded player owns a chip (enough of it, for quantities). */
export const ownsChip = (profile: RuneProfile | null, chip: Chip) => {
  if (!profile || chip.manual) return false;
  if (chip.check) return checkRequirement(chip.check, profile) === "pass";
  if (chip.tasks) {
    return chip.tasks.every((t) => profile.caTaskSet.has(t.toLowerCase()));
  }
  if (chip.quest) {
    const quest = profile.quests.find(
      (q) => q.name.toLowerCase() === chip.quest!.toLowerCase(),
    );
    return quest?.state === "finished";
  }
  return chip.names.some(
    (n) => (profile.itemMap.get(n.toLowerCase()) ?? 0) >= (chip.qty ?? 1),
  );
};

/** Ids ("rankIndex-itemIndex") of the tiles that have an entry in the panel. */
export const whatCountsEntryIds = (ranks: Rank[]) =>
  new Set(
    buildWhatCounts(ranks).flatMap((g) => [
      ...g.entries.map((e) => e.id),
      ...g.checked.map((e) => e.id),
    ]),
  );

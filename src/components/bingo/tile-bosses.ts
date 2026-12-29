import type { DropData } from "../../data/drop-sources";
import type { PlayerHours } from "../../services/wom";
import { getWomMetricIcon, METRIC_GROUPS } from "../../services/wom";

/** Loaded only where it's needed, it's too big for every visit. */
export async function loadDropData(): Promise<DropData> {
  return (await import("../../data/drop-sources")).default;
}

/** Hiscores bosses, with a raid's harder mode under the raid itself. */
const HARDER_MODE = /_(challenge_mode|expert|hard_mode)$/;
const ALL_BOSSES = METRIC_GROUPS.flatMap((g) => g.metrics).filter(
  (m) => m.dataType === "boss",
);
const BOSSES = ALL_BOSSES.filter((m) => !HARDER_MODE.test(m.value));

function bossKey(name: string): string {
  return name
    .toLowerCase()
    .replaceAll("'", "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .replace(/^the_/, "");
}

/** RuneLite's names that the hiscores have another name for. */
const OTHER_NAMES: Record<string, string[]> = {
  barrows: ["barrows_chests"],
  lunar_chest: ["lunar_chests"],
  fortis_colosseum: ["sol_heredit"],
  dusk: ["grotesque_guardians"],
  unsired: ["abyssal_sire"],
  reward_cart_wintertodt: ["wintertodt"],
  reward_pool_tempoross: ["tempoross"],
  casket_tempoross: ["tempoross"],
  crystalline_hunllef: ["the_gauntlet"],
  corrupted_hunllef: ["the_corrupted_gauntlet"],
  branda_the_fire_queen: ["the_royal_titans"],
  eldric_the_ice_king: ["the_royal_titans"],
  // The hiscores only count whole raids, not the bosses inside.
  tekton: ["chambers_of_xeric"],
  verzik_vitur: ["theatre_of_blood"],
};
const METRICS_BY_NAME = new Map<string, string[]>([
  ...BOSSES.flatMap((b): [string, string[]][] => [
    [bossKey(b.value), [b.value]],
    [bossKey(b.label), [b.value]],
  ]),
  ...Object.entries(OTHER_NAMES),
]);

/** The hiscores bosses behind a name; none for, say, a lizardman shaman. */
export function metricsForSource(name: string): string[] {
  return METRICS_BY_NAME.get(bossKey(name)) ?? [];
}

const ALL_METRICS = new Set(ALL_BOSSES.map((b) => b.value));
/** False for a boss that's too new for this site. */
export const isKnownBoss = (metric: string) => ALL_METRICS.has(metric);

const LABELS = new Map(BOSSES.map((b) => [b.value, b.label]));

/** What the hiscores call it, so "royal titans" finds Branda and Eldric. */
export function hiscoresNames(name: string): string[] {
  return metricsForSource(name).map((m) => LABELS.get(m) ?? m);
}

/** The hiscores icon of a boss, or the Wiki's picture of anything else. */
export function sourceIconUrl(name: string, data: DropData | null): string | null {
  const [metric] = metricsForSource(name);
  if (metric) return getWomMetricIcon(metric);
  const file = data?.pictures[data.sources.indexOf(name)];
  if (!file) return null;
  const path = file.startsWith("40px-")
    ? `thumb/${encodeURIComponent(file.slice(5))}/${encodeURIComponent(file)}`
    : encodeURIComponent(file);
  return `https://oldschool.runescape.wiki/images/${path}`;
}

/** What drops these items, whatever drops the most of them first. */
export function sourcesForItems(itemIds: number[], data: DropData): string[] {
  const count = new Map<number, number>();
  for (const source of itemIds.flatMap((id) => data.items[id] ?? [])) {
    count.set(source, (count.get(source) ?? 0) + 1);
  }
  return [...count]
    .sort((a, b) => b[1] - a[1])
    .map(([source]) => data.sources[source]);
}

/**
 * The bosses a tile's items come from. An item more than one of them drops
 * goes to the boss that drops the most of this tile's items, so the onyx on a
 * Zulrah tile doesn't bring in Skotizo.
 */
function bossesForItems(itemIds: number[], data: DropData): string[] {
  const perItem = itemIds.map((id) => [
    ...new Set(
      (data.items[id] ?? []).flatMap((s) => metricsForSource(data.sources[s])),
    ),
  ]);
  const itemCount = new Map<string, number>();
  for (const boss of perItem.flat()) {
    itemCount.set(boss, (itemCount.get(boss) ?? 0) + 1);
  }
  const found = new Set<string>();
  for (const bosses of perItem) {
    const most = Math.max(...bosses.map((b) => itemCount.get(b) ?? 0));
    for (const boss of bosses) {
      if (itemCount.get(boss) === most) found.add(boss);
    }
  }
  return [...found];
}

interface BoardTileGoal {
  goalKind: "item" | "xp" | "kc";
  goalKey: string;
  itemIds: number[];
  onlyFrom: string[];
}

/** Every boss that counts for something on this board. */
function bossesOnBoard(tiles: BoardTileGoal[], data: DropData): Set<string> {
  const bosses = tiles.flatMap((tile) => {
    if (tile.goalKind === "kc") {
      // A harder mode's kills are counted under the raid itself.
      const metric = tile.goalKey.trim().toLowerCase().replace(HARDER_MODE, "");
      return [metric, ...metricsForSource(tile.goalKey)];
    }
    if (tile.goalKind === "xp") return [];
    return tile.onlyFrom.length > 0
      ? tile.onlyFrom.flatMap(metricsForSource)
      : bossesForItems(tile.itemIds, data);
  });
  return new Set(bosses);
}

/** Leaves out the time spent on bosses that aren't on the board. */
export function hoursOnBoard(
  players: PlayerHours[],
  tiles: BoardTileGoal[],
  data: DropData,
): PlayerHours[] {
  const onBoard = bossesOnBoard(tiles, data);
  return players
    .map((player) => {
      const bosses = player.bosses.filter((b) =>
        onBoard.has(b.metric.replace(HARDER_MODE, "")),
      );
      return {
        ...player,
        bosses,
        hours: bosses.reduce((sum, b) => sum + b.hours, 0),
      };
    })
    .filter((player) => player.hours > 0)
    .sort((a, b) => b.hours - a.hours);
}

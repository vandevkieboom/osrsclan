import type { DropData } from "../../data/drop-sources";
import {
  NO_FIXED_CHANCE,
  NO_KNOWN_RATE,
  NORMAL_RUN,
  OFTEN_IN_GROUPS,
  PER_ITEM,
  PER_KILL,
} from "../../data/luck-rates";
import { metricsForSource } from "./tile-bosses";

export interface LuckTile {
  goalKind: "item" | "xp" | "kc";
  itemIds: number[];
  onlyFrom: string[];
}

export interface LuckRate {
  metric: string;
  itemId: number;
  chance: number;
}

export interface TileLuck {
  /** Everything with a chance and kills to go with it. */
  rates: LuckRate[];
  /** Has a rate that depends on the team or how the run went. */
  isEstimate: boolean;
  /** Should have had a rate: somebody has to look at these. */
  missing: string[];
}

const CLUE = /^Clue Scroll \((\w+)\)$/;
export const isClue = (metric: string) => metric.startsWith("clue_scrolls_");

function countedMetrics(source: string): string[] {
  if (NO_FIXED_CHANCE.has(source)) return [];
  if (NORMAL_RUN[source]) return Object.keys(NORMAL_RUN[source]);
  const clue = CLUE.exec(source);
  return clue ? [`clue_scrolls_${clue[1].toLowerCase()}`] : metricsForSource(source);
}

/** What drops each item. Without "Only from", an item more than one of them
 * drops goes to what drops the most of the tile's items, like the hours. */
function sourcesPerItem(tile: LuckTile, data: DropData): string[][] {
  const known = tile.itemIds.map((id) =>
    (data.items[id] ?? []).map((s) => data.sources[s]),
  );
  if (tile.onlyFrom.length > 0) {
    return known.map((sources) => {
      const allowed = sources.filter((s) => tile.onlyFrom.includes(s));
      // Not in the list of drops, so it could be from any of them.
      return allowed.length > 0 ? allowed : tile.onlyFrom;
    });
  }
  const count = new Map<string, number>();
  for (const s of known.flat()) count.set(s, (count.get(s) ?? 0) + 1);
  return known.map((sources) => {
    const most = Math.max(...sources.map((s) => count.get(s) ?? 0));
    return sources.filter((s) => count.get(s) === most);
  });
}

export function tileLuck(tile: LuckTile, data: DropData): TileLuck {
  const result: TileLuck = {
    rates: [],
    isEstimate: false,
    missing: [],
  };
  if (tile.goalKind !== "item") return result;

  const missing = new Set<string>();
  const perItem = sourcesPerItem(tile, data);
  tile.itemIds.forEach((itemId, i) => {
    if (NO_KNOWN_RATE.has(itemId)) return;
    // Fished, for example: known, but nobody counts that.
    if (perItem[i].length === 0 && !data.otherRates[itemId]) {
      missing.add(`item ${itemId}`);
    }
    for (const source of perItem[i]) {
      const place = (data.items[itemId] ?? []).indexOf(
        data.sources.indexOf(source),
      );
      const oneIn = data.rates[itemId]?.[place] ?? 0;
      const metrics = countedMetrics(source);
      if (metrics.length === 0) continue;
      if (oneIn === 0) missing.add(source);
      else {
        result.isEstimate ||=
          source in NORMAL_RUN || OFTEN_IN_GROUPS.has(source);
        result.rates.push(
          ...metrics.map((metric) => ({
            metric,
            itemId,
            chance:
              ((PER_KILL.get(source) ?? 1) *
                (PER_ITEM.get(itemId) ?? 1) *
                (NORMAL_RUN[source]?.[metric] ?? 1)) /
              oneIn,
          })),
        );
      }
    }
  });
  return { ...result, missing: [...missing] };
}

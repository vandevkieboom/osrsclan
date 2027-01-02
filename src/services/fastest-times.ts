import {
  TEAM_SIZES,
  TIMED_BOSSES,
  getTimedBossKey,
  type TimedBoss,
} from "../data/boss-times.js";
import type { FullAccountResponse } from "./runeprofile.js";

/** One player's best times in seconds, by boss key ("zulrah", "theatre_of_blood/3"). */
export type PlayerTimes = Record<string, number>;

export interface TimePlace {
  seconds: number;
  /** More than one when they share the time, like a raid team does. */
  names: string[];
}

/** The best three times by boss key. */
export type FastestTimes = Record<string, TimePlace[]>;

const PLACES = 3;
/** Under this share of the clan's middle time it can't have been a real kill. */
const IMPOSSIBLE_BELOW = 0.4;

export function getTimesKey(boss: TimedBoss, teamSize?: string): string {
  const key = getTimedBossKey(boss);
  return teamSize ? `${key}/${teamSize}` : key;
}

export function readPlayerTimes({
  personalBests = [],
  personalBestTables = [],
}: Pick<
  FullAccountResponse,
  "personalBests" | "personalBestTables"
>): PlayerTimes {
  const times: PlayerTimes = {};
  for (const boss of TIMED_BOSSES) {
    const single = personalBests.find(
      (best) => best.page === boss.page && best.label === boss.label,
    );
    if (single && single.seconds > 0) {
      times[getTimesKey(boss)] = single.seconds;
    }
    if (boss.group !== "Raids") continue;
    const table = personalBestTables.find((t) => t.page === boss.page);
    if (!table) continue;
    // A raid without modes has one column, whatever it's called.
    const column =
      boss.label === "Personal Best" ? 0 : table.columns.indexOf(boss.label);
    for (const row of table.rows) {
      const seconds = row.seconds[column];
      if (seconds && seconds > 0 && TEAM_SIZES.includes(row.label)) {
        times[getTimesKey(boss, row.label)] = seconds;
      }
    }
  }
  return times;
}

export function findFastestTimes(
  players: { name: string; times: PlayerTimes }[],
): FastestTimes {
  const byKey = new Map<string, { name: string; seconds: number }[]>();
  for (const { name, times } of players) {
    for (const [key, seconds] of Object.entries(times)) {
      const all = byKey.get(key) ?? [];
      all.push({ name, seconds });
      byKey.set(key, all);
    }
  }

  const fastest: FastestTimes = {};
  for (const [key, all] of byKey) {
    all.sort((a, b) => a.seconds - b.seconds || a.name.localeCompare(b.name));
    const lowest = all[Math.floor(all.length / 2)].seconds * IMPOSSIBLE_BELOW;
    const places: TimePlace[] = [];
    for (const { name, seconds } of all) {
      if (seconds < lowest) continue;
      // Shown in whole seconds, so that's also what decides a tie.
      const shown = Math.floor(seconds);
      const last = places.at(-1);
      if (last?.seconds === shown) last.names.push(name);
      else if (places.length < PLACES) {
        places.push({ seconds: shown, names: [name] });
      } else break;
    }
    fastest[key] = places;
  }
  return fastest;
}

export async function fetchFastestTimes(): Promise<FastestTimes> {
  const res = await fetch("/api/runeprofile-proxy?resource=fastest-times");
  if (!res.ok) throw new Error(`Failed to load clan records (${res.status})`);
  const data = (await res.json()) as { times: FastestTimes };
  return data.times;
}

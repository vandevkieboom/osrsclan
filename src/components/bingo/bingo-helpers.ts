import { METRIC_GROUPS } from "../../services/wom";

const BOSS_NAMES = new Map(
  METRIC_GROUPS.flatMap((g) => g.metrics.map((m) => [m.value, m.label])),
);

/** What the hiscores call a boss, from Wise Old Man's name for it. */
export function bossName(metric: string): string {
  return BOSS_NAMES.get(metric) ?? metric;
}

export function initialsOf(name: string): string {
  return name.charAt(0).toUpperCase();
}

/** "The Good Men's", but "The Spooners'". */
export function possessive(name: string): string {
  return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}

/** For comparing names: OSRS treats spaces, underscores and hyphens as the same
 * character. Same rule as rsnKey in api/_lib/discord.ts. */
export function rsnKey(name: string): string {
  return name.replace(/[-_\s]+/g, " ").trim().toLowerCase();
}

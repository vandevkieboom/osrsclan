import {
  getWomMetricIcon,
  METRIC_GROUPS,
  type MetricOption,
  type WomHiscoresEntry,
} from "../../services/wom";

const IRONMAN_ICON =
  "https://oldschool.runescape.wiki/images/Ironman_chat_badge.png";
const HARDCORE_ICON =
  "https://oldschool.runescape.wiki/images/Hardcore_ironman_chat_badge.png";
const ULTIMATE_ICON =
  "https://oldschool.runescape.wiki/images/Ultimate_ironman_chat_badge.png";
const GIM_ICON =
  "https://oldschool.runescape.wiki/images/Group_ironman_chat_badge.png";

export function getTypeIcon(type: string): string | null {
  if (type === "ironman") return IRONMAN_ICON;
  if (type === "hardcore") return HARDCORE_ICON;
  if (type === "ultimate") return ULTIMATE_ICON;
  if (type === "regular") return GIM_ICON;
  return null;
}

/** A dash for nothing: zero, or not on the official hiscores. */
export function formatNumber(n: number | undefined): string {
  return n === undefined || n <= 0 ? "—" : Math.round(n).toLocaleString();
}

export function formatGain(n: number): string {
  return Math.round(n) > 0 ? `+${formatNumber(n)}` : "—";
}

export function getTrophyIcon(clanRank: number): string | null {
  if (clanRank === 1) return "/trophy.png";
  if (clanRank === 2) return "/trophy-silver.png";
  if (clanRank === 3) return "/trophy-bronze.png";
  return null;
}

export function getMetricOption(value: string): MetricOption | undefined {
  for (const group of METRIC_GROUPS) {
    const found = group.metrics.find((m) => m.value === value);
    if (found) return found;
  }
  return undefined;
}

// The full names are too long for the menus.
const SHORT_NAMES: Record<string, string> = {
  theatre_of_blood_hard_mode: "ToB Hard Mode",
  tombs_of_amascut_expert: "ToA Expert Mode",
  ehp: "EHP",
  ehb: "EHB",
};

export function getMetricName(metric: string): string {
  return SHORT_NAMES[metric] ?? getMetricOption(metric)?.label ?? metric;
}

export function getMetricIcon(metric: string): string {
  return getRowIcon(metric, getMetricOption(metric)?.dataType ?? "skill");
}

// OSRS wiki icon filenames that don't follow the `${Metric}_icon.png`
// convention — every other skill is that pattern, capitalized.
const SKILL_ICON_URL_OVERRIDES: Record<string, string> = {
  overall: "https://oldschool.runescape.wiki/images/Stats_icon.png",
  runecrafting: "https://oldschool.runescape.wiki/images/Runecraft_icon.png",
};

export function getSkillIconUrl(metric: string): string {
  if (SKILL_ICON_URL_OVERRIDES[metric]) return SKILL_ICON_URL_OVERRIDES[metric];
  const name = metric.charAt(0).toUpperCase() + metric.slice(1);
  return `https://oldschool.runescape.wiki/images/${name}_icon.png`;
}

export function getRowIcon(metric: string, dataType: string): string {
  return dataType === "skill"
    ? getSkillIconUrl(metric)
    : getWomMetricIcon(metric);
}

/** What the members are ranked by. */
export function getMetricValue({ data }: WomHiscoresEntry): number {
  return data.experience ?? data.kills ?? data.score ?? data.value ?? 0;
}

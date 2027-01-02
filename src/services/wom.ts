const CACHE_TTL_MS = 5 * 60 * 1000;

interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const entry = cache.get(key) as CacheEntry<T> | undefined;
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function setCached<T>(key: string, data: T): void {
  cache.set(key, { data, fetchedAt: Date.now() });
}

export interface WomHiscoresEntry {
  player: {
    username: string;
    displayName: string;
    type: "ironman" | "ultimate" | "hardcore" | "regular" | string;
    exp: number;
    ehp: number;
    ehb: number;
  };
  data: {
    type: "skill" | "boss" | "activity" | "computed";
    rank: number;
    level?: number;
    experience?: number;
    kills?: number;
    score?: number;
    value?: number;
  };
}

export interface MetricOption {
  value: string;
  label: string;
  dataType: "skill" | "boss" | "activity" | "computed";
}

export interface MetricGroup {
  groupLabel: string;
  metrics: MetricOption[];
}

export interface WomBulkGainedEntry {
  player: {
    username: string;
    displayName: string;
    registeredAt: string | null;
    updatedAt: string | null;
    lastChangedAt: string | null;
  };
  startDate: string;
  endDate: string;
  data: Array<{ metric: string; gained: number; start: number; end: number }>;
}

interface WomBulkMetricStat {
  metric: string;
  rank: number;
  level?: number;
  experience?: number;
  kills?: number;
  score?: number;
  value?: number;
}

export interface WomBulkHiscoresEntry {
  player: WomHiscoresEntry["player"];
  data: {
    data: {
      skills: Record<string, WomBulkMetricStat>;
      bosses: Record<string, WomBulkMetricStat>;
      activities: Record<string, WomBulkMetricStat>;
      computed: Record<string, WomBulkMetricStat>;
    };
  } | null;
}

export function getWomMetricIcon(metric: string): string {
  return `https://cdn.jsdelivr.net/gh/wise-old-man/wise-old-man@master/app/public/img/metrics/${metric}.png`;
}

export const METRIC_GROUPS: MetricGroup[] = [
  {
    groupLabel: "Overall",
    metrics: [
      {
        value: "overall",
        label: "Overall",
        dataType: "skill",
      },
    ],
  },
  {
    groupLabel: "Skills",
    metrics: [
      {
        value: "attack",
        label: "Attack",
        dataType: "skill",
      },
      {
        value: "defence",
        label: "Defence",
        dataType: "skill",
      },
      {
        value: "strength",
        label: "Strength",
        dataType: "skill",
      },
      {
        value: "hitpoints",
        label: "Hitpoints",
        dataType: "skill",
      },
      {
        value: "ranged",
        label: "Ranged",
        dataType: "skill",
      },
      {
        value: "prayer",
        label: "Prayer",
        dataType: "skill",
      },
      {
        value: "magic",
        label: "Magic",
        dataType: "skill",
      },
      {
        value: "cooking",
        label: "Cooking",
        dataType: "skill",
      },
      {
        value: "woodcutting",
        label: "Woodcutting",
        dataType: "skill",
      },
      {
        value: "fletching",
        label: "Fletching",
        dataType: "skill",
      },
      {
        value: "fishing",
        label: "Fishing",
        dataType: "skill",
      },
      {
        value: "firemaking",
        label: "Firemaking",
        dataType: "skill",
      },
      {
        value: "crafting",
        label: "Crafting",
        dataType: "skill",
      },
      {
        value: "smithing",
        label: "Smithing",
        dataType: "skill",
      },
      {
        value: "mining",
        label: "Mining",
        dataType: "skill",
      },
      {
        value: "herblore",
        label: "Herblore",
        dataType: "skill",
      },
      {
        value: "agility",
        label: "Agility",
        dataType: "skill",
      },
      {
        value: "thieving",
        label: "Thieving",
        dataType: "skill",
      },
      {
        value: "slayer",
        label: "Slayer",
        dataType: "skill",
      },
      {
        value: "farming",
        label: "Farming",
        dataType: "skill",
      },
      {
        value: "runecrafting",
        label: "Runecrafting",
        dataType: "skill",
      },
      {
        value: "hunter",
        label: "Hunter",
        dataType: "skill",
      },
      {
        value: "construction",
        label: "Construction",
        dataType: "skill",
      },
      {
        value: "sailing",
        label: "Sailing",
        dataType: "skill",
      },
    ],
  },
  {
    groupLabel: "Bosses",
    metrics: [
      {
        value: "abyssal_sire",
        label: "Abyssal Sire",
        dataType: "boss",
      },
      {
        value: "alchemical_hydra",
        label: "Alchemical Hydra",
        dataType: "boss",
      },
      {
        value: "amoxliatl",
        label: "Amoxliatl",
        dataType: "boss",
      },
      {
        value: "araxxor",
        label: "Araxxor",
        dataType: "boss",
      },
      {
        value: "artio",
        label: "Artio",
        dataType: "boss",
      },
      {
        value: "barrows_chests",
        label: "Barrows Chests",
        dataType: "boss",
      },
      {
        value: "bryophyta",
        label: "Bryophyta",
        dataType: "boss",
      },
      {
        value: "brutus",
        label: "Brutus",
        dataType: "boss",
      },
      {
        value: "callisto",
        label: "Callisto",
        dataType: "boss",
      },
      {
        value: "calvarion",
        label: "Calvar'ion",
        dataType: "boss",
      },
      {
        value: "cerberus",
        label: "Cerberus",
        dataType: "boss",
      },
      {
        value: "chambers_of_xeric",
        label: "Chambers of Xeric",
        dataType: "boss",
      },
      {
        value: "chambers_of_xeric_challenge_mode",
        label: "CoX Challenge Mode",
        dataType: "boss",
      },
      {
        value: "chaos_elemental",
        label: "Chaos Elemental",
        dataType: "boss",
      },
      {
        value: "chaos_fanatic",
        label: "Chaos Fanatic",
        dataType: "boss",
      },
      {
        value: "commander_zilyana",
        label: "Commander Zilyana",
        dataType: "boss",
      },
      {
        value: "corporeal_beast",
        label: "Corporeal Beast",
        dataType: "boss",
      },
      {
        value: "crazy_archaeologist",
        label: "Crazy Archaeologist",
        dataType: "boss",
      },
      {
        value: "dagannoth_prime",
        label: "Dagannoth Prime",
        dataType: "boss",
      },
      {
        value: "dagannoth_rex",
        label: "Dagannoth Rex",
        dataType: "boss",
      },
      {
        value: "dagannoth_supreme",
        label: "Dagannoth Supreme",
        dataType: "boss",
      },
      {
        value: "deranged_archaeologist",
        label: "Deranged Archaeologist",
        dataType: "boss",
      },
      {
        value: "doom_of_mokhaiotl",
        label: "Doom of Mokhaiotl",
        dataType: "boss",
      },
      {
        value: "duke_sucellus",
        label: "Duke Sucellus",
        dataType: "boss",
      },
      {
        value: "general_graardor",
        label: "General Graardor",
        dataType: "boss",
      },
      {
        value: "giant_mole",
        label: "Giant Mole",
        dataType: "boss",
      },
      {
        value: "grotesque_guardians",
        label: "Grotesque Guardians",
        dataType: "boss",
      },
      {
        value: "hespori",
        label: "Hespori",
        dataType: "boss",
      },
      {
        value: "the_hueycoatl",
        label: "Hueycoatl",
        dataType: "boss",
      },
      {
        value: "kalphite_queen",
        label: "Kalphite Queen",
        dataType: "boss",
      },
      {
        value: "king_black_dragon",
        label: "King Black Dragon",
        dataType: "boss",
      },
      {
        value: "kraken",
        label: "Kraken",
        dataType: "boss",
      },
      {
        value: "kreearra",
        label: "Kree'arra",
        dataType: "boss",
      },
      {
        value: "kril_tsutsaroth",
        label: "K'ril Tsutsaroth",
        dataType: "boss",
      },
      {
        value: "lunar_chests",
        label: "Lunar Chests",
        dataType: "boss",
      },
      {
        value: "mad_angel",
        label: "Mad Angel",
        dataType: "boss",
      },
      {
        value: "maggot_king",
        label: "Maggot King",
        dataType: "boss",
      },
      {
        value: "mimic",
        label: "Mimic",
        dataType: "boss",
      },
      {
        value: "nex",
        label: "Nex",
        dataType: "boss",
      },
      {
        value: "nightmare",
        label: "Nightmare",
        dataType: "boss",
      },
      {
        value: "phosanis_nightmare",
        label: "Phosani's Nightmare",
        dataType: "boss",
      },
      {
        value: "obor",
        label: "Obor",
        dataType: "boss",
      },
      {
        value: "phantom_muspah",
        label: "Phantom Muspah",
        dataType: "boss",
      },
      {
        value: "sarachnis",
        label: "Sarachnis",
        dataType: "boss",
      },
      {
        value: "scorpia",
        label: "Scorpia",
        dataType: "boss",
      },
      {
        value: "scurrius",
        label: "Scurrius",
        dataType: "boss",
      },
      {
        value: "shellbane_gryphon",
        label: "Shellbane Gryphon",
        dataType: "boss",
      },
      {
        value: "skotizo",
        label: "Skotizo",
        dataType: "boss",
      },
      {
        value: "sol_heredit",
        label: "Sol Heredit",
        dataType: "boss",
      },
      {
        value: "spindel",
        label: "Spindel",
        dataType: "boss",
      },
      {
        value: "tempoross",
        label: "Tempoross",
        dataType: "boss",
      },
      {
        value: "the_gauntlet",
        label: "The Gauntlet",
        dataType: "boss",
      },
      {
        value: "the_corrupted_gauntlet",
        label: "The Corrupted Gauntlet",
        dataType: "boss",
      },
      {
        value: "the_fractured_archive",
        label: "The Fractured Archive",
        dataType: "boss",
      },
      {
        value: "the_leviathan",
        label: "The Leviathan",
        dataType: "boss",
      },
      {
        value: "the_royal_titans",
        label: "The Royal Titans",
        dataType: "boss",
      },
      {
        value: "the_whisperer",
        label: "The Whisperer",
        dataType: "boss",
      },
      {
        value: "theatre_of_blood",
        label: "Theatre of Blood",
        dataType: "boss",
      },
      {
        value: "theatre_of_blood_hard_mode",
        label: "Theatre of Blood (HM)",
        dataType: "boss",
      },
      {
        value: "thermonuclear_smoke_devil",
        label: "Thermonuclear Smoke Devil",
        dataType: "boss",
      },
      {
        value: "tombs_of_amascut",
        label: "Tombs of Amascut",
        dataType: "boss",
      },
      {
        value: "tombs_of_amascut_expert",
        label: "Tombs of Amascut (Expert)",
        dataType: "boss",
      },
      {
        value: "tzkal_zuk",
        label: "TzKal-Zuk",
        dataType: "boss",
      },
      {
        value: "tztok_jad",
        label: "TzTok-Jad",
        dataType: "boss",
      },
      {
        value: "vardorvis",
        label: "Vardorvis",
        dataType: "boss",
      },
      {
        value: "venenatis",
        label: "Venenatis",
        dataType: "boss",
      },
      {
        value: "vetion",
        label: "Vet'ion",
        dataType: "boss",
      },
      {
        value: "vorkath",
        label: "Vorkath",
        dataType: "boss",
      },
      {
        value: "wintertodt",
        label: "Wintertodt",
        dataType: "boss",
      },
      {
        value: "yama",
        label: "Yama",
        dataType: "boss",
      },
      {
        value: "zalcano",
        label: "Zalcano",
        dataType: "boss",
      },
      {
        value: "zulrah",
        label: "Zulrah",
        dataType: "boss",
      },
    ],
  },
  {
    groupLabel: "Clue Scrolls",
    metrics: [
      {
        value: "clue_scrolls_all",
        label: "All Clues",
        dataType: "activity",
      },
      {
        value: "clue_scrolls_beginner",
        label: "Beginner Clues",
        dataType: "activity",
      },
      {
        value: "clue_scrolls_easy",
        label: "Easy Clues",
        dataType: "activity",
      },
      {
        value: "clue_scrolls_medium",
        label: "Medium Clues",
        dataType: "activity",
      },
      {
        value: "clue_scrolls_hard",
        label: "Hard Clues",
        dataType: "activity",
      },
      {
        value: "clue_scrolls_elite",
        label: "Elite Clues",
        dataType: "activity",
      },
      {
        value: "clue_scrolls_master",
        label: "Master Clues",
        dataType: "activity",
      },
    ],
  },
  {
    groupLabel: "Activities",
    metrics: [
      {
        value: "collections_logged",
        label: "Collection Log",
        dataType: "activity",
      },
      {
        value: "colosseum_glory",
        label: "Colosseum Glory",
        dataType: "activity",
      },
      {
        value: "guardians_of_the_rift",
        label: "Guardians of the Rift",
        dataType: "activity",
      },
      {
        value: "last_man_standing",
        label: "Last Man Standing",
        dataType: "activity",
      },
      {
        value: "pvp_arena",
        label: "PvP Arena",
        dataType: "activity",
      },
      {
        value: "soul_wars_zeal",
        label: "Soul Wars Zeal",
        dataType: "activity",
      },
    ],
  },
  {
    groupLabel: "Computed",
    metrics: [
      {
        value: "ehp",
        label: "EHP (Efficient Hours Played)",
        dataType: "computed",
      },
      {
        value: "ehb",
        label: "EHB (Efficient Hours Bossing)",
        dataType: "computed",
      },
    ],
  },
];

export async function fetchGroupBulkGained(
  period: "week" | "month",
): Promise<WomBulkGainedEntry[]> {
  const key = `bulk-gained:${period}`;
  const cached = getCached<WomBulkGainedEntry[]>(key);
  if (cached) return cached;

  const res = await fetch(`/api/wom-proxy?type=bulk-gained&period=${period}`);

  if (res.status === 429) {
    throw new Error("Rate limit hit — wait a moment and try again.");
  }
  if (!res.ok) {
    throw new Error(`Failed to load gained data (${res.status}).`);
  }

  const data = (await res.json()) as WomBulkGainedEntry[];
  setCached(key, data);
  return data;
}

export interface BossHours {
  metric: string;
  /** The kill count at the start of the bingo; -1 when WOM had none. */
  start: number;
  kills: number;
  hours: number;
}

export interface PlayerHours {
  name: string;
  hours: number;
  bosses: BossHours[];
}

export interface BingoHours {
  /** Missing when WOM has no competition for the bingo. */
  startsAt?: string;
  endsAt?: string;
  players: PlayerHours[];
}

/** Hours of bossing since the bingo started, most first (see
 * api/_lib/bingo-hours.ts). Empty when WOM has no competition for it. */
export async function fetchBingoHours(): Promise<BingoHours> {
  const key = "bingo-hours";
  const cached = getCached<BingoHours>(key);
  if (cached) return cached;

  const res = await fetch("/api/wom-proxy?type=bingo-hours");
  if (!res.ok) throw new Error(`Failed to load hours (${res.status}).`);

  const hours = (await res.json()) as BingoHours;
  setCached(key, hours);
  return hours;
}

/** A new slot in somebody's collection log. */
export interface NewClog {
  name: string;
  itemId: number;
  at: string;
}

/** Those of the whole clan on one day (UTC) of the bingo. */
export async function fetchNewClogs(day: string): Promise<NewClog[]> {
  const key = `bingo-clogs:${day}`;
  const cached = getCached<NewClog[]>(key);
  if (cached) return cached;

  const res = await fetch(
    `/api/runeprofile-proxy?resource=bingo-clogs&day=${day}`,
  );
  if (!res.ok) throw new Error(`Failed to load clogs (${res.status}).`);

  const clogs = (await res.json()) as NewClog[];
  setCached(key, clogs);
  return clogs;
}

/** Item id -> Grand Exchange price. */
export async function fetchItemPrices(): Promise<Record<string, number>> {
  const key = "item-prices";
  const cached = getCached<Record<string, number>>(key);
  if (cached) return cached;

  const res = await fetch("/api/wom-proxy?type=item-prices");
  if (!res.ok) throw new Error(`Failed to load prices (${res.status}).`);

  const prices = (await res.json()) as Record<string, number>;
  setCached(key, prices);
  return prices;
}

/** Per player and boss: the kill count at the last update before a moment and
 * at the first one after it. */
export type KillsAround = Record<
  string,
  Record<string, [number | null, number | null]>
>;

export async function fetchKillsAround(
  questions: { moment: string; metrics: string[] }[],
): Promise<Record<string, KillsAround>> {
  const moments = questions
    .map(({ moment, metrics }) => [moment, ...metrics].join("~"))
    .join();
  const key = `bingo-kills:${moments}`;
  const cached = getCached<Record<string, KillsAround>>(key);
  if (cached) return cached;

  const query = new URLSearchParams({ moments });
  const res = await fetch(`/api/wom-proxy?type=bingo-kills&${query}`);
  if (!res.ok) throw new Error(`Failed to load kills (${res.status}).`);

  const kills = (await res.json()) as Record<string, KillsAround>;
  setCached(key, kills);
  return kills;
}

export async function fetchGroupBulkHiscores(): Promise<
  WomBulkHiscoresEntry[]
> {
  const key = "bulk-hiscores";
  const cached = getCached<WomBulkHiscoresEntry[]>(key);
  if (cached) return cached;

  const res = await fetch(`/api/wom-proxy?type=bulk-hiscores`);

  if (res.status === 429) {
    throw new Error("Rate limit hit — wait a moment and try again.");
  }
  if (!res.ok) {
    throw new Error(`Failed to load hiscores (${res.status}).`);
  }

  const data = (await res.json()) as WomBulkHiscoresEntry[];
  setCached(key, data);
  return data;
}

const METRIC_GROUP_KEY: Record<
  MetricOption["dataType"],
  "skills" | "bosses" | "activities" | "computed"
> = {
  skill: "skills",
  boss: "bosses",
  activity: "activities",
  computed: "computed",
};

// Reshapes + sorts bulk-hiscores into the same shape (and same ranking
// order) the old single-metric /hiscores endpoint gave us, so the rest of
// the app doesn't need to know bulk-hiscores exists. WOM's own per-metric
// ranking rule: skills sort by level then experience, everything else sorts
// by its one numeric stat — all descending.
export function getMetricEntries(
  bulk: WomBulkHiscoresEntry[],
  metric: string,
  dataType: MetricOption["dataType"],
): WomHiscoresEntry[] {
  const groupKey = METRIC_GROUP_KEY[dataType];
  const rows: WomHiscoresEntry[] = bulk.map((entry) => {
    const stat = entry.data?.data[groupKey]?.[metric];
    return {
      player: entry.player,
      data: {
        type: dataType,
        rank: stat?.rank ?? -1,
        level: dataType === "skill" ? (stat?.level ?? 1) : undefined,
        experience: dataType === "skill" ? (stat?.experience ?? 0) : undefined,
        kills: dataType === "boss" ? (stat?.kills ?? 0) : undefined,
        score: dataType === "activity" ? (stat?.score ?? 0) : undefined,
        value: dataType === "computed" ? (stat?.value ?? 0) : undefined,
      },
    };
  });

  rows.sort((a, b) => {
    if (dataType === "skill") {
      const levelDiff = (b.data.level ?? 0) - (a.data.level ?? 0);
      if (levelDiff !== 0) return levelDiff;
      return (b.data.experience ?? 0) - (a.data.experience ?? 0);
    }
    if (dataType === "boss") return (b.data.kills ?? 0) - (a.data.kills ?? 0);
    if (dataType === "activity")
      return (b.data.score ?? 0) - (a.data.score ?? 0);
    return (b.data.value ?? 0) - (a.data.value ?? 0);
  });

  return rows;
}

export async function fetchGroupRoles(): Promise<Map<string, string>> {
  const key = "group:roles";
  const cached = getCached<Map<string, string>>(key);
  if (cached) return cached;

  const res = await fetch(`/api/wom-proxy?type=roles`);

  if (res.status === 429) {
    throw new Error("Rate limit hit — wait a moment and try again.");
  }
  if (!res.ok) {
    throw new Error(`Failed to load clan roles (${res.status}).`);
  }

  const data = (await res.json()) as {
    memberships: Array<{ player: { username: string }; role: string }>;
  };
  const map = new Map<string, string>();
  for (const m of data.memberships) {
    map.set(m.player.username.toLowerCase(), m.role.toLowerCase());
  }
  setCached(key, map);
  return map;
}

export interface EventParticipation {
  player: {
    username: string;
    displayName: string;
    type: string;
  };
  progress: {
    gained: number;
    start: number;
    end: number;
  };
}

export interface ClanEvent {
  id: number;
  title: string;
  metric: string;
  startsAt: string;
  endsAt: string;
}

export interface EventCompetition extends ClanEvent {
  participations: EventParticipation[];
}

async function fetchEventData<T>(key: string, query: string): Promise<T> {
  const cached = getCached<T>(key);
  if (cached) return cached;

  const res = await fetch(`/api/wom-proxy?${query}`);

  if (res.status === 429) {
    throw new Error("Rate limit hit — wait a moment and try again.");
  }
  if (!res.ok) {
    throw new Error(`Failed to load event (${res.status}).`);
  }

  const data = (await res.json()) as T;
  setCached(key, data);
  return data;
}

/** Every weekly event of the clan, newest first. */
export function fetchClanEvents(): Promise<ClanEvent[]> {
  return fetchEventData("events", "type=events");
}

export function fetchClanEvent(id: number): Promise<EventCompetition> {
  return fetchEventData(`event:${id}`, `type=event&id=${id}`);
}

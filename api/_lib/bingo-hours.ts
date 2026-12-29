// "Estimated hours bossed" on the bingo page: how long everybody's boss kills since
// the start of the bingo would take, by Wise Old Man's own EHB rates.
//
// Worked out here instead of taking the EHB WOM gives per player, because WOM
// has no group ironman type: it counts them as mains, whose rates are higher,
// so the same kills would be worth fewer hours (Zilyana: half). Everyone gets
// the ironman rates instead.

interface Competition {
  id: number;
  title: string;
  startsAt: string;
  endsAt: string;
}

export interface BossHours {
  metric: string;
  /** The kill count at the start of the bingo; -1 when WOM had none. */
  start: number;
  kills: number;
  hours: number;
}

export interface BingoHours {
  startsAt: string;
  endsAt: string;
  players: { name: string; hours: number; bosses: BossHours[] }[];
}

/** Counted by WOM, but not in its hours. The luck on the stats tab needs them. */
const CLUES = /^clue_scrolls_(?!all$)/;

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long after a bingo its hours stay up. */
const KEEP_AFTER_END_MS = 14 * DAY_MS;

/** The clan makes one competition per bingo on WOM, with "bingo" in its title.
 * The running one, or else the one that ended last. */
export function findBingoCompetition(
  competitions: Competition[],
  now: number,
): Competition | null {
  const started = competitions
    .filter(
      (c) =>
        /bingo/i.test(c.title) &&
        Date.parse(c.startsAt) <= now &&
        Date.parse(c.endsAt) > now - KEEP_AFTER_END_MS,
    )
    .sort((a, b) => Date.parse(b.endsAt) - Date.parse(a.endsAt));
  return started[0] ?? null;
}

export function hoursPerBoss(
  gains: { metric: string; gained: number; start: number }[],
  rates: Map<string, number>,
): BossHours[] {
  return gains
    .flatMap(({ metric, gained, start }) => {
      if (CLUES.test(metric) && gained > 0) {
        return [{ metric, start, kills: gained, hours: 0 }];
      }
      const rate = rates.get(metric);
      return rate && gained > 0
        ? [{ metric, start, kills: gained, hours: gained / rate }]
        : [];
    })
    .sort((a, b) => b.hours - a.hours);
}

interface WomOptions {
  baseUrl: string;
  groupId: number;
  headers: Record<string, string>;
}

async function getWom<T>(opts: WomOptions, path: string): Promise<T> {
  const res = await fetch(`${opts.baseUrl}${path}`, { headers: opts.headers });
  if (!res.ok) throw new Error(`WOM returned ${res.status} for ${path}`);
  return (await res.json()) as T;
}

/** The stats tab asks about many moments at once; one look is enough. */
const COMPETITIONS_TTL_MS = 5 * 60 * 1000;
let competitions: { list: Competition[]; at: number } | null = null;

export async function currentCompetition(opts: WomOptions, now: number) {
  if (!competitions || now - competitions.at > COMPETITIONS_TTL_MS) {
    const list = await getWom<Competition[]>(
      opts,
      `/groups/${opts.groupId}/competitions?limit=20`,
    );
    competitions = { list, at: now };
  }
  return findBingoCompetition(competitions.list, now);
}

/** Per player and boss: the kill count at the last update before a moment and
 * at the first one after it. Null where WOM has no such update. */
export type KillsAround = Record<
  string,
  Record<string, [number | null, number | null]>
>;

/** How long after a moment its next update still counts. */
export const NEXT_UPDATE_MS = DAY_MS;

/** Moments are rounded down to this, on the site too (bingo-luck.ts). */
export const MOMENT_MS = 10 * 60 * 1000;
/** Two questions per moment, and WOM takes 100 a minute. */
const PACE_MS = 1_500;

/** What everybody's kill counts were around these moments, for the luck on the stats tab (see src/components/bingo/bingo-luck.ts). Null when
 * there is no bingo. */
export async function loadKillsAround(
  opts: WomOptions,
  moments: number[],
  metrics: string[],
): Promise<Record<string, KillsAround> | null> {
  const competition = await currentCompetition(opts, Date.now());
  if (!competition) return null;
  const start = Date.parse(competition.startsAt);
  const result: Record<string, KillsAround> = {};
  for (const [i, moment] of moments.entries()) {
    const askedAt = Date.now();
    result[new Date(moment).toISOString()] = await killsAroundMoment(
      opts,
      start,
      moment,
      metrics,
    );
    if (i < moments.length - 1) {
      const wait = askedAt + PACE_MS - Date.now();
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, wait)));
    }
  }
  return result;
}

async function killsAroundMoment(
  opts: WomOptions,
  start: number,
  moment: number,
  metrics: string[],
): Promise<KillsAround> {
  const now = Date.now();
  const end = moment + MOMENT_MS;

  const gains = async (from: number, to: number) => {
    if (from >= to) return [];
    const range = new URLSearchParams({
      startDate: new Date(from).toISOString(),
      endDate: new Date(to).toISOString(),
    });
    return getWom<
      {
        player: { displayName: string };
        data: { metric: string; start: number; end: number }[];
      }[]
    >(opts, `/groups/${opts.groupId}/bulk-gained?${range}`);
  };
  const [before, after] = await Promise.all([
    gains(start, moment),
    gains(end, Math.min(now, end + NEXT_UPDATE_MS)),
  ]);

  const kills: KillsAround = {};
  const put = (list: typeof before, side: 0 | 1) => {
    for (const { player, data } of list) {
      for (const d of data) {
        if (!metrics.includes(d.metric)) continue;
        const known = ((kills[player.displayName] ??= {})[d.metric] ??= [
          null,
          null,
        ]);
        known[side] = side === 0 ? d.end : d.start;
      }
    }
  };
  put(before, 0);
  put(after, 1);
  return kills;
}

/** Null when there is no bingo competition. Throws when WOM can't be reached. */
export async function loadBingoHours(
  opts: WomOptions,
): Promise<BingoHours | null> {
  const get = <T>(path: string) => getWom<T>(opts, path);

  const now = Date.now();
  const competition = await currentCompetition(opts, now);
  if (!competition) return null;

  const range = new URLSearchParams({
    startDate: competition.startsAt,
    endDate: new Date(
      Math.min(now, Date.parse(competition.endsAt)),
    ).toISOString(),
  });
  // One request for everybody's gains in everything: WOM asks not to go
  // through the bosses one by one.
  const [details, rateList, gained] = await Promise.all([
    get<{ participations: { playerId: number }[] }>(
      `/competitions/${competition.id}`,
    ),
    get<{ boss: string; rate: number }[]>(
      "/efficiency/rates?metric=ehb&type=ironman",
    ),
    get<
      {
        player: { id: number; displayName: string };
        data: { metric: string; gained: number; start: number }[];
      }[]
    >(`/groups/${opts.groupId}/bulk-gained?${range}`),
  ]);

  const participants = new Set(details.participations.map((p) => p.playerId));
  const rates = new Map(rateList.map((r) => [r.boss, r.rate]));
  const round = (hours: number) => Math.round(hours * 100) / 100;

  const players = gained
    .filter((g) => participants.has(g.player.id))
    .map((g) => {
      const bosses = hoursPerBoss(g.data, rates);
      return {
        name: g.player.displayName,
        hours: round(bosses.reduce((sum, b) => sum + b.hours, 0)),
        bosses: bosses.map((b) => ({ ...b, hours: round(b.hours) })),
      };
    })
    .filter((p) => p.bosses.length > 0)
    .sort((a, b) => b.hours - a.hours);
  return {
    startsAt: competition.startsAt,
    endsAt: competition.endsAt,
    players,
  };
}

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
  kills: number;
  hours: number;
}

export interface BingoHours {
  players: { name: string; hours: number; bosses: BossHours[] }[];
}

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
  gains: { metric: string; gained: number }[],
  rates: Map<string, number>,
): BossHours[] {
  return gains
    .flatMap(({ metric, gained }) => {
      const rate = rates.get(metric);
      return rate && gained > 0
        ? [{ metric, kills: gained, hours: gained / rate }]
        : [];
    })
    .sort((a, b) => b.hours - a.hours);
}

/** Null when there is no bingo competition. Throws when WOM can't be reached. */
export async function loadBingoHours(opts: {
  baseUrl: string;
  groupId: number;
  headers: Record<string, string>;
}): Promise<BingoHours | null> {
  const get = async <T>(path: string): Promise<T> => {
    const res = await fetch(`${opts.baseUrl}${path}`, { headers: opts.headers });
    if (!res.ok) throw new Error(`WOM returned ${res.status} for ${path}`);
    return (await res.json()) as T;
  };

  const now = Date.now();
  const competition = findBingoCompetition(
    await get<Competition[]>(`/groups/${opts.groupId}/competitions?limit=20`),
    now,
  );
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
        data: { metric: string; gained: number }[];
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
    .filter((p) => p.hours > 0)
    .sort((a, b) => b.hours - a.hours);
  return { players };
}

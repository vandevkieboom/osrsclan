import { useEffect, useState } from "react";
import { fullMoments, type KillsAt } from "../components/bingo/bingo-luck";
import { loadDropData } from "../components/bingo/tile-bosses";
import type { DropData } from "../data/drop-sources";
import type { BoardTeam } from "../services/board";
import {
  fetchBingoHours,
  fetchKillsAround,
  type PlayerHours,
} from "../services/wom";
import { rsnKey } from "../components/bingo/bingo-helpers";

/** Every new moment is two big questions to WOM, which is run by volunteers
 * and only takes so many a minute. Answers somebody else already got come right
 * away, so more and more are asked together. The first slow one is new to WOM:
 * from there on it's one at a time, with a pause as long as the answer took. */
const MAX_TOGETHER = 8;
const SLOW_MS = 400;
const RETRY_AFTER_MS = [30_000, 60_000];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchPatiently(
  bundle: FullMoment[],
  isCancelled: () => boolean,
) {
  for (const wait of RETRY_AFTER_MS) {
    try {
      return await fetchKillsAround(bundle);
    } catch (err) {
      await sleep(wait);
      if (isCancelled()) throw err;
    }
  }
  return fetchKillsAround(bundle);
}

type FullMoment = ReturnType<typeof fullMoments>[number];

const BUNDLE_MS = 6 * 60 * 60 * 1000;

/** Six hours in one request: fewer of them, and once they're a day old the
 * answer never changes, so the browser keeps it. */
function inBundles(full: FullMoment[]): FullMoment[][] {
  const bundles = new Map<number, FullMoment[]>();
  for (const m of full) {
    const key = Math.floor(Date.parse(m.moment) / BUNDLE_MS);
    bundles.set(key, [...(bundles.get(key) ?? []), m]);
  }
  return [...bundles.values()];
}

async function loadKillsAt(
  full: FullMoment[],
  isCancelled: () => boolean,
): Promise<KillsAt> {
  const killsAt: KillsAt = new Map();
  const bundles = inBundles(full);
  let together = 1;
  let isSlow = false;
  for (let i = 0; i < bundles.length && !isCancelled(); ) {
    const batch = bundles.slice(i, i + together);
    i += batch.length;
    const askedAt = Date.now();
    await Promise.all(
      batch.map(async (bundle) => {
        const answer = await fetchPatiently(bundle, isCancelled);
        for (const [moment, kills] of Object.entries(answer)) {
          const byKey = Object.entries(kills).map(([name, k]) => [
            rsnKey(name),
            k,
          ]);
          killsAt.set(moment, Object.fromEntries(byKey));
        }
      }),
    );
    const took = Date.now() - askedAt;
    isSlow ||= took > SLOW_MS;
    together = isSlow ? 1 : Math.min(together * 2, MAX_TOGETHER);
    if (isSlow) await sleep(Math.min(took, 3_000));
  }
  return killsAt;
}

/** After a review: has the site ask WOM about what that made full, so the next
 * visitor of the stats tab doesn't wait for it. If this fails, they do. */
export async function prepareKills(
  before: BoardTeam[],
  after: BoardTeam[],
): Promise<void> {
  const dropData = await loadDropData();
  const known = new Map(
    fullMoments(before, dropData).map((m) => [m.moment, m.metrics]),
  );
  const added = fullMoments(after, dropData).filter(
    ({ moment, metrics }) =>
      !metrics.every((metric) => known.get(moment)?.includes(metric)),
  );
  for (const bundle of inBundles(added)) await fetchKillsAround(bundle);
}

/** Everybody's kills this bingo, and what they were when each tile was done. */
export function useBingoKills(teams: BoardTeam[]) {
  const [kills, setKills] = useState<{
    players: PlayerHours[];
    dropData: DropData;
  } | null>(null);
  const [killsAt, setKillsAt] = useState<KillsAt | null>(null);
  const [failed, setFailed] = useState(false);

  const hasTeams = teams.length > 0;
  useEffect(() => {
    if (!hasTeams) return;
    let cancelled = false;
    Promise.all([fetchBingoHours(), loadDropData()])
      .then(([{ players }, dropData]) => {
        if (!cancelled) setKills({ players, dropData });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [hasTeams]);

  // As text: the board is a new object on every refresh, mostly with the same
  // moments in it.
  const moments =
    kills && kills.players.length > 0
      ? JSON.stringify(fullMoments(teams, kills.dropData))
      : null;
  useEffect(() => {
    if (moments === null) return;
    let cancelled = false;
    loadKillsAt(JSON.parse(moments), () => cancelled)
      .then((loaded) => {
        if (cancelled) return;
        setKillsAt(loaded);
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [moments]);

  return { kills, killsAt, failed };
}

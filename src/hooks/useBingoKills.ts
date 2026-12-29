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
  moments: string[],
  metrics: string[],
  isCancelled: () => boolean,
) {
  for (const wait of RETRY_AFTER_MS) {
    try {
      return await fetchKillsAround(moments, metrics);
    } catch (err) {
      await sleep(wait);
      if (isCancelled()) throw err;
    }
  }
  return fetchKillsAround(moments, metrics);
}

type FullMoment = ReturnType<typeof fullMoments>[number];

const BUNDLE_MS = 6 * 60 * 60 * 1000;

/** Six hours in one request: fewer of them, and once they're a day old the
 * answer never changes, so the browser keeps it. */
function inBundles(
  full: FullMoment[],
): { moments: string[]; metrics: string[] }[] {
  const bundles = new Map<number, FullMoment[]>();
  for (const m of full) {
    const key = Math.floor(Date.parse(m.moment) / BUNDLE_MS);
    bundles.set(key, [...(bundles.get(key) ?? []), m]);
  }
  return [...bundles.values()].map((list) => ({
    moments: list.map((m) => m.moment),
    metrics: [...new Set(list.flatMap((m) => m.metrics))].sort(),
  }));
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
        const answer = await fetchPatiently(
          bundle.moments,
          bundle.metrics,
          isCancelled,
        );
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

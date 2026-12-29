import { useEffect, useState } from "react";
import { fetchBingoHours, fetchNewClogs, type NewClog } from "../services/wom";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Every new collection log slot in the clan since the bingo started. A day
 * at a time: one that's over never changes, so it's only looked up once. */
async function loadClogs(): Promise<NewClog[]> {
  const { startsAt, endsAt } = await fetchBingoHours();
  if (!startsAt || !endsAt) return [];
  const until = Math.min(Date.now(), Date.parse(endsAt));
  const clogs: NewClog[] = [];
  for (
    let day = Date.parse(startsAt.slice(0, 10));
    day <= until;
    day += DAY_MS
  ) {
    clogs.push(...(await fetchNewClogs(new Date(day).toISOString().slice(0, 10))));
  }
  return clogs;
}

export function useBingoClogs() {
  const [state, setState] = useState<{
    clogs: NewClog[] | null;
    failed: boolean;
  }>({ clogs: null, failed: false });
  useEffect(() => {
    let cancelled = false;
    loadClogs()
      .then((clogs) => {
        if (!cancelled) setState({ clogs, failed: false });
      })
      .catch(() => {
        if (!cancelled) setState({ clogs: null, failed: true });
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}

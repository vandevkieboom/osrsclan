import { useEffect, useState } from "react";
import { fetchBingoHours } from "../../services/wom";

function splitTime(ms: number): [unit: string, value: string][] {
  const seconds = Math.floor(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return [
    ["d", String(Math.floor(seconds / 86400))],
    ["h", pad(Math.floor(seconds / 3600) % 24)],
    ["m", pad(Math.floor(seconds / 60) % 60)],
    ["s", pad(seconds % 60)],
  ];
}

/** Counts down to the end of the bingo's competition on Wise Old Man. */
export function BingoTimer() {
  // Undefined while loading, null when there is no end to count down to.
  const [endsAt, setEndsAt] = useState<number | null>();
  const [now, setNow] = useState(Date.now);
  const isRunning = !!endsAt && endsAt > now;

  useEffect(() => {
    let cancelled = false;
    fetchBingoHours()
      .then((bingo) => {
        if (!cancelled) setEndsAt(Date.parse(bingo.endsAt ?? "") || null);
      })
      .catch(() => {
        if (!cancelled) setEndsAt(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isRunning]);

  if (endsAt === null) return null;
  const isLoading = endsAt === undefined;
  return (
    // Keeps its place while loading, so nothing moves when it appears.
    <div
      className="bingo-timer"
      role="timer"
      aria-label="Time until the bingo ends"
      style={{ visibility: isLoading ? "hidden" : undefined }}
    >
      {isRunning || isLoading
        ? splitTime(isRunning ? endsAt - now : 0).map(([unit, value]) => (
            <span key={unit}>
              <b>{value}</b>
              {unit}
            </span>
          ))
        : "Bingo has ended"}
    </div>
  );
}

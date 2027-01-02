import { useEffect, useRef, useState } from "react";
import {
  TEAM_SIZES,
  TIMED_BOSSES,
  getBossScene,
  getTimedBossKey,
  type TimedBoss,
} from "../../data/boss-times";
import {
  fetchFastestTimes,
  getTimesKey,
  type FastestTimes,
} from "../../services/fastest-times";
import { getWomMetricIcon } from "../../services/wom";
import { BossScene } from "./boss-scene";
import { FoldMenu } from "./fold-menu";
import { getMetricName, getTrophyIcon } from "./hiscores-helpers";

const GROUPS = ["Raids", "Challenges", "Bosses"] as const;
const DEFAULT_TEAM_SIZE = "3";
const SIZE_NAMES: Record<string, string> = { "2": "Duo", "3": "Trio" };
const PLACE_CLASSES = [
  "top1-player-name",
  "top2-player-name",
  "top3-player-name-bronze",
];

function formatTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = String(seconds % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}`
    : `${minutes}:${rest}`;
}

function getBossName(boss: TimedBoss): string {
  const name = boss.name ?? getMetricName(boss.metric);
  return boss.isAwakened ? `${name} (awakened)` : name;
}

/** Names that share a time, cut short when there are a lot. */
function formatNames(names: string[], limit: number): string {
  const shown = names.slice(0, limit).join(", ");
  return names.length > limit ? `${shown} +${names.length - limit}` : shown;
}

export function FastestTimesView({
  selectedKey,
  onSelect,
}: {
  selectedKey: string | null;
  onSelect: (key: string) => void;
}) {
  const [times, setTimes] = useState<FastestTimes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [teamSizes, setTeamSizes] = useState<Record<string, string>>({});
  const detailRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetchFastestTimes()
      .then((data) => {
        if (!cancelled) setTimes(data);
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setError(
            err instanceof Error ? err.message : "Failed to load times.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return <div className="times-message times-message--error">{error}</div>;
  }
  if (!times) return <div className="times-message">Loading...</div>;

  const bosses = TIMED_BOSSES.map((boss) => {
    const key = getTimedBossKey(boss);
    const sizes = TEAM_SIZES.filter((size) => times[getTimesKey(boss, size)]);
    const wanted = teamSizes[key] ?? DEFAULT_TEAM_SIZE;
    const size = sizes.includes(wanted) ? wanted : sizes[0];
    return {
      boss,
      key,
      name: getBossName(boss),
      sizes,
      size,
      places: times[getTimesKey(boss, size)] ?? [],
    };
  }).filter((row) => row.places.length > 0);

  if (bosses.length === 0) {
    return <div className="times-message">No times yet.</div>;
  }
  const selected = bosses.find((row) => row.key === selectedKey) ?? bosses[0];

  function select(key: string) {
    onSelect(key);
    // On a small screen the picture is above the list.
    const detail = detailRef.current;
    if (detail && detail.getBoundingClientRect().top < 0) {
      detail.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <div className="times-layout">
      <FoldMenu
        initialGroup={selected.boss.group}
        groups={GROUPS.map((group) => ({
          name: group,
          items: bosses
            .filter((row) => row.boss.group === group)
            .map((row) => (
              <button
                key={row.key}
                type="button"
                className={`times-row${row === selected ? " active" : ""}`}
                aria-pressed={row === selected}
                onClick={() => select(row.key)}
                onPointerEnter={() => {
                  // So the picture is there by the time it's clicked.
                  new Image().src = getBossScene(row.boss).pictureUrl;
                }}
              >
                <img src={getWomMetricIcon(row.boss.metric)} alt="" />
                <span className="times-row-name">
                  {row.name}
                  {row.size && (
                    <small>
                      {SIZE_NAMES[row.size] ??
                        (row.size === "Solo" ? "Solo" : `${row.size} players`)}
                    </small>
                  )}
                </span>
                <span className="times-row-player">
                  {formatNames(row.places[0].names, 2)}
                </span>
                <b>{formatTime(row.places[0].seconds)}</b>
              </button>
            )),
        }))}
      />

      <div ref={detailRef} className="times-detail">
        <BossScene boss={selected.boss} name={selected.name} />
        {selected.sizes.length > 0 && (
          <div className="times-sizes">
            {selected.sizes.map((size) => (
              <button
                key={size}
                type="button"
                className={size === selected.size ? "active" : ""}
                aria-pressed={size === selected.size}
                onClick={() =>
                  setTeamSizes({ ...teamSizes, [selected.key]: size })
                }
              >
                {SIZE_NAMES[size] ?? size}
              </button>
            ))}
          </div>
        )}
        <ol className="times-places">
          {selected.places.map((place, i) => (
            <li key={place.seconds}>
              <img src={getTrophyIcon(i + 1)!} alt={`Place ${i + 1}`} />
              <span className={PLACE_CLASSES[i]}>
                {formatNames(place.names, 8)}
              </span>
              <b>{formatTime(place.seconds)}</b>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

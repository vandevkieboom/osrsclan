import { useEffect, useMemo, useState } from "react";
import {
  fetchClanEvent,
  fetchClanEvents,
  type ClanEvent,
  type EventCompetition,
} from "../../services/wom";
import {
  formatGain,
  formatNumber,
  getMetricIcon,
  getMetricName,
} from "./hiscores-helpers";
import { PlayerTable, type TableColumn, type TableRow } from "./player-table";

const HOUR_MS = 60 * 60 * 1000;

function getErrorText(err: unknown): string {
  return err instanceof Error ? err.message : "Failed to load event.";
}

function formatDuration(ms: number): string {
  const hours = Math.max(1, Math.floor(ms / HOUR_MS));
  return hours >= 24 ? `${Math.floor(hours / 24)}d` : `${hours}h`;
}

function formatDate(date: string): string {
  const day = new Date(date);
  return `${day.getDate()} ${day.toLocaleDateString("en-US", { month: "short" })}`;
}

function getStatus(event: ClanEvent, now: number) {
  const untilStart = new Date(event.startsAt).getTime() - now;
  const untilEnd = new Date(event.endsAt).getTime() - now;
  if (untilStart > 0) {
    return { state: "upcoming", text: `in ${formatDuration(untilStart)}` };
  }
  if (untilEnd > 0) {
    return { state: "running", text: `${formatDuration(untilEnd)} left` };
  }
  return { state: "ended", text: formatDate(event.endsAt) };
}

function getColumns(isEnded: boolean): TableColumn[] {
  return [
    { name: "Start", width: "120px", kind: "extra" },
    { name: isEnded ? "End" : "Now", width: "120px", kind: "extra" },
    { name: "Gained", width: "120px", kind: "main", color: "gain" },
  ];
}

/** Every weekly event, with who gained what. */
export function EventHiscores({
  selectedId,
  onSelect,
  ...tableProps
}: {
  selectedId: number | null;
  onSelect: (id: number) => void;
  search: string;
  roles: Map<string, string> | null;
  ownName: string | null | undefined;
  onClearFilters: () => void;
}) {
  const [now] = useState(Date.now);
  const [events, setEvents] = useState<ClanEvent[] | null>(null);
  const [results, setResults] = useState<EventCompetition | null>(null);
  const [error, setError] = useState<{ id?: number; text: string } | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    fetchClanEvents()
      .then((data) => {
        if (!cancelled) setEvents(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError({ text: getErrorText(err) });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const withStatus = (events ?? []).map((event) => ({
    event,
    status: getStatus(event, now),
  }));
  // The one that's running, otherwise the last one.
  const selected =
    withStatus.find(({ event }) => event.id === selectedId) ??
    withStatus.find(({ status }) => status.state === "running") ??
    withStatus.find(({ status }) => status.state === "ended") ??
    withStatus[0];
  const id = selected?.event.id;

  useEffect(() => {
    if (id === undefined) return;
    let cancelled = false;
    fetchClanEvent(id)
      .then((data) => {
        if (!cancelled) setResults(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError({ id, text: getErrorText(err) });
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const rows = useMemo<TableRow[]>(
    () =>
      (results?.participations ?? [])
        .filter(({ progress }) => progress.gained > 0)
        .sort((a, b) => b.progress.gained - a.progress.gained)
        .map(({ player, progress }, i) => ({
          username: player.username,
          displayName: player.displayName,
          type: player.type,
          place: i + 1,
          values: [
            formatNumber(progress.start),
            formatNumber(progress.end),
            formatGain(progress.gained),
          ],
        })),
    [results],
  );

  // The previous event stays until the next one is there.
  const isBusy = results !== null && results.id !== id;
  let message: string | undefined;
  if (error && (!error.id || error.id === id)) message = error.text;
  else if (events && !selected) message = "No events yet.";
  else if (!results) message = "Loading...";
  else if (!isBusy && rows.length === 0) {
    message =
      selected?.status.state === "upcoming"
        ? `Starts on ${formatDate(selected.event.startsAt)}.`
        : "Nobody has gained anything yet.";
  }

  return (
    <div className="hs-layout">
      <nav className="hs-menu">
        <div className="hs-bar hs-bar--open">Weekly events</div>
        <div className="hs-menu-items">
          {withStatus.map(({ event, status }) => (
            <button
              key={event.id}
              type="button"
              className={`hs-item${event.id === id ? " active" : ""}`}
              aria-pressed={event.id === id}
              onClick={() => onSelect(event.id)}
            >
              <img src={getMetricIcon(event.metric)} alt="" />
              <span>{getMetricName(event.metric)}</span>
              <small className={`hs-item-${status.state}`}>{status.text}</small>
            </button>
          ))}
        </div>
      </nav>
      <select
        className="admin-select hs-event-select"
        aria-label="Event"
        value={id ?? ""}
        onChange={(e) => onSelect(Number(e.target.value))}
      >
        {withStatus.map(({ event, status }) => (
          <option key={event.id} value={event.id}>
            {getMetricName(event.metric)} ({status.text})
          </option>
        ))}
      </select>
      <PlayerTable
        key={results?.id}
        columns={getColumns(selected?.status.state === "ended")}
        rows={rows}
        message={message}
        isBusy={isBusy}
        {...tableProps}
      />
    </div>
  );
}

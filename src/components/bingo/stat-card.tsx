import { useState, type CSSProperties, type ReactNode } from "react";
import type { BoardTeam } from "../../services/board";
import { rsnKey } from "./bingo-helpers";
import { PlayerAvatar } from "./player-avatar";

/** One player or team in a ranking. */
export interface StatEntry {
  key: string;
  name: string;
  /** Under the name: the team of a player. */
  sub: string;
  avatarUrl: string | null;
  team: BoardTeam;
  score: string;
  /** Next to the score, when it needs explaining. */
  detail?: string;
  /** What the score is made of. */
  renderMore: () => ReactNode;
}

export interface Stat {
  title: string;
  /** On the button, when "top 10" doesn't say what the list shows. */
  showLabel?: string;
  /** Best first. */
  entries: StatEntry[];
  /** After those in the ranking, but only there for whoever searches. */
  rest?: StatEntry[];
}

/** Somebody without anything in a ranking. */
export type StatPlayer = Pick<
  StatEntry,
  "key" | "name" | "sub" | "avatarUrl" | "team"
>;

/** Longer than this and the page is one big list again. */
const LIST_LENGTH = 10;

function Score({ entry }: { entry: StatEntry }) {
  return (
    <span className="bingo-stat-score">
      <span className="bingo-stat-number">{entry.score}</span>
      {entry.detail && (
        <span className="bingo-stat-detail">{entry.detail}</span>
      )}
    </span>
  );
}

function StatRow({ rank, entry }: { rank: number; entry: StatEntry }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <li>
      <button
        type="button"
        className="bingo-stat-row"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className="bingo-stat-player">
          <span className="bingo-stat-rank">{rank}</span>
          <PlayerAvatar name={entry.name} avatarUrl={entry.avatarUrl} />
          <span className="bingo-stat-name">{entry.name}</span>
        </span>
        <span className="bingo-stat-sub">{entry.sub}</span>
        <Score entry={entry} />
      </button>
      {isOpen && <div className="bingo-stat-more">{entry.renderMore()}</div>}
    </li>
  );
}

function EmptyRow({ player }: { player: StatPlayer }) {
  return (
    <li className="bingo-stat-row empty">
      <span className="bingo-stat-player">
        <span className="bingo-stat-rank">-</span>
        <PlayerAvatar name={player.name} avatarUrl={player.avatarUrl} />
        <span className="bingo-stat-name">{player.name}</span>
      </span>
      <span className="bingo-stat-sub">{player.sub}</span>
      <span className="bingo-stat-score">
        <span className="bingo-stat-detail">Nothing yet</span>
      </span>
    </li>
  );
}

/** The top of a ranking, and with a search everybody in the bingo. */
function StatList({
  stat: { title, entries, rest = [] },
  players,
}: {
  stat: Stat;
  players: StatPlayer[];
}) {
  const [query, setQuery] = useState("");
  const wanted = rsnKey(query.trim());
  const isTeams = entries[0].name === entries[0].team.name;
  // A player finds their team too, and a team all of its players.
  const isFound = ({ name, team }: StatPlayer) =>
    [name, team.name, ...(isTeams ? team.members : [])].some((n) =>
      rsnKey(n).includes(wanted),
    );

  const ranked = [...entries, ...rest].map((entry, i) => ({
    entry,
    rank: i + 1,
  }));
  const shown = wanted
    ? ranked.filter(({ entry }) => isFound(entry))
    : ranked.slice(0, Math.min(entries.length, LIST_LENGTH));
  const names = new Set(ranked.map(({ entry }) => rsnKey(entry.name)));
  const empty =
    wanted && !isTeams
      ? players.filter((p) => !names.has(rsnKey(p.name)) && isFound(p))
      : [];

  return (
    <div className="bingo-stat-list">
      <input
        className="wc-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search a player or team…"
        aria-label={`Search in ${title}`}
      />
      <ol aria-label={title}>
        {shown.map(({ entry, rank }) => (
          <StatRow key={entry.key} rank={rank} entry={entry} />
        ))}
        {empty.map((player) => (
          <EmptyRow key={player.key} player={player} />
        ))}
      </ol>
      {shown.length + empty.length === 0 && (
        <p className="bingo-stat-none">Nobody found.</p>
      )}
    </div>
  );
}

/** The winner of a ranking; opens the rest of it below the row of cards. */
export function StatCard({
  stat,
  players,
  isOpen,
  onToggle,
}: {
  stat: Stat;
  /** Everybody in the bingo. */
  players: StatPlayer[];
  isOpen: boolean;
  onToggle: () => void;
}) {
  const { title, showLabel, entries } = stat;
  const winner = entries[0];
  return (
    <>
      <button
        type="button"
        className={`bingo-team-card bingo-stat-card${isOpen ? " open" : ""}`}
        style={{ "--team-accent": winner.team.accentColor } as CSSProperties}
        aria-expanded={isOpen}
        onClick={onToggle}
      >
        <span className="bingo-stat-title">{title}</span>
        <span className="bingo-stat-winner">
          <PlayerAvatar name={winner.name} avatarUrl={winner.avatarUrl} />
          <span className="bingo-stat-winner-info">
            <Score entry={winner} />
            <span className="bingo-stat-name">{winner.name}</span>
            <span className="bingo-stat-sub">{winner.sub}</span>
          </span>
        </span>
        <span className="bingo-stat-toggle">
          {isOpen
            ? "Hide list"
            : (showLabel ??
              (entries.length > LIST_LENGTH
                ? `Show top ${LIST_LENGTH}`
                : "Show full list"))}
        </span>
      </button>
      {isOpen && <StatList stat={stat} players={players} />}
    </>
  );
}

import { useEffect, useState, type ReactNode } from "react";
import {
  itemIconUrl,
  type BoardProof,
  type BoardTeam,
  type BoardTile,
} from "../../services/board";
import {
  fetchBingoHours,
  getWomMetricIcon,
  METRIC_GROUPS,
  type PlayerHours,
} from "../../services/wom";
import type { DropData } from "../../data/drop-sources";
import { useItemNames } from "../../hooks/useItemNames";
import { rsnKey } from "./bingo-helpers";
import { PlayerAvatar } from "./player-avatar";
import { hoursOnBoard, loadDropData } from "./tile-bosses";

/** Rows per list. The same everywhere, so they end level. */
const LIST_LENGTH = 10;

const BOSS_NAMES = new Map(
  METRIC_GROUPS.flatMap((g) => g.metrics.map((m) => [m.value, m.label])),
);

interface Drop {
  proof: BoardProof;
  tile: BoardTile;
  team: BoardTeam;
  time: number;
}

interface PlayerDrops {
  key: string;
  name: string;
  avatarUrl: string | null;
  team: BoardTeam;
  /** Newest first. */
  drops: Drop[];
}

/** Every approved drop of every team, newest first. */
function approvedDrops(teams: BoardTeam[]): Drop[] {
  return teams
    .flatMap((team) =>
      team.tiles.flatMap((tile) =>
        tile.proofs
          .filter((proof) => proof.status === "approved")
          .map((proof) => ({
            proof,
            tile,
            team,
            time: new Date(proof.createdAt).getTime(),
          })),
      ),
    )
    .sort((a, b) => b.time - a.time);
}

/** Most approved drops first; on a tie, whoever got there first. */
function dropsPerPlayer(drops: Drop[]): PlayerDrops[] {
  const byPlayer = new Map<string, PlayerDrops>();
  for (const drop of drops) {
    const { proof, team } = drop;
    if (!proof.submittedBy) continue;
    const key = `${team.id}:${proof.submittedBy}`;
    const known = byPlayer.get(key);
    if (known) {
      known.drops.push(drop);
    } else {
      byPlayer.set(key, {
        key,
        name: proof.submittedBy,
        avatarUrl: proof.submittedByAvatarUrl,
        team,
        drops: [drop],
      });
    }
  }
  return [...byPlayer.values()].sort(
    (a, b) => b.drops.length - a.drops.length || a.drops[0].time - b.drops[0].time,
  );
}

function TeamName({ team }: { team: BoardTeam }) {
  return (
    <span className="bingo-activity-team">
      <span
        className="bingo-team-pill-dot"
        style={{ background: team.accentColor }}
      />
      {team.name}
    </span>
  );
}

function DropRow({
  drop: { proof, tile, team },
  itemName,
  showPlayer,
  onOpenLightbox,
}: {
  drop: Drop;
  itemName: (itemId: number) => string;
  showPlayer: boolean;
  onOpenLightbox: (url: string) => void;
}) {
  const iconUrl =
    proof.itemId !== null ? itemIconUrl(proof.itemId) : tile.iconUrl;
  const date = (
    <div className="bingo-detail-contributor-ts">
      {new Date(proof.createdAt).toLocaleString()}
    </div>
  );
  return (
    <button
      type="button"
      className="bingo-detail-contributor"
      onClick={() => proof.proofUrl && onOpenLightbox(proof.proofUrl)}
    >
      {iconUrl ? (
        <img src={iconUrl} alt="" className="bingo-activity-icon" />
      ) : (
        <span className="bingo-activity-icon" aria-hidden="true" />
      )}
      <div className="bingo-detail-contributor-info">
        {showPlayer && (
          <div className="bingo-detail-contributor-name">
            {proof.submittedBy ?? "Unknown"}
          </div>
        )}
        <div className="bingo-detail-contributor-item">
          {/* The tile only when nobody filled in the item. */}
          {proof.itemId !== null ? itemName(proof.itemId) : tile.name}
        </div>
        {!showPlayer && date}
      </div>
      {showPlayer && (
        <div className="bingo-activity-side">
          <TeamName team={team} />
          {date}
        </div>
      )}
    </button>
  );
}

/** One player in a ranking, which opens to show what the number is made of. */
function PlayerRow({
  rank,
  name,
  avatarUrl,
  team,
  score,
  children,
}: {
  rank: number;
  name: string;
  avatarUrl: string | null;
  team: BoardTeam;
  score: string;
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <li>
      <button
        type="button"
        className="bingo-detail-contributor"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className="bingo-activity-rank">{rank}</span>
        <PlayerAvatar name={name} avatarUrl={avatarUrl} />
        <div className="bingo-detail-contributor-info">
          <div className="bingo-detail-contributor-name">{name}</div>
          <TeamName team={team} />
        </div>
        <span className="bingo-activity-count">{score}</span>
      </button>
      {isOpen && <div className="bingo-activity-details">{children}</div>}
    </li>
  );
}

interface LoadedHours {
  players: PlayerHours[];
  dropData: DropData;
}

function HoursList({
  teams,
  hours,
  avatars,
}: {
  teams: BoardTeam[];
  hours: LoadedHours | "loading" | "failed";
  avatars: Map<string, string | null>;
}) {
  const teamByPlayer = new Map(
    teams.flatMap((team) => team.members.map((m) => [rsnKey(m), team])),
  );
  // Every team has the same tiles.
  const players =
    typeof hours === "string"
      ? []
      : hoursOnBoard(hours.players, teams[0].tiles, hours.dropData);
  const ranked = players
    .flatMap((player) => {
      const team = teamByPlayer.get(rsnKey(player.name));
      return team ? [{ player, team }] : [];
    })
    .slice(0, LIST_LENGTH);

  // Loaded but empty: no competition for this bingo on WOM, or no bosses.
  if (typeof hours !== "string" && ranked.length === 0) return null;
  return (
    <section>
      <h2 className="bingo-board-title">Estimated hours bossed</h2>
      {typeof hours === "string" && (
        <div className="bingo-activity-status">
          {hours === "loading"
            ? "Loading hours…"
            : "The hours can't be loaded right now. Refresh the page in a minute."}
        </div>
      )}
      {typeof hours !== "string" && (
        <ol className="bingo-detail-contributors">
          {ranked.map(({ player, team }, i) => (
            <PlayerRow
              key={player.name}
              rank={i + 1}
              name={player.name}
              avatarUrl={avatars.get(rsnKey(player.name)) ?? null}
              team={team}
              score={`${player.hours.toFixed(1)} hours`}
            >
              {player.bosses.map((boss) => (
                <div key={boss.metric} className="bingo-activity-boss">
                  <img
                    src={getWomMetricIcon(boss.metric)}
                    alt=""
                    className="bingo-activity-boss-icon"
                  />
                  <span className="bingo-detail-contributor-info">
                    {BOSS_NAMES.get(boss.metric) ?? boss.metric}
                  </span>
                  <span>
                    {boss.kills.toLocaleString()} {boss.kills === 1 ? "kill" : "kills"}{" "}
                    · {boss.hours.toFixed(1)} h
                  </span>
                </div>
              ))}
            </PlayerRow>
          ))}
        </ol>
      )}
    </section>
  );
}

/** What happened lately and who did what, under the team standings. */
export function BingoActivity({
  teams,
  onOpenLightbox,
}: {
  teams: BoardTeam[];
  onOpenLightbox: (url: string) => void;
}) {
  const drops = approvedDrops(teams);
  const itemName = useItemNames(drops.some((d) => d.proof.itemId !== null));

  const [hours, setHours] = useState<LoadedHours | "loading" | "failed">(
    "loading",
  );
  const hasTeams = teams.length > 0;
  useEffect(() => {
    if (!hasTeams) return;
    let cancelled = false;
    Promise.all([fetchBingoHours(), loadDropData()])
      .then(([players, dropData]) => {
        if (!cancelled) setHours({ players, dropData });
      })
      .catch(() => {
        if (!cancelled) setHours("failed");
      });
    return () => {
      cancelled = true;
    };
  }, [hasTeams]);

  const players = dropsPerPlayer(drops);
  const avatars = new Map(players.map((p) => [rsnKey(p.name), p.avatarUrl]));

  return (
    <div className="bingo-activity">
      {drops.length > 0 && (
        <section>
          <h2 className="bingo-board-title">Latest drops</h2>
          <div className="bingo-detail-contributors">
            {drops.slice(0, LIST_LENGTH).map((drop) => (
              <DropRow
                key={drop.proof.id}
                drop={drop}
                itemName={itemName}
                showPlayer
                onOpenLightbox={onOpenLightbox}
              />
            ))}
          </div>
        </section>
      )}
      {hasTeams && <HoursList teams={teams} hours={hours} avatars={avatars} />}
      {players.length > 0 && (
        <section>
          <h2 className="bingo-board-title">Most drops</h2>
          <ol className="bingo-detail-contributors">
            {players.slice(0, LIST_LENGTH).map((p, i) => (
              <PlayerRow
                key={p.key}
                rank={i + 1}
                name={p.name}
                avatarUrl={p.avatarUrl}
                team={p.team}
                score={`${p.drops.length} ${p.drops.length === 1 ? "drop" : "drops"}`}
              >
                {p.drops.map((drop) => (
                  <DropRow
                    key={drop.proof.id}
                    drop={drop}
                    itemName={itemName}
                    showPlayer={false}
                    onOpenLightbox={onOpenLightbox}
                  />
                ))}
              </PlayerRow>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

import { useEffect, useState, type ReactNode } from "react";
import { itemIconUrl, type BoardTeam } from "../../services/board";
import { getWomMetricIcon, type NewClog } from "../../services/wom";
import { useBingoClogs } from "../../hooks/useBingoClogs";
import { useBingoKills } from "../../hooks/useBingoKills";
import { useDropWorth } from "../../hooks/useDropWorth";
import { useItemNames } from "../../hooks/useItemNames";
import { approvedDrops, dropsPerPlayer, itemOf, type Drop } from "./bingo-drops";
import { bossName, rsnKey } from "./bingo-helpers";
import { bingoLuck, type BossLuck, type Luck, type PlayerLuck } from "./bingo-luck";
import { DropRow } from "./bingo-rows";
import { formatGp } from "./drop-worth";
import { StatCard, type Stat, type StatEntry } from "./stat-card";
import { hoursOnBoard, isKnownBoss } from "./tile-bosses";
import { isClue, tileLuck } from "./tile-luck";

const count = (n: number, one: string) =>
  `${n.toLocaleString()} ${n === 1 ? one : `${one}s`}`;

const MOST_VALUABLE = 12;

/** A few kills somewhere hardly change the average. */
const isWorthShowing = (boss: BossLuck) => boss.expected >= 0.05;

function MoreLabel({ children }: { children: string }) {
  return <div className="bingo-stat-more-label">{children}</div>;
}

const killCount = ({ metric, kills }: { metric: string; kills: number }) =>
  count(kills, isClue(metric) ? "casket" : "kill");

function BossRow({ metric, children }: { metric: string; children: ReactNode }) {
  return (
    <div className="bingo-stat-boss">
      <img
        src={getWomMetricIcon(metric)}
        alt=""
        className="bingo-activity-icon"
      />
      <div className="bingo-detail-contributor-info">
        <div className="bingo-detail-contributor-item">{bossName(metric)}</div>
        <div className="bingo-detail-contributor-ts">{children}</div>
      </div>
    </div>
  );
}

function ClogRow({
  clog,
  itemName,
  proofUrl,
  onOpenLightbox,
}: {
  clog: NewClog;
  itemName: string;
  /** Null for a slot nobody sent in for the board. */
  proofUrl: string | null;
  onOpenLightbox: (url: string) => void;
}) {
  const row = (
    <>
      <img
        src={itemIconUrl(clog.itemId)}
        alt=""
        className="bingo-activity-icon"
      />
      <div className="bingo-detail-contributor-info">
        <div className="bingo-detail-contributor-item">{itemName}</div>
        <div className="bingo-detail-contributor-ts">
          {new Date(clog.at).toLocaleString()}
          {!proofUrl && " (no screenshot)"}
        </div>
      </div>
    </>
  );
  return proofUrl ? (
    <button
      type="button"
      className="bingo-detail-contributor"
      onClick={() => onOpenLightbox(proofUrl)}
    >
      {row}
    </button>
  ) : (
    <div className="bingo-stat-boss">{row}</div>
  );
}

/** Usually a second. The first visitor in a while waits for WOM. */
function LoadingStats() {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), 5_000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="admin-empty">
      {isSlow
        ? "Loading stats… Nobody has opened this in a while, so it can take two minutes."
        : "Loading stats…"}
    </div>
  );
}

/** Who did what, and with how much luck. */
export function BingoStats({
  teams,
  onOpenLightbox,
}: {
  teams: BoardTeam[];
  onOpenLightbox: (url: string) => void;
}) {
  const drops = approvedDrops(teams);
  const itemName = useItemNames(drops.length > 0);
  const [openTitle, setOpenTitle] = useState<string | null>(null);
  const { kills, killsAt, failed: killsFailed } = useBingoKills(teams);
  const { worthOf, failed: worthFailed } = useDropWorth();
  const { clogs, failed: clogsFailed } = useBingoClogs();
  const failed = killsFailed || worthFailed || clogsFailed;

  if (teams.length === 0) return <div className="admin-empty">No teams yet.</div>;
  // All cards at once, instead of the quick ones first.
  const isLoadingKills =
    !killsFailed && (!kills || (kills.players.length > 0 && !killsAt));
  if (
    isLoadingKills ||
    (!worthOf && !worthFailed) ||
    (!clogs && !clogsFailed)
  ) {
    return <LoadingStats />;
  }

  const byDrops = dropsPerPlayer(drops);
  const avatars = new Map(byDrops.map((p) => [rsnKey(p.name), p.avatarUrl]));
  const teamByPlayer = new Map(
    teams.flatMap((team) => team.members.map((m) => [rsnKey(m), team])),
  );
  const player = (name: string, team: BoardTeam) => ({
    key: `${team.id}:${name}`,
    name,
    sub: team.name,
    avatarUrl: avatars.get(rsnKey(name)) ?? null,
    team,
  });

  // Every team has the same tiles.
  const { tiles } = teams[0];
  const hours = kills ? hoursOnBoard(kills.players, tiles, kills.dropData) : [];
  const luck =
    kills && killsAt
      ? bingoLuck(teams, kills.players, killsAt, kills.dropData)
      : { teams: [], players: [] };
  const tileLucks = kills
    ? tiles.map((tile) => ({ tile, luck: tileLuck(tile, kills.dropData) }))
    : [];
  const isIncomplete =
    tileLucks.some(({ luck }) => luck.missing.length > 0) ||
    (kills?.players ?? []).some((p) =>
      p.bosses.some((b) => !isClue(b.metric) && !isKnownBoss(b.metric)),
    );
  const notInLuck = tileLucks
    .filter(({ luck }) => luck.rates.length === 0)
    .map(({ tile }) => tile.name);

  const clogItems = new Set(
    tiles.filter((t) => t.goalKind === "item").flatMap((t) => t.itemIds),
  );
  const clogsByPlayer = new Map<string, NewClog[]>();
  for (const clog of clogs ?? []) {
    if (!clogItems.has(clog.itemId)) continue;
    const key = rsnKey(clog.name);
    const known = clogsByPlayer.get(key) ?? [];
    if (known.some((c) => c.itemId === clog.itemId)) continue;
    clogsByPlayer.set(key, [...known, clog]);
  }
  /** The screenshot of a new clog: the player's own drop of that item, and with
   * several the one closest to it. */
  const clogProof = (clog: NewClog) => {
    const at = Date.parse(clog.at);
    const [closest] = drops
      .filter(
        ({ proof, tile }) =>
          proof.proofUrl &&
          rsnKey(proof.submittedBy ?? "") === rsnKey(clog.name) &&
          itemOf(proof, tile) === clog.itemId,
      )
      .sort((a, b) => Math.abs(a.time - at) - Math.abs(b.time - at));
    return closest?.proof.proofUrl ?? null;
  };
  const lastClog = (list: NewClog[]) =>
    Math.max(...list.map((c) => Date.parse(c.at)));
  const byClogs = teams
    .flatMap((team) =>
      team.members.flatMap((name) => {
        const list = clogsByPlayer.get(rsnKey(name));
        return list ? [{ name, team, list }] : [];
      }),
    )
    // Who got there first goes first.
    .sort(
      (a, b) =>
        b.list.length - a.list.length || lastClog(a.list) - lastClog(b.list),
    );

  const notes = [
    isIncomplete && "Not every boss is counted for luck yet.",
    tileLucks.some(({ luck }) => luck.isEstimate) &&
      "Luck in raids and at group bosses is an estimate.",
    notInLuck.length > 0 && `Not counted for luck: ${notInLuck.join(", ")}.`,
    byClogs.length > 0 && "Collection logs are only known for players on RuneProfile.",
  ].filter((note) => note !== false);

  const dropRows = (list: Drop[]) =>
    list.map((drop) => (
      <DropRow
        key={drop.proof.id}
        drop={drop}
        itemName={itemName}
        showPlayer={false}
        onOpenLightbox={onOpenLightbox}
      />
    ));
  const luckOf = (l: Luck) => ({
    score: count(l.drops.length, "drop"),
    detail: `average is ${l.expected.toFixed(1)}`,
    renderMore: () => (
      <>
        <MoreLabel>Kills</MoreLabel>
        {l.bosses.filter(isWorthShowing).map((boss) => (
          <BossRow key={boss.metric} metric={boss.metric}>
            {killCount(boss)}
          </BossRow>
        ))}
        {l.drops.length > 0 && <MoreLabel>Drops</MoreLabel>}
        {dropRows(l.drops)}
      </>
    ),
  });
  const playerLuck = (p: PlayerLuck): StatEntry => ({
    ...player(p.name, p.team),
    ...luckOf(p),
  });

  const teamEntry = (team: BoardTeam) => ({
    key: String(team.id),
    name: team.name,
    sub: `${team.memberCount} members`,
    avatarUrl: null,
    team,
  });
  const hourRow = (boss: { metric: string; kills: number; hours: number }) => (
    <BossRow key={boss.metric} metric={boss.metric}>
      {killCount(boss)}, {boss.hours.toFixed(1)} hours
    </BossRow>
  );

  const byWorth = <T extends { drops: Drop[] }>(list: T[]) =>
    worthOf === null
      ? []
      : list
          .map((entry) => {
            const priced = entry.drops
              .map((drop) => ({ drop, gp: worthOf(drop) }))
              .sort((a, b) => b.gp - a.gp);
            const gp = priced.reduce((sum, d) => sum + d.gp, 0);
            return { ...entry, priced, gp };
          })
          .filter((entry) => entry.gp > 0)
          .sort((a, b) => b.gp - a.gp);
  const worthOfDrops = (entry: {
    gp: number;
    priced: { drop: Drop; gp: number }[];
  }) => ({
    score: formatGp(entry.gp),
    detail: `from ${count(entry.priced.length, "drop")}`,
    renderMore: () =>
      entry.priced
        .slice(0, MOST_VALUABLE)
        .map(({ drop, gp }) => (
          <DropRow
            key={drop.proof.id}
            drop={drop}
            itemName={itemName}
            showPlayer={false}
            worth={gp > 0 ? formatGp(gp) : "No price"}
            onOpenLightbox={onOpenLightbox}
          />
        )),
  });

  const unluckiest = [...luck.players].reverse();
  const everybody = teams.flatMap((team) =>
    team.members.map((name) => player(name, team)),
  );

  // In rows of three: what players did, their luck, and the teams. Account
  // progression comes last: it isn't part of the bingo.
  const stats: Stat[] = [
    {
      title: "Total GP earned",
      entries: byWorth(byDrops).map((p) => ({
        ...player(p.name, p.team),
        ...worthOfDrops(p),
      })),
    },
    {
      title: "Most drops",
      entries: byDrops.map((p) => ({
        ...player(p.name, p.team),
        score: count(p.drops.length, "drop"),
        renderMore: () => dropRows(p.drops),
      })),
    },
    {
      // Empty: no competition for this bingo on WOM, or no bosses.
      title: "Estimated hours bossed",
      entries: hours.flatMap((p) => {
        const team = teamByPlayer.get(rsnKey(p.name));
        if (!team) return [];
        return {
          ...player(p.name, team),
          score: `${p.hours.toFixed(1)} hours`,
          renderMore: () => p.bosses.map(hourRow),
        };
      }),
    },
    {
      title: "Luckiest player",
      entries: luck.players.filter((p) => p.score > 0.5).map(playerLuck),
      rest: luck.players.filter((p) => p.score <= 0.5).map(playerLuck),
    },
    {
      title: "Unluckiest player",
      entries: unluckiest.filter((p) => p.score < 0.5).map(playerLuck),
      rest: unluckiest.filter((p) => p.score >= 0.5).map(playerLuck),
    },
    {
      title: "Driest",
      entries: luck.players
        .flatMap((p) => (p.dry ? [{ ...p, dry: p.dry }] : []))
        .sort((a, b) => b.dry.expected - a.dry.expected)
        .map((p) => ({
          ...playerLuck(p),
          score: killCount(p.dry),
          // The rate is why 200 kills at one boss can beat 400 at another.
          detail: `${bossName(p.dry.metric)}, ${p.dry.expected.toFixed(1)}x rate`,
        })),
    },
    {
      title: "Total team GP earned",
      showLabel: "Show all teams",
      entries: byWorth(
        teams.map((team) => ({
          team,
          drops: drops.filter((d) => d.team === team),
        })),
      ).map((t) => ({ ...teamEntry(t.team), ...worthOfDrops(t) })),
    },
    {
      title: "Luckiest team",
      showLabel: "Show luckiest to unluckiest",
      entries: luck.teams.map((t) => ({ ...teamEntry(t.team), ...luckOf(t) })),
    },
    {
      title: "Account progression",
      entries: byClogs.map((p) => ({
        ...player(p.name, p.team),
        score: count(p.list.length, "new collection log"),
        renderMore: () =>
          [...p.list]
            .sort((a, b) => b.at.localeCompare(a.at))
            .map((clog) => (
              <ClogRow
                key={clog.itemId}
                clog={clog}
                itemName={itemName(clog.itemId)}
                proofUrl={clogProof(clog)}
                onOpenLightbox={onOpenLightbox}
              />
            )),
      })),
    },
  ].filter((stat) => stat.entries.length > 0);

  return (
    <div className="bingo-stats">
      <div className="bingo-stat-cards">
        {stats.map((stat) => (
          <StatCard
            key={stat.title}
            stat={stat}
            players={everybody}
            isOpen={openTitle === stat.title}
            onToggle={() =>
              setOpenTitle(openTitle === stat.title ? null : stat.title)
            }
          />
        ))}
      </div>
      {luck.players.length > 0 && notes.length > 0 && (
        <p className="bingo-stats-note">{notes.join(" ")}</p>
      )}
      {failed ? (
        <div className="admin-empty">
          Some stats can't be loaded right now. Refresh the page in a minute.
        </div>
      ) : (
        stats.length === 0 && <div className="admin-empty">No stats yet.</div>
      )}
    </div>
  );
}

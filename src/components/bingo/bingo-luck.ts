import type { DropData } from "../../data/drop-sources";
import type { BoardProof, BoardTeam, BoardTile } from "../../services/board";
import type { BossHours, KillsAround, PlayerHours } from "../../services/wom";
import { rsnKey } from "./bingo-helpers";
import { itemOf, type Drop } from "./bingo-drops";
import { tileLuck, type LuckRate } from "./tile-luck";

export interface BossLuck {
  metric: string;
  kills: number;
  expected: number;
}

export interface Luck {
  /** Newest first. */
  drops: Drop[];
  expected: number;
  /** 0 to 1: the share of people with these kills who'd have fewer drops. */
  score: number;
  bosses: BossLuck[];
}

export interface PlayerLuck extends Luck {
  name: string;
  team: BoardTeam;
  /** The boss with the most unlikely drops: all bosses together would hide
   * four drops in 30 kills behind average luck somewhere else. */
  best: (BossLuck & { drops: number; score: number }) | null;
  /** The boss with the most kills' worth of drops, and none to show for it. */
  dry: BossLuck | null;
}

export interface TeamLuck extends Luck {
  team: BoardTeam;
}

/** Everybody's kill counts around the moments something got full. */
export type KillsAt = Map<string, KillsAround>;

/** A second one of an item that counts once is still a drop somebody got. */
const isRealDrop = (p: BoardProof) =>
  p.status === "approved" || p.status === "duplicate";

/**
 * When the site stopped accepting this item from this team, or null if it
 * still does. Kills after that say nothing about luck: a drop from them can't
 * be uploaded, so it would look like there was none.
 */
function fullSince(tile: BoardTile, itemId: number): string | null {
  const lastOf = (itemIds: number[] | null) =>
    tile.proofs
      .filter(
        (p) =>
          isRealDrop(p) &&
          (itemIds === null || itemIds.includes(itemOf(p, tile) ?? -1)),
      )
      .map((p) => p.createdAt)
      .sort()
      .at(-1);
  const times: (string | undefined)[] = [];
  if (tile.status === "approved") times.push(lastOf(null));
  if (tile.approvedItemIds?.includes(itemId)) times.push(lastOf([itemId]));
  const rows = (tile.itemRequirementsStatus?.perItem ?? []).filter((r) =>
    r.itemIds.includes(itemId),
  );
  if (
    rows.length > 0 &&
    rows.every((r) => r.currentAmount >= r.requiredAmount)
  ) {
    times.push(lastOf(rows.flatMap((r) => r.itemIds)));
  }
  return times.filter((t) => t !== undefined).sort()[0] ?? null;
}

interface RatedItem extends LuckRate {
  tileId: number;
}

/** Every item with a known chance. One on two tiles counts for the first. */
function ratedItems(tiles: BoardTile[], data: DropData): RatedItem[] {
  const found = new Map<string, RatedItem>();
  for (const tile of tiles) {
    for (const rate of tileLuck(tile, data).rates) {
      const key = `${rate.metric}:${rate.itemId}`;
      if (!found.has(key)) found.set(key, { ...rate, tileId: tile.tileId });
    }
  }
  return [...found.values()];
}

/** The same as in api/_lib/bingo-hours.ts. */
const MOMENT_MS = 10 * 60 * 1000;

/** Rounded down, so what happens at about the same time is one question to WOM.
 * Whole hours were too rough: that lost somebody half their kills. */
const momentOf = (time: string) =>
  new Date(
    Math.floor(Date.parse(time) / MOMENT_MS) * MOMENT_MS,
  ).toISOString();

/** The moments, and bosses, that `bingoLuck` needs kill counts for. */
export function fullMoments(
  teams: BoardTeam[],
  data: DropData,
): { moment: string; metrics: string[] }[] {
  // Every team has the same tiles.
  const items = ratedItems(teams[0]?.tiles ?? [], data);
  const moments = new Map<string, Set<string>>();
  for (const team of teams) {
    for (const { tileId, itemId, metric } of items) {
      const tile = team.tiles.find((t) => t.tileId === tileId);
      const at = tile && fullSince(tile, itemId);
      if (!at) continue;
      const moment = momentOf(at);
      moments.set(moment, (moments.get(moment) ?? new Set()).add(metric));
    }
  }
  return [...moments]
    .map(([moment, metrics]) => ({ moment, metrics: [...metrics].sort() }))
    .sort((a, b) => a.moment.localeCompare(b.moment));
}

/**
 * WOM only knows somebody's kills now and then, so what they had at one moment
 * lies between two updates. The player gets the benefit of the doubt: with a
 * drop to show for it all the kills up to the next update count, so nobody
 * looks luckier than they were. Without one only those up to the last update
 * before, so nobody looks unlucky over kills that couldn't count.
 */
function killsUntil(
  boss: BossHours,
  around: [number | null, number | null] | undefined,
  hasDrop: boolean,
): number {
  const start = Math.max(0, boss.start);
  const [before, after] = around ?? [null, null];
  const kills = hasDrop ? (after ?? start + boss.kills) : (before ?? start);
  return Math.min(Math.max(0, kills - start), boss.kills);
}

/** How often you'd get fewer drops than this (and half of exactly this many),
 * when `expected` is normal. */
function luckScore(drops: number, expected: number): number {
  let chance = Math.exp(-expected);
  let fewer = 0;
  for (let i = 0; i < drops; i++) {
    fewer += chance;
    chance *= expected / (i + 1);
  }
  return fewer + chance / 2;
}

function toLuck(bosses: BossLuck[], drops: Drop[]): Luck {
  const expected = bosses.reduce((sum, b) => sum + b.expected, 0);
  return {
    drops: [...drops].sort((a, b) => b.time - a.time),
    expected,
    score: luckScore(drops.length, expected),
    bosses,
  };
}

function mergeBosses(bosses: BossLuck[]): BossLuck[] {
  const merged = new Map<string, BossLuck>();
  for (const b of bosses) {
    const known = merged.get(b.metric);
    merged.set(b.metric, {
      metric: b.metric,
      kills: (known?.kills ?? 0) + b.kills,
      expected: (known?.expected ?? 0) + b.expected,
    });
  }
  return [...merged.values()].sort((a, b) => b.expected - a.expected);
}

/** One drop on the first kill says little, however rare. */
const MIN_DROPS_AT_BEST = 2;

function bestBoss(
  bosses: BossLuck[],
  drops: Drop[],
  canDrop: (metric: string, drop: Drop) => boolean,
): PlayerLuck["best"] {
  return bosses
    .flatMap((boss) => {
      const its = drops.filter((d) => canDrop(boss.metric, d));
      if (its.length < MIN_DROPS_AT_BEST) return [];
      // A raid and its harder mode drop the same: nobody knows which it was.
      const from = bosses.filter((b) => its.some((d) => canDrop(b.metric, d)));
      const expected = from.reduce((sum, b) => sum + b.expected, 0);
      return {
        metric:
          from.find((b) => from.every((o) => o.metric.startsWith(b.metric)))
            ?.metric ?? boss.metric,
        kills: from.reduce((sum, b) => sum + b.kills, 0),
        expected,
        drops: its.length,
        score: luckScore(its.length, expected),
      };
    })
    .sort((a, b) => b.score - a.score)[0] ?? null;
}

export function bingoLuck(
  teams: BoardTeam[],
  players: PlayerHours[],
  killsAt: KillsAt,
  data: DropData,
): { teams: TeamLuck[]; players: PlayerLuck[] } {
  const items = ratedItems(teams[0]?.tiles ?? [], data);
  const byName = new Map(players.map((p) => [rsnKey(p.name), p]));

  const playerLuck = teams.flatMap((team) => {
    const tiles = new Map(team.tiles.map((t) => [t.tileId, t]));
    return team.members.flatMap((member): PlayerLuck[] => {
      const key = rsnKey(member);
      const known = byName.get(key);
      if (!known) return [];
      const dropsOf = (rated: RatedItem[]): Drop[] =>
        [...new Set(rated.map((r) => r.tileId))].flatMap((tileId) => {
          const tile = tiles.get(tileId);
          if (!tile) return [];
          const ids = rated.filter((r) => r.tileId === tileId);
          return tile.proofs
            .filter(
              (p) =>
                isRealDrop(p) &&
                rsnKey(p.submittedBy ?? "") === key &&
                ids.some((r) => r.itemId === itemOf(p, tile)),
            )
            .map((proof) => ({
              proof,
              tile,
              team,
              time: new Date(proof.createdAt).getTime(),
            }));
        });

      const bosses: BossLuck[] = [];
      const counted: RatedItem[] = [];
      for (const boss of known.bosses) {
        const rated = items.filter((r) => r.metric === boss.metric);
        const hasDrop = dropsOf(rated).length > 0;
        const kills = rated.map((r) => {
          const tile = tiles.get(r.tileId);
          const at = tile && fullSince(tile, r.itemId);
          const then = at ? killsAt.get(momentOf(at)) : undefined;
          // Not loaded yet means it was only just done, so all kills count.
          if (!then) return boss.kills;
          return killsUntil(boss, then[key]?.[boss.metric], hasDrop);
        });
        const expected = rated.reduce((s, r, i) => s + r.chance * kills[i], 0);
        if (expected === 0) continue;
        bosses.push({
          metric: boss.metric,
          kills: Math.max(...kills),
          expected,
        });
        counted.push(...rated);
      }
      if (bosses.length === 0) return [];
      bosses.sort((a, b) => b.expected - a.expected);
      // Only from bosses with kills: a drop is in right away, its kills once
      // WOM has updated the player. Until then it would come from nothing.
      const drops = dropsOf(counted);
      const canDrop = (metric: string, d: Drop) =>
        items.some(
          (r) => r.metric === metric && r.itemId === itemOf(d.proof, d.tile),
        );
      const dry = bosses.find((b) => !drops.some((d) => canDrop(b.metric, d)));
      return [
        {
          ...toLuck(bosses, drops),
          name: known.name,
          team,
          best: bestBoss(bosses, drops, canDrop),
          dry: dry ?? null,
        },
      ];
    });
  });

  const teamLuck = teams
    .map((team) => {
      const members = playerLuck.filter((p) => p.team.id === team.id);
      return {
        ...toLuck(
          mergeBosses(members.flatMap((p) => p.bosses)),
          members.flatMap((p) => p.drops),
        ),
        team,
      };
    })
    .filter((t) => t.expected > 0);

  const byLuck = (a: Luck, b: Luck) => b.score - a.score;
  return { teams: teamLuck.sort(byLuck), players: playerLuck.sort(byLuck) };
}

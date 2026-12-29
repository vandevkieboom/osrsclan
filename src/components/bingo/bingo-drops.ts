import type { BoardProof, BoardTeam, BoardTile } from "../../services/board";

export interface Drop {
  proof: BoardProof;
  tile: BoardTile;
  team: BoardTeam;
  time: number;
}

/** A tile with one item needs no choice, so older uploads may lack it. */
export const itemOf = (proof: BoardProof, tile: BoardTile): number | null =>
  proof.itemId ?? (tile.itemIds.length === 1 ? tile.itemIds[0] : null);

/** Every approved drop of every team, newest first. */
export function approvedDrops(teams: BoardTeam[]): Drop[] {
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

export interface PlayerDrops {
  key: string;
  name: string;
  avatarUrl: string | null;
  team: BoardTeam;
  /** Newest first. */
  drops: Drop[];
}

/** Most approved drops first; on a tie, whoever got there first. */
export function dropsPerPlayer(drops: Drop[]): PlayerDrops[] {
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

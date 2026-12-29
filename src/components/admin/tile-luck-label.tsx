import type { DropData } from "../../data/drop-sources";
import type { AdminTile } from "../../services/admin";
import { tileLuck } from "../bingo/tile-luck";

/** Only when the stats tab would get the luck on this tile wrong. */
export function TileLuckLabel({
  tile,
  data,
}: {
  tile: AdminTile;
  data: DropData;
}) {
  const itemIds = [
    ...new Set([
      ...tile.itemIds,
      ...(tile.itemRequirements ?? []).flatMap((r) => r.itemIds),
    ]),
  ];
  const { missing } = tileLuck({ ...tile, itemIds }, data);
  if (missing.length === 0) return null;
  return (
    <span className="admin-tile-luck">
      Drop rate missing, so luck is wrong: {missing.join(", ")}
    </span>
  );
}

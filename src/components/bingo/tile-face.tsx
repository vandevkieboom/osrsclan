import type { BoardTile } from "../../services/board";
import { initialsOf } from "./bingo-helpers";

export function TileFace({
  tile,
  isSelected,
  isUploading,
  onClick,
}: {
  tile: BoardTile;
  isSelected: boolean;
  isUploading: boolean;
  onClick: () => void;
}) {
  // Only who counts, or still might: not a rejection or an extra drop.
  const contributors = Array.from(
    tile.proofs
      .filter((p) => p.status === "approved" || p.status === "pending")
      .filter((p): p is typeof p & { submittedBy: string } => !!p.submittedBy)
      .reduce((map, p) => {
        if (!map.has(p.submittedBy))
          map.set(p.submittedBy, p.submittedByAvatarUrl);
        return map;
      }, new Map<string, string | null>()),
  );

  return (
    <button
      type="button"
      className={`bingo-tile bingo-tile--${tile.status}${isSelected ? " bingo-tile--selected" : ""}`}
      onClick={onClick}
      data-tooltip={tile.name}
    >
      {tile.status === "approved" && (
        <span className="bingo-tile-status bingo-tile-status--approved">✓</span>
      )}
      {tile.status === "pending" && (
        <span className="bingo-tile-status bingo-tile-status--pending">⏳</span>
      )}
      {tile.iconUrl ? (
        <img src={tile.iconUrl} alt="" className="bingo-tile-icon" />
      ) : (
        // Nothing could be derived (a manual tile with no item at all) — a
        // blank placeholder beats a broken <img>.
        <span className="bingo-tile-icon bingo-tile-icon--placeholder" aria-hidden="true" />
      )}
      {contributors.length >= 2 && (
        <div className="bingo-tile-avatars">
          {contributors.slice(0, 3).map(([name, avatarUrl]) =>
            avatarUrl ? (
              <img
                key={name}
                src={avatarUrl}
                alt=""
                className="bingo-tile-avatar"
              />
            ) : (
              <span key={name} className="bingo-tile-avatar">
                {initialsOf(name)}
              </span>
            ),
          )}
        </div>
      )}
      {tile.goalKind !== "item" && tile.status !== "approved" && (
        <span className="bingo-tile-fraction">
          {(tile.teamProgress ?? 0).toLocaleString()}/
          {(tile.goalTarget ?? 0).toLocaleString()}
        </span>
      )}
      {tile.goalKind === "item" &&
        tile.requiredCount > 1 &&
        tile.status !== "approved" && (
          <span className="bingo-tile-fraction">
            {tile.approvedCount}/{tile.requiredCount}
          </span>
        )}
      {isUploading && <span className="bingo-tile-uploading">Uploading…</span>}
    </button>
  );
}

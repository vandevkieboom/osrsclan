import { itemIconUrl, type BoardTeam } from "../../services/board";
import { itemOf, type Drop } from "./bingo-drops";
import { OTHER_ITEM_ICON_ID, OTHER_ITEM_NAME } from "./item-options";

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

export function DropRow({
  drop: { proof, tile, team },
  itemName,
  showPlayer,
  worth,
  onOpenLightbox,
}: {
  drop: Drop;
  itemName: (itemId: number) => string;
  showPlayer: boolean;
  /** Instead of the date. */
  worth?: string;
  onOpenLightbox: (url: string) => void;
}) {
  // A tile without a list of items has nothing better than its own name.
  const itemId = itemOf(proof, tile);
  const isOther = itemId === null && tile.itemIds.length > 0;
  const iconUrl =
    itemId !== null
      ? itemIconUrl(itemId)
      : isOther
        ? itemIconUrl(OTHER_ITEM_ICON_ID)
        : tile.iconUrl;
  const date = (
    <div className="bingo-detail-contributor-ts">
      {worth ?? new Date(proof.createdAt).toLocaleString()}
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
          {itemId !== null
            ? itemName(itemId)
            : isOther
              ? OTHER_ITEM_NAME
              : tile.name}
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

import type { BoardTeam } from "../../services/board";
import { useItemNames } from "../../hooks/useItemNames";
import { approvedDrops } from "./bingo-drops";
import { DropRow } from "./bingo-rows";

/** Fills whole rows of three. */
const LIST_LENGTH = 12;

/** What happened lately, under the team standings. */
export function LatestDrops({
  teams,
  onOpenLightbox,
}: {
  teams: BoardTeam[];
  onOpenLightbox: (url: string) => void;
}) {
  const drops = approvedDrops(teams).slice(0, LIST_LENGTH);
  const itemName = useItemNames(drops.length > 0);
  if (drops.length === 0) return null;
  return (
    <section className="bingo-latest">
      <h2 className="bingo-board-title">Latest drops</h2>
      <div className="bingo-latest-drops">
        {drops.map((drop) => (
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
  );
}

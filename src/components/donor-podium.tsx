import { Link } from "react-router-dom";
import type { Donor } from "../services/board";
import { CharacterView } from "./profile/character-view";

const TROPHIES = ["/trophy.png", "/trophy-silver.png", "/trophy-bronze.png"];
const PLACE_COUNT = 5;

/** The top donators as they look in the game, number one in the middle. */
export function DonorPodium({ donors }: { donors: Donor[] }) {
  return (
    <ol className="podium">
      {donors.slice(0, PLACE_COUNT).map((donor, i) => (
        <li key={donor.name} className={`podium-place--${i + 1}`}>
          <CharacterView rsn={donor.name} className="podium-character" />
          <div className="podium-block">
            {TROPHIES[i] ? (
              <img src={TROPHIES[i]} alt={`Place ${i + 1}`} />
            ) : (
              <span className="podium-number">#{i + 1}</span>
            )}
            <Link
              to={`/profile?rsn=${encodeURIComponent(donor.name)}`}
              className="podium-name"
            >
              {donor.name}
            </Link>
            <span className="podium-amount">
              {donor.donatedGp.toLocaleString()} GP
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}

import type { CSSProperties } from "react";
import { isChristmasSeason } from "./christmas";

const FLAKE_COUNT = 36;

// Fixed, evenly spread values instead of Math.random, so a re-render never
// makes the flakes jump. The multipliers only need to look unordered.
const FLAKES = Array.from({ length: FLAKE_COUNT }, (_, i) => {
  const spread = (step: number) => (i * step) % 1;
  const seconds = 16 + spread(0.7549) * 16;
  return {
    left: `${(spread(0.618) * 100).toFixed(1)}%`,
    "--size": `${(2 + spread(0.5698) * 3).toFixed(1)}px`,
    "--drift": `${(spread(0.381) * 80 - 40).toFixed(0)}px`,
    opacity: (0.35 + spread(0.4503) * 0.4).toFixed(2),
    animationDuration: `${seconds.toFixed(1)}s`,
    // Negative: the snow is already falling when the page opens.
    animationDelay: `-${(spread(0.8191) * seconds).toFixed(1)}s`,
  } as CSSProperties;
});

/** Slow snow behind the content of the page or the hero; see styles/christmas.css. */
export function Snow() {
  if (!isChristmasSeason()) return null;
  return (
    <div className="snow" aria-hidden="true">
      {FLAKES.map((style, i) => (
        <span key={i} className="snow-flake" style={style} />
      ))}
    </div>
  );
}

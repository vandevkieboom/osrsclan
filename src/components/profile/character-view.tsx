import { useEffect, useRef } from "react";
import { fetchCharacter } from "../../services/character";
import { parseCharacter } from "./character-model";
import { renderCharacter } from "./character-renderer";

/**
 * A player's 3D character, as they last saved it on RuneProfile, or the
 * standard one when they never did. Loads once it's (almost) on screen.
 */
export function CharacterView({
  rsn,
  className,
}: {
  rsn: string;
  className: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const abort = new AbortController();
    // A new canvas each time: a stopped one can't be drawn on again.
    const canvas = document.createElement("canvas");
    let stop: (() => void) | null = null;

    async function load() {
      const file = await fetchCharacter(rsn, abort.signal);
      const parts = await parseCharacter(file);
      if (abort.signal.aborted) return;
      boxRef.current?.append(canvas);
      stop = renderCharacter(canvas, parts);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        load().catch(() => {
          /* the page is complete without the character */
        });
      },
      { rootMargin: "300px" },
    );
    observer.observe(boxRef.current!);

    return () => {
      observer.disconnect();
      abort.abort();
      stop?.();
      canvas.remove();
    };
  }, [rsn]);

  return <div ref={boxRef} className={className} />;
}

import type { CharacterPart } from "./character-model";

/** The same for every copy of a cape: how its faces connect, and where each
    corner sits on the picture. */
interface LavaCape {
  image: string;
  /** How fast the lava flows. */
  scroll: number;
  /** The same number means the same point in space. */
  corners: number[];
  uvs: number[];
}

/** How bright newer character files make these capes. */
const CAPE_LIGHT = 128;
/** Keeps clothes from poking through; newer files use this number too. */
const CAPE_PRIORITY = 5;

function isSameShape(
  cape: LavaCape,
  faceCorners: number[],
  positions: Float32Array,
): boolean {
  if (cape.corners.length !== faceCorners.length) return false;
  const points = new Map<number, string>();
  return cape.corners.every((corner, i) => {
    const at = faceCorners[i] * 3;
    const point = positions.slice(at, at + 3).join();
    if (!points.has(corner)) points.set(corner, point);
    return points.get(corner) === point;
  });
}

/**
 * Older character files have one flat colour where the game shows moving lava,
 * on fire capes and infernal capes. This puts the lava back.
 */
export async function restoreLavaCape(
  character: CharacterPart,
): Promise<CharacterPart[]> {
  const { indices, positions, colors } = character;
  const cornersByColor = new Map<string, number[]>();
  for (let i = 0; i < indices.length; i += 3) {
    const face = [...indices.slice(i, i + 3)];
    const [a, b, c] = face.map((corner) =>
      colors.slice(corner * 4, corner * 4 + 3).join(),
    );
    if (a !== b || b !== c) continue;
    const corners = cornersByColor.get(a) ?? [];
    corners.push(...face);
    cornersByColor.set(a, corners);
  }

  const { default: capes } = await import("../../data/lava-capes.json");
  for (const faceCorners of cornersByColor.values()) {
    const cape = capes.find((c) => isSameShape(c, faceCorners, positions));
    if (!cape) continue;

    const response = await fetch(`/capes/${cape.image}.png`);
    if (!response.ok) break;
    const capeCorners = new Set(faceCorners);
    return [
      { ...character, indices: indices.filter((i) => !capeCorners.has(i)) },
      {
        ...character,
        indices: Uint16Array.from(faceCorners, (_, i) => i),
        positions: Float32Array.from(
          faceCorners.flatMap((i) => [...positions.slice(i * 3, i * 3 + 3)]),
        ),
        colors: new Uint8Array(faceCorners.length * 4).map((_, i) =>
          i % 4 === 3 ? 255 : CAPE_LIGHT,
        ),
        uvs: Float32Array.from(cape.uvs),
        priorities: new Float32Array(faceCorners.length).fill(CAPE_PRIORITY),
        texture: await response.blob(),
        scroll: [0, cape.scroll],
      },
    ];
  }
  return [character];
}

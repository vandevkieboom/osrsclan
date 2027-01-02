// Reads the 3D characters RuneProfile hands out: GLB, or PLY for members who
// last updated theirs with an older version of the plugin.

import { restoreLavaCape } from "./lava-capes";

export interface CharacterPart {
  indices: Uint16Array | Uint32Array;
  positions: Float32Array;
  /** RGBA, 0-255. */
  colors: Uint8Array;
  uvs: Float32Array | null;
  /** Draw order of faces that lie on top of each other. */
  priorities: Float32Array | Uint8Array | Uint16Array | null;
  isTransparent: boolean;
  texture: Blob | null;
  /** Textures that move, like the lava on an infernal cape. */
  scroll: [number, number];
}

interface Gltf {
  accessors: {
    bufferView: number;
    byteOffset?: number;
    componentType: number;
    count: number;
    type: string;
  }[];
  bufferViews: { byteOffset?: number; byteLength: number }[];
  images?: { bufferView: number; mimeType: string }[];
  materials: {
    alphaMode?: string;
    pbrMetallicRoughness?: { baseColorTexture?: { index: number } };
    extras?: { runeprofile?: { scrollU?: number; scrollV?: number } };
  }[];
  meshes: {
    primitives: {
      indices: number;
      material: number;
      attributes: Record<string, number | undefined>;
    }[];
  }[];
  textures?: { source: number }[];
}

const GLB_MAGIC = 0x46546c67;
const NUMBERS_PER_TYPE: Record<string, number> = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
};

function readGlb(buffer: ArrayBuffer): CharacterPart[] {
  const jsonLength = new DataView(buffer).getUint32(12, true);
  const gltf = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)),
  ) as Gltf;
  const binaryStart = 28 + jsonLength;

  function read(accessorIndex: number) {
    const accessor = gltf.accessors[accessorIndex];
    const view = gltf.bufferViews[accessor.bufferView];
    const start =
      binaryStart + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const length = accessor.count * NUMBERS_PER_TYPE[accessor.type];
    switch (accessor.componentType) {
      case 5126:
        return new Float32Array(buffer.slice(start, start + length * 4));
      case 5125:
        return new Uint32Array(buffer.slice(start, start + length * 4));
      case 5123:
        return new Uint16Array(buffer.slice(start, start + length * 2));
      default:
        return new Uint8Array(buffer.slice(start, start + length));
    }
  }

  function readTexture(textureIndex: number): Blob {
    const image = gltf.images![gltf.textures![textureIndex].source];
    const view = gltf.bufferViews[image.bufferView];
    const start = binaryStart + (view.byteOffset ?? 0);
    return new Blob([buffer.slice(start, start + view.byteLength)], {
      type: image.mimeType,
    });
  }

  return gltf.meshes[0].primitives.map(({ indices, material, attributes }) => {
    const { alphaMode, pbrMetallicRoughness, extras } =
      gltf.materials[material];
    const texture = pbrMetallicRoughness?.baseColorTexture;
    const { TEXCOORD_0: uv, _PRIORITY: priority } = attributes;
    return {
      indices: read(indices) as Uint16Array | Uint32Array,
      positions: read(attributes.POSITION!) as Float32Array,
      colors: read(attributes.COLOR_0!) as Uint8Array,
      uvs: uv === undefined ? null : (read(uv) as Float32Array),
      priorities:
        priority === undefined ? null : (read(priority) as Float32Array),
      isTransparent: alphaMode === "BLEND",
      texture: texture ? readTexture(texture.index) : null,
      scroll: [
        extras?.runeprofile?.scrollU ?? 0,
        extras?.runeprofile?.scrollV ?? 0,
      ],
    };
  });
}

const PLY_VERTEX_BYTES = 9;
const PLY_FACE_BYTES = 7;
/** Older files also hold faces the game never shows, in these colours. */
const HIDDEN_FACE_COLORS = "0,0,1,0,0,1,255,248,248";

function readPly(buffer: ArrayBuffer): CharacterPart {
  const view = new DataView(buffer);
  const header = new TextDecoder("latin1").decode(
    new Uint8Array(buffer, 0, Math.min(800, buffer.byteLength)),
  );
  const vertexCount = Number(/element vertex (\d+)/.exec(header)?.[1]);
  const faceCount = Number(/element face (\d+)/.exec(header)?.[1]);
  // The header can have Windows line endings, so look for the newline itself.
  const verticesStart = header.indexOf("\n", header.indexOf("end_header")) + 1;
  const facesStart = verticesStart + vertexCount * PLY_VERTEX_BYTES;
  if (!vertexCount || !faceCount || !verticesStart) {
    throw new Error("Unknown character file");
  }

  const positions = new Float32Array(vertexCount * 3);
  const colors = new Uint8Array(vertexCount * 4);
  for (let i = 0; i < vertexCount; i++) {
    const at = verticesStart + i * PLY_VERTEX_BYTES;
    // Height is the third number here, and the second in a GLB.
    positions[i * 3] = view.getInt16(at, true);
    positions[i * 3 + 1] = view.getInt16(at + 4, true);
    positions[i * 3 + 2] = -view.getInt16(at + 2, true);
    for (let c = 0; c < 3; c++) colors[i * 4 + c] = view.getUint8(at + 6 + c);
    colors[i * 4 + 3] = 255;
  }

  const indices: number[] = [];
  for (let i = 0; i < faceCount; i++) {
    const at = facesStart + i * PLY_FACE_BYTES;
    const face = [1, 3, 5].map((offset) => view.getUint16(at + offset, true));
    const faceColors = face.flatMap((corner) => [
      ...colors.slice(corner * 4, corner * 4 + 3),
    ]);
    if (faceColors.join() !== HIDDEN_FACE_COLORS) indices.push(...face);
  }

  return {
    indices: Uint16Array.from(indices),
    positions,
    colors,
    uvs: null,
    priorities: null,
    isTransparent: false,
    texture: null,
    scroll: [0, 0],
  };
}

export async function parseCharacter(
  buffer: ArrayBuffer,
): Promise<CharacterPart[]> {
  const isGlb = new DataView(buffer).getUint32(0, true) === GLB_MAGIC;
  return isGlb ? readGlb(buffer) : restoreLavaCape(readPly(buffer));
}

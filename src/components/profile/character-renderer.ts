import type { CharacterPart } from "./character-model";

const VERTEX_SHADER = `
attribute vec3 position;
attribute vec4 color;
attribute vec2 uv;
attribute float priority;
uniform vec2 turn;
uniform vec2 zoom;
uniform float middle;
uniform vec2 scroll;
varying vec4 vColor;
varying vec2 vUv;
void main() {
  vec3 p = vec3(position.x, position.y - middle, position.z);
  p = vec3(p.x * turn.x + p.z * turn.y, p.y, p.z * turn.x - p.x * turn.y);
  p = vec3(p.x, p.y * 0.985 - p.z * 0.17, p.y * 0.17 + p.z * 0.985);
  float w = 900.0 - p.z;
  float depth = -p.z * 0.001 - priority * 0.0006;
  gl_Position = vec4(p.x * zoom.x * 900.0, p.y * zoom.y * 900.0, depth * w, w);
  vColor = color;
  vUv = uv + scroll;
}`;

const FRAGMENT_SHADER = `
precision mediump float;
varying vec4 vColor;
varying vec2 vUv;
uniform sampler2D image;
uniform bool hasImage;
void main() {
  vec4 color = vColor;
  if (hasImage) {
    vec4 texel = texture2D(image, vUv);
    if (texel.a < 0.5) discard;
    color.rgb *= texel.rgb;
  }
  gl_FragColor = vec4(color.rgb * color.a, color.a);
}`;

/** How far it sways to both sides by itself, in radians. */
const SWAY = 0.45;
// Everyone gets the same size, like in the game: from the feet to a bit above
// the head. That leaves room for a raised sword; the top of a longer weapon
// falls outside the picture.
const FEET = -15;
const TOP = 243;
/** Anything lower is an animal or an object, which fills the picture instead. */
const LOWEST_PERSON = 100;

interface DrawablePart extends Omit<CharacterPart, "texture"> {
  buffers: {
    indices: WebGLBuffer;
    positions: WebGLBuffer;
    colors: WebGLBuffer;
    uvs: WebGLBuffer | null;
    priorities: WebGLBuffer | null;
  };
  hasTexture: boolean;
  /** Null until the image is decoded. */
  texture: WebGLTexture | null;
}

/** The space a character takes up on screen while it sways. */
function measure(parts: CharacterPart[]) {
  let bottom = Infinity;
  let top = -Infinity;
  let halfWidth = 1;
  let height = 0;
  for (const angle of [-SWAY, -SWAY / 2, 0, SWAY / 2, SWAY]) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (const { indices, positions } of parts) {
      for (const i of indices) {
        const x = positions[i * 3];
        const y = positions[i * 3 + 1];
        const z = positions[i * 3 + 2];
        const depth = z * cos - x * sin;
        const nearness = 900 / (900 - (y * 0.17 + depth * 0.985));
        const screenY = (y * 0.985 - depth * 0.17) * nearness;
        halfWidth = Math.max(halfWidth, Math.abs(x * cos + z * sin) * nearness);
        bottom = Math.min(bottom, screenY);
        top = Math.max(top, screenY);
        height = Math.max(height, y);
      }
    }
  }
  return height > LOWEST_PERSON
    ? { bottom: FEET, top: TOP, halfWidth: 1 }
    : { bottom, top, halfWidth };
}

/**
 * Draws a slowly swaying character that can be turned by dragging. Returns a
 * function that stops it, or null when the browser can't draw in 3D.
 */
export function renderCharacter(
  canvas: HTMLCanvasElement,
  parts: CharacterPart[],
): (() => void) | null {
  const context = canvas.getContext("webgl", { alpha: true, antialias: true });
  if (!context) return null;
  const gl = context;

  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX_SHADER],
    [gl.FRAGMENT_SHADER, FRAGMENT_SHADER],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const attribute = (name: string) => gl.getAttribLocation(program, name);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const attributes = {
    position: attribute("position"),
    color: attribute("color"),
    uv: attribute("uv"),
    priority: attribute("priority"),
  };
  const uniforms = {
    turn: uniform("turn"),
    zoom: uniform("zoom"),
    middle: uniform("middle"),
    scroll: uniform("scroll"),
    hasImage: uniform("hasImage"),
  };

  let isStopped = false;

  function createBuffer(
    data: AllowSharedBufferSource,
    target: number = gl.ARRAY_BUFFER,
  ) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(target, buffer);
    gl.bufferData(target, data, gl.STATIC_DRAW);
    return buffer;
  }

  async function loadTexture(part: DrawablePart, image: Blob) {
    const bitmap = await createImageBitmap(image, {
      premultiplyAlpha: "none",
    });
    if (isStopped) return;
    const isPowerOfTwo = (size: number) => (size & (size - 1)) === 0;
    const wrap =
      isPowerOfTwo(bitmap.width) && isPowerOfTwo(bitmap.height)
        ? gl.REPEAT
        : gl.CLAMP_TO_EDGE;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    part.texture = texture;
  }

  const drawables = parts
    .map(({ texture, ...part }): DrawablePart => {
      const drawable: DrawablePart = {
        ...part,
        buffers: {
          indices: createBuffer(part.indices, gl.ELEMENT_ARRAY_BUFFER),
          positions: createBuffer(part.positions),
          colors: createBuffer(part.colors),
          uvs: part.uvs && createBuffer(part.uvs),
          priorities: part.priorities && createBuffer(part.priorities),
        },
        hasTexture: texture !== null,
        texture: null,
      };
      if (texture) {
        loadTexture(drawable, texture).catch(() => {
          // A part without its image still has its own colours.
          drawable.hasTexture = false;
        });
      }
      return drawable;
    })
    // See-through parts go over the rest.
    .sort((a, b) => Number(a.isTransparent) - Number(b.isTransparent));

  function bindAttribute(
    location: number,
    buffer: WebGLBuffer | null,
    size: number,
    data: CharacterPart["priorities"] = null,
  ) {
    if (!buffer) {
      gl.disableVertexAttribArray(location);
      gl.vertexAttrib4f(location, 0, 0, 0, 0);
      return;
    }
    const isBytes = data instanceof Uint8Array;
    const type = isBytes
      ? gl.UNSIGNED_BYTE
      : data instanceof Uint16Array
        ? gl.UNSIGNED_SHORT
        : gl.FLOAT;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, type, isBytes && size > 1, 0, 0);
  }

  const size = measure(parts);
  const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const startedAt = performance.now();
  let drag: { x: number; turned: number } | null = null;
  let turned = 0;
  let frame = 0;

  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    const scale = Math.min(2, devicePixelRatio || 1);
    const width = Math.round(canvas.clientWidth * scale);
    const height = Math.round(canvas.clientHeight * scale);
    if (!width || !height) return;
    const { top, bottom } = canvas.getBoundingClientRect();
    if (bottom < 0 || top > innerHeight) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const seconds = isStill ? 0 : (now - startedAt) / 1000;
    const angle = turned + (drag ? 0 : Math.sin(seconds * 0.5) * SWAY);
    const visibleHeight = Math.max(
      (size.top - size.bottom) * 1.045,
      (size.halfWidth * 2.03 * height) / width,
      75,
    );
    const zoom = 2 / visibleHeight;
    gl.uniform2f(uniforms.turn, Math.cos(angle), Math.sin(angle));
    gl.uniform2f(uniforms.zoom, (zoom * height) / width, zoom);
    gl.uniform1f(uniforms.middle, size.bottom + visibleHeight * 0.478);

    for (const part of drawables) {
      if (part.hasTexture && !part.texture) continue;
      if (part.isTransparent) gl.enable(gl.BLEND);
      else gl.disable(gl.BLEND);
      gl.depthMask(!part.isTransparent);
      const { buffers, scroll } = part;
      bindAttribute(attributes.position, buffers.positions, 3);
      bindAttribute(attributes.color, buffers.colors, 4, part.colors);
      bindAttribute(attributes.uv, buffers.uvs, 2);
      bindAttribute(
        attributes.priority,
        buffers.priorities,
        1,
        part.priorities,
      );
      gl.uniform1i(uniforms.hasImage, part.texture ? 1 : 0);
      gl.uniform2f(
        uniforms.scroll,
        (scroll[0] * seconds) % 1,
        (scroll[1] * seconds) % 1,
      );
      if (part.texture) gl.bindTexture(gl.TEXTURE_2D, part.texture);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.indices);
      gl.drawElements(
        gl.TRIANGLES,
        part.indices.length,
        part.indices instanceof Uint32Array
          ? gl.UNSIGNED_INT
          : gl.UNSIGNED_SHORT,
        0,
      );
    }
  }

  // Only needed by characters with more than 65,535 points.
  gl.getExtension("OES_element_index_uint");

  canvas.addEventListener("pointerdown", (e) => {
    drag = { x: e.clientX, turned };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (drag) turned = drag.turned + (e.clientX - drag.x) * 0.012;
  });
  const endDrag = () => {
    drag = null;
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  frame = requestAnimationFrame(draw);
  return () => {
    isStopped = true;
    cancelAnimationFrame(frame);
    // Browsers only allow a handful of these at the same time.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
}

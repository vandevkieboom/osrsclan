import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { proofImageUrl } from "../../services/board";

const MAX_ZOOM = 6;
/** One click on the screenshot. */
const CLICK_ZOOM = 2.5;
const BUTTON_STEP = 1.5;
/** Less than this between pressing and letting go is still a click. */
const DRAG_PX = 5;

interface View {
  zoom: number;
  /** How far the middle of the screenshot is from the middle of the screen. */
  x: number;
  y: number;
}

interface Point {
  x: number;
  y: number;
}

const FITTED: View = { zoom: 1, x: 0, y: 0 };

const middleOf = (points: Point[]): Point => ({
  x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
  y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
});

const spreadOf = ([a, b]: Point[]) =>
  b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;

/** A screenshot as large as the screen allows, however small the game window
 * was. Zooms with a click, the wheel, two fingers or the buttons. */
export function Lightbox({
  url,
  onClose,
}: {
  url: string;
  onClose: () => void;
}) {
  const backdrop = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const dragged = useRef(0);
  const [view, setView] = useState(FITTED);
  const [ratio, setRatio] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  /** Keeps `from` on the screenshot under the pointer, now at `to`. */
  const zoomBy = (factor: number, from?: Point, to = from) => {
    const img = image.current;
    if (!img) return;
    const middle = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const start = from ?? middle;
    const end = to ?? middle;
    // Never further than its edge.
    const within = (offset: number, size: number, screen: number) => {
      const room = Math.max(0, (size - screen) / 2);
      return Math.min(room, Math.max(-room, offset));
    };
    setView((v) => {
      const zoom = Math.min(MAX_ZOOM, Math.max(1, v.zoom * factor));
      const moved = (axis: "x" | "y") =>
        end[axis] -
        middle[axis] -
        ((start[axis] - middle[axis] - v[axis]) * zoom) / v.zoom;
      return {
        zoom,
        x: within(moved("x"), img.offsetWidth * zoom, window.innerWidth),
        y: within(moved("y"), img.offsetHeight * zoom, window.innerHeight),
      };
    });
  };

  // React's own wheel handler can't stop the page behind it from scrolling.
  useEffect(() => {
    const el = backdrop.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomBy(Math.exp(-e.deltaY * (e.deltaMode === 0 ? 0.002 : 0.06)), {
        x: e.clientX,
        y: e.clientY,
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "+" || e.key === "=") zoomBy(BUTTON_STEP);
      if (e.key === "-") zoomBy(1 / BUTTON_STEP);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const onPointerDown = (e: PointerEvent) => {
    if (pointers.current.size === 0) dragged.current = 0;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerMove = (e: PointerEvent) => {
    const known = pointers.current;
    if (!known.has(e.pointerId)) return;
    const before = [...known.values()];
    known.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const after = [...known.values()];
    const from = middleOf(before);
    const to = middleOf(after);
    dragged.current +=
      Math.hypot(to.x - from.x, to.y - from.y) +
      Math.abs(spreadOf(after) - spreadOf(before));
    const factor = spreadOf(before) ? spreadOf(after) / spreadOf(before) : 1;
    zoomBy(factor, from, to);
  };
  const onPointerEnd = (e: PointerEvent) => {
    pointers.current.delete(e.pointerId);
  };

  const onClick = (e: MouseEvent) => {
    if (dragged.current > DRAG_PX) return;
    if (e.target !== image.current) return onClose();
    if (view.zoom > 1) return setView(FITTED);
    zoomBy(CLICK_ZOOM, { x: e.clientX, y: e.clientY });
  };

  return (
    <div
      ref={backdrop}
      className="bingo-lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Screenshot"
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onPointerLeave={(e) => {
        // Dragged out of the window: letting go isn't a click.
        if (pointers.current.has(e.pointerId)) dragged.current = Infinity;
        onPointerEnd(e);
      }}
    >
      {failed ? (
        <p>This screenshot can't be loaded.</p>
      ) : (
        <img
          ref={image}
          src={proofImageUrl(url, "full")}
          alt=""
          draggable={false}
          className={`bingo-lightbox-img${view.zoom > 1 ? " zoomed" : ""}`}
          style={
            {
              "--ratio": ratio ?? 1,
              visibility: ratio ? "visible" : "hidden",
              transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`,
            } as CSSProperties
          }
          onLoad={({ currentTarget: img }) =>
            setRatio(img.naturalWidth / img.naturalHeight)
          }
          onError={() => setFailed(true)}
        />
      )}
      <div
        className="bingo-lightbox-buttons"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Zoom out"
          disabled={view.zoom <= 1}
          onClick={() => zoomBy(1 / BUTTON_STEP)}
        >
          −
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          disabled={view.zoom >= MAX_ZOOM}
          onClick={() => zoomBy(BUTTON_STEP)}
        >
          +
        </button>
        <button type="button" aria-label="Close" onClick={onClose}>
          ✕
        </button>
      </div>
    </div>
  );
}

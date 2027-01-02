import { useEffect, useRef } from "react";

const COUNT = 34;

/** Specks of light that slowly float up around a boss. */
export function BossSpecks({ color }: { color: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const width = (canvas.width = canvas.clientWidth);
    const height = (canvas.height = canvas.clientHeight);
    const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const specks = Array.from({ length: COUNT }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      speed: 0.12 + Math.random() * 0.28,
      radius: 0.7 + Math.random() * 1.3,
      phase: Math.random() * 7,
    }));
    let frame = 0;

    function draw() {
      context!.clearRect(0, 0, width, height);
      context!.fillStyle = color;
      for (const speck of specks) {
        speck.phase += 0.02;
        speck.x += Math.sin(speck.phase) * 0.25;
        speck.y -= speck.speed;
        if (speck.y < -12) speck.y = height + 12;
        context!.globalAlpha =
          (0.35 + 0.35 * Math.sin(speck.phase * 1.7)) *
          Math.max(0, Math.min(1, speck.y / height + 0.25));
        context!.beginPath();
        context!.arc(speck.x, speck.y, speck.radius, 0, Math.PI * 2);
        context!.fill();
      }
      if (!isStill) frame = requestAnimationFrame(draw);
    }
    draw();
    return () => cancelAnimationFrame(frame);
  }, [color]);

  return <canvas ref={canvasRef} className="times-specks" />;
}

import type { PointerEvent } from "react";
import { getBossScene, type TimedBoss } from "../../data/boss-times";
import { BossSpecks } from "./boss-specks";

/** The boss in front of a background in its own colour. */
export function BossScene({ boss, name }: { boss: TimedBoss; name: string }) {
  const scene = getBossScene(boss);

  // The boss and the background move a little against each other.
  function followMouse(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5;
    const y = (e.clientY - box.top) / box.height - 0.5;
    e.currentTarget.style.setProperty("--x", x.toFixed(3));
    e.currentTarget.style.setProperty("--y", y.toFixed(3));
  }

  return (
    <div className="times-scene" onPointerMove={followMouse}>
      <div className="times-background">
        <div
          key={scene.id}
          style={{ backgroundImage: `url(${scene.backgroundUrl})` }}
        />
      </div>
      <div className="times-shade" />
      <div className="times-boss">
        <img key={scene.id} src={scene.pictureUrl} alt="" />
      </div>
      <BossSpecks color={scene.color} />
      <h2 className="times-boss-name">{name}</h2>
    </div>
  );
}

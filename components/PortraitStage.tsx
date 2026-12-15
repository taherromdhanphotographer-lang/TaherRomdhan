"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";
import styles from "./About.module.css";

/**
 * The portrait scene in About: a small 3D stage that leans towards the pointer. It only sets two CSS
 * variables, --mx and --my (the pointer's position over the scene, -0.5 to 0.5); About.module.css
 * reads them to tilt the card and shift the layers. Touch and keyboard users get the still scene.
 */
export default function PortraitStage({ children }: { children: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch") return;
    const node = stage.current;
    if (!node) return;
    const { clientX, clientY } = event;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const box = node.getBoundingClientRect();
      node.style.setProperty("--mx", ((clientX - box.left) / box.width - 0.5).toFixed(3));
      node.style.setProperty("--my", ((clientY - box.top) / box.height - 0.5).toFixed(3));
    });
  };

  const leave = () => {
    cancelAnimationFrame(frame.current);
    stage.current?.style.setProperty("--mx", "0");
    stage.current?.style.setProperty("--my", "0");
  };

  return (
    <div ref={stage} className={styles.stage} onPointerMove={move} onPointerLeave={leave}>
      <div className={styles.tilt}>{children}</div>
      <span className={styles.glare} aria-hidden="true" />
    </div>
  );
}

"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useI18n } from "./I18nProvider";
import styles from "./About.module.css";

/** How long the "Captured" label stays up after a shot, in ms. */
const LABEL_MS = 1800;

/**
 * The portrait scene in About: a small 3D stage that leans towards the pointer. It only sets two CSS
 * variables, --mx and --my (the pointer's position over the scene, -0.5 to 0.5); About.module.css
 * reads them to tilt the card and shift the layers. Touch and keyboard users get the still scene.
 *
 * The lens on the corner is a real button: pressing it "takes a shot". The stage gets a data-shot
 * attribute (removed and set again on every press, so the animations restart even when pressed in
 * quick succession), and the CSS does the rest: viewfinder corners, a soft flash over the photograph,
 * the photograph settling, the lens ring turning. `lens` is the drawing of the lens itself, which
 * About.tsx (a server component) passes in.
 */
export default function PortraitStage({ children, lens }: { children: ReactNode; lens: ReactNode }) {
  const { t } = useI18n();
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const timer = useRef(0);
  const [captured, setCaptured] = useState(false);

  useEffect(() => () => window.clearTimeout(timer.current), []);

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

  const shoot = () => {
    const node = stage.current;
    if (!node) return;
    node.removeAttribute("data-shot");
    // Reading a layout property makes the browser notice the attribute is gone, so setting it again
    // starts every animation from the top.
    void node.offsetWidth;
    node.setAttribute("data-shot", "");

    setCaptured(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCaptured(false), LABEL_MS);
  };

  return (
    <div ref={stage} className={styles.stage} onPointerMove={move} onPointerLeave={leave}>
      <div className={styles.tilt}>
        {children}

        {/* What a shot looks like: a flash over the photograph, and the corners of a viewfinder. */}
        <span className={styles.flash} aria-hidden="true" />
        <span className={styles.finder} aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>

        <div className={styles.lens}>
          <button type="button" className={styles.lensButton} onClick={shoot} aria-label={t.about.lensLabel}>
            {lens}
          </button>
          <span className={`mono keep-case ${styles.lensTip}`} data-on={captured ? "" : undefined} aria-hidden="true">
            {captured ? t.about.lensCaptured : t.about.lensTip}
          </span>
          <span className="sr-only" role="status">
            {captured ? t.about.lensStatus : ""}
          </span>
        </div>
      </div>
      <span className={styles.glare} aria-hidden="true" />
    </div>
  );
}

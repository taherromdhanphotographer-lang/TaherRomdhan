"use client";

import Image from "./MediaImage";
import { useEffect, useState, type CSSProperties } from "react";
import styles from "./PhotoDrift.module.css";

/** How long each photograph is the main one, in milliseconds. */
const STEP_MS = 8000;
/** How long one photograph takes to fade into the next. */
const FADE_MS = 1800;

type Props = {
  /** The photographs' paths, in the order they pass by. They come round again when the last has gone. */
  photos: string[];
  /** Nothing moves (and nothing is drawn) while something covers the page, such as the player. */
  paused?: boolean;
};

/**
 * The client's photographs, passing by slowly behind the page: each one fades in, drifts and zooms a
 * little, and fades into the next. It is dimmed, so the words in front stay easy to read. Only the
 * photograph on show, the one before it (still fading out) and the one after it (already loaded,
 * waiting) are in the page at any time.
 */
export default function PhotoDrift({ photos, paused = false }: Props) {
  const [at, setAt] = useState(0);
  const many = photos.length > 1;

  useEffect(() => {
    if (!many || paused) return;
    // Those who ask for less motion see one still photograph.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setAt((n) => n + 1), STEP_MS);
    return () => window.clearInterval(timer);
  }, [many, paused]);

  if (photos.length === 0 || paused) return null;

  // The one before, the one on show, and the one next (not for a single photograph).
  const layers = [at - 1, at, at + 1].filter((index) => index >= 0 && (many || index === 0));

  return (
    <div className={styles.drift} style={{ "--step": `${STEP_MS}ms`, "--fade": `${FADE_MS}ms` } as CSSProperties} aria-hidden="true">
      {layers.map((index) => (
        <div key={index} className={styles.slide} data-state={index < at ? "past" : index === at ? "current" : "next"} style={{ "--dir": index % 2 === 0 ? 1 : -1 } as CSSProperties}>
          <Image src={photos[index % photos.length]} alt="" fill sizes="70vw" style={{ objectFit: "cover" }} priority={index === 0} />
        </div>
      ))}
      <div className={styles.shade} />
    </div>
  );
}

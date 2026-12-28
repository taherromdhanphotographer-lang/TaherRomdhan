import type { CSSProperties } from "react";
import styles from "./Ambient.module.css";

/**
 * The moving background of a home page section, all in fine gold lines on warm light:
 * "arches" spread like ripples (the arches of the photographs), "waves" roll slowly across,
 * and "threads" (the line of the logo) carry a light along them.
 * CSS only, decoration only. The section holding it needs `position: relative` and `isolation: isolate`.
 */
export default function Ambient({ variant }: { variant: "arches" | "waves" | "threads" }) {
  return (
    <div className={styles.ambient} data-ambient="" aria-hidden="true">
      <span className={`${styles.glow} ${styles.glowA}`} />
      <span className={`${styles.glow} ${styles.glowB}`} />

      {variant === "arches" &&
        ["12%", "88%"].map((x, side) => (
          <span key={x} className={styles.arches} style={{ left: x }}>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={styles.arch} style={{ animationDelay: `${-i * 4 - side * 2}s` }} />
            ))}
          </span>
        ))}

      {variant === "waves" &&
        WAVES.map((wave, i) => (
          <svg
            key={i}
            className={styles.wave}
            style={{ top: wave.top, animationDuration: `${wave.seconds}s`, animationDirection: i % 2 ? "reverse" : "normal" }}
            viewBox="0 0 2880 200"
            preserveAspectRatio="none"
          >
            <path d={WAVE} fill="none" stroke="currentColor" opacity="0.45" vectorEffect="non-scaling-stroke" />
          </svg>
        ))}

      {variant === "threads" && (
        <svg className={styles.threads} viewBox="0 0 1440 600" preserveAspectRatio="none" fill="none" stroke="currentColor">
          {THREADS.map((d, i) => (
            <g key={d}>
              <path d={d} className={styles.thread} vectorEffect="non-scaling-stroke" />
              <path d={d} className={styles.light} pathLength={1000} style={{ animationDelay: `${-i * 3.7}s` }} />
            </g>
          ))}
        </svg>
      )}

      {variant !== "waves" &&
        SPARKS.map(([x, y], i) => (
          <span key={i} className={styles.spark} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${-i * 1.3}s` }} />
        ))}
    </div>
  );
}

/** Four equal swells, twice as wide as the section: sliding it by half loops with no seam. */
const WAVE = "M0 100 C 240 20, 480 20, 720 100 S 1200 180, 1440 100 S 1920 20, 2160 100 S 2640 180, 2880 100";

const WAVES = [
  { top: "26%", seconds: 26 },
  { top: "44%", seconds: 19 },
  { top: "60%", seconds: 33 },
];

const THREADS = [
  "M-40 70 C 260 10, 520 110, 820 60 S 1280 0, 1480 80",
  "M-40 330 C 240 430, 500 190, 780 300 S 1200 470, 1480 320",
  "M-40 500 C 320 380, 640 580, 940 470 S 1300 420, 1480 520",
];

/** Where the small diamonds twinkle, in percent. */
const SPARKS = [
  [8, 30], [21, 78], [33, 14], [46, 88], [58, 22], [69, 72], [77, 40], [93, 82], [96, 24], [3, 66],
];

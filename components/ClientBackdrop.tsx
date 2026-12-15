import type { CSSProperties } from "react";
import FlowLines, { CREAM, DEEP, SAND, type FlowLine } from "./FlowLines";
import styles from "./ClientBackdrop.module.css";

/** Flowing line art (see FlowLines): sand and deep-sand strokes with white highlights, warm enough to
 *  show on the ivory page. Two drawings drift in opposite directions, very slowly. */
const LINES_A: FlowLine[] = [
  { y: 80, amp: 90, flip: 1, width: 1.4, opacity: 0.5, color: SAND },
  { y: 260, amp: 130, flip: -1, width: 1.6, opacity: 0.95, color: "#ffffff" },
  { y: 450, amp: 80, flip: 1, width: 1.2, opacity: 0.38, color: DEEP },
  { y: 640, amp: 140, flip: -1, width: 1.4, opacity: 0.5, color: SAND },
  { y: 820, amp: 90, flip: 1, width: 1.8, opacity: 0.95, color: "#ffffff" },
  { y: 960, amp: 70, flip: -1, width: 1.2, opacity: 0.36, color: DEEP },
];

const LINES_B: FlowLine[] = [
  { y: 170, amp: 150, flip: -1, width: 1.2, opacity: 0.9, color: "#ffffff" },
  { y: 540, amp: 110, flip: 1, width: 1.6, opacity: 0.45, color: SAND },
  { y: 880, amp: 150, flip: -1, width: 1, opacity: 0.85, color: "#ffffff" },
];

/** The same drawings for a dark page: sand and deep-sand strokes that glow faintly, and cream ones in place of the white. */
const DARK_A: FlowLine[] = [
  { y: 80, amp: 90, flip: 1, width: 1.4, opacity: 0.3, color: SAND },
  { y: 260, amp: 130, flip: -1, width: 1.4, opacity: 0.16, color: CREAM },
  { y: 450, amp: 80, flip: 1, width: 1.2, opacity: 0.22, color: DEEP },
  { y: 640, amp: 140, flip: -1, width: 1.4, opacity: 0.3, color: SAND },
  { y: 820, amp: 90, flip: 1, width: 1.6, opacity: 0.14, color: CREAM },
  { y: 960, amp: 70, flip: -1, width: 1.2, opacity: 0.2, color: DEEP },
];

const DARK_B: FlowLine[] = [
  { y: 170, amp: 150, flip: -1, width: 1.2, opacity: 0.14, color: CREAM },
  { y: 540, amp: 110, flip: 1, width: 1.4, opacity: 0.26, color: SAND },
  { y: 880, amp: 150, flip: -1, width: 1, opacity: 0.12, color: CREAM },
];

/** Soft out-of-focus lights that rise through the page. The delays are negative, so the page is
 *  already full of them when it appears. */
const LIGHTS = [
  { x: 3, size: 84, blur: 6, alpha: 0.5, dur: 34, delay: -6, drift: 50 },
  { x: 10, size: 38, blur: 2, alpha: 0.7, dur: 24, delay: -17, drift: -30 },
  { x: 19, size: 120, blur: 9, alpha: 0.38, dur: 42, delay: -30, drift: 70 },
  { x: 30, size: 52, blur: 3, alpha: 0.6, dur: 28, delay: -11, drift: -40 },
  { x: 41, size: 28, blur: 1, alpha: 0.75, dur: 20, delay: -4, drift: 26 },
  { x: 52, size: 96, blur: 7, alpha: 0.4, dur: 38, delay: -25, drift: -60 },
  { x: 63, size: 44, blur: 2.5, alpha: 0.62, dur: 26, delay: -14, drift: 34 },
  { x: 72, size: 72, blur: 5, alpha: 0.48, dur: 32, delay: -21, drift: -46 },
  { x: 80, size: 30, blur: 1, alpha: 0.75, dur: 21, delay: -9, drift: 24 },
  { x: 88, size: 110, blur: 8, alpha: 0.36, dur: 40, delay: -33, drift: 64 },
  { x: 94, size: 48, blur: 3, alpha: 0.6, dur: 27, delay: -3, drift: -36 },
  { x: 47, size: 24, blur: 1, alpha: 0.7, dur: 19, delay: -16, drift: 20 },
];

/** The animated page behind the client's area: drifting washes of light, flowing lines and rising
 *  soft lights. It is fixed to the window, so the photographs scroll over it. Decorative only. */
export default function ClientBackdrop({ tone = "light" }: { tone?: "light" | "dark" }) {
  const dark = tone === "dark";
  return (
    <div className={styles.backdrop} data-tone={dark ? "dark" : undefined} aria-hidden="true">
      <span className={`${styles.wash} ${styles.washA}`} />
      <span className={`${styles.wash} ${styles.washB}`} />
      <span className={`${styles.wash} ${styles.washC}`} />
      <FlowLines lines={dark ? DARK_A : LINES_A} className={`${styles.lines} ${styles.linesA}`} />
      <FlowLines lines={dark ? DARK_B : LINES_B} className={`${styles.lines} ${styles.linesB}`} />
      {LIGHTS.map((light, i) => (
        <span
          key={i}
          className={styles.light}
          data-extra={i >= 7 ? "" : undefined}
          style={
            {
              "--x": `${light.x}%`,
              "--size": `${light.size}px`,
              "--blur": `${light.blur}px`,
              "--alpha": light.alpha,
              "--dur": `${light.dur}s`,
              "--delay": `${light.delay}s`,
              "--drift": `${light.drift}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

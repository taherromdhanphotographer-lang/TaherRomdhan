"use client";

import Ambient from "./Ambient";
import { useState, type CSSProperties } from "react";
import BookingDialog, { BOOKING_DIALOG_ID } from "./BookingDialog";
import FlowLines, { CREAM, DEEP, SAND, type FlowLine } from "./FlowLines";
import { useI18n } from "./I18nProvider";
import styles from "./Reservation.module.css";

/** Flowing lines drifting behind the slogan (see FlowLines): quiet sand and cream on the dark card.
 *  Two drawings go opposite ways at different speeds. */
const LINES_A: FlowLine[] = [
  { y: 120, amp: 90, flip: 1, width: 1.4, opacity: 0.4, color: SAND },
  { y: 330, amp: 120, flip: -1, width: 1.2, opacity: 0.26, color: CREAM },
  { y: 560, amp: 70, flip: 1, width: 2, opacity: 0.32, color: DEEP },
  { y: 780, amp: 130, flip: -1, width: 1.2, opacity: 0.3, color: SAND },
  { y: 940, amp: 80, flip: 1, width: 1.2, opacity: 0.22, color: CREAM },
];

const LINES_B: FlowLine[] = [
  { y: 220, amp: 140, flip: -1, width: 1, opacity: 0.24, color: CREAM },
  { y: 470, amp: 100, flip: 1, width: 1.6, opacity: 0.34, color: SAND },
  { y: 700, amp: 150, flip: -1, width: 1, opacity: 0.22, color: CREAM },
];

/**
 * Bokeh: soft out-of-focus lights, like a night street seen through a wide-open lens, rising slowly
 * through the card and fading in and out. Each has its own place, size, softness, brightness, pace
 * and sideways drift. The delays are negative, so the card is already full of them when it appears.
 */
const BOKEH = [
  { x: 6, size: 46, blur: 3, alpha: 0.5, dur: 26, delay: -4, drift: 40 },
  { x: 14, size: 22, blur: 1, alpha: 0.6, dur: 19, delay: -13, drift: -30 },
  { x: 22, size: 70, blur: 6, alpha: 0.28, dur: 32, delay: -22, drift: 60 },
  { x: 31, size: 30, blur: 2, alpha: 0.5, dur: 22, delay: -8, drift: -20 },
  { x: 40, size: 16, blur: 0.5, alpha: 0.7, dur: 17, delay: -15, drift: 24 },
  { x: 48, size: 56, blur: 5, alpha: 0.3, dur: 30, delay: -26, drift: -50 },
  { x: 57, size: 26, blur: 1.5, alpha: 0.55, dur: 21, delay: -2, drift: 36 },
  { x: 65, size: 40, blur: 3, alpha: 0.42, dur: 25, delay: -18, drift: -34 },
  { x: 72, size: 18, blur: 0.5, alpha: 0.7, dur: 16, delay: -10, drift: 20 },
  { x: 80, size: 64, blur: 6, alpha: 0.26, dur: 34, delay: -29, drift: -60 },
  { x: 87, size: 28, blur: 2, alpha: 0.5, dur: 23, delay: -6, drift: 30 },
  { x: 94, size: 44, blur: 4, alpha: 0.38, dur: 27, delay: -20, drift: -40 },
  { x: 36, size: 34, blur: 2.5, alpha: 0.4, dur: 28, delay: -16, drift: 28 },
  { x: 76, size: 20, blur: 1, alpha: 0.6, dur: 18, delay: -12, drift: -26 },
];

/**
 * The same ideas again for the whole section's background, the ivory behind and around the card:
 * warmer, darker lines than the card's (cream would vanish on ivory) with white highlights, and
 * larger, softer lights spread right across the full width of the page.
 */
const SECTION_LINES_A: FlowLine[] = [
  { y: 80, amp: 90, flip: 1, width: 1.4, opacity: 0.5, color: SAND },
  { y: 260, amp: 130, flip: -1, width: 1.6, opacity: 0.95, color: "#ffffff" },
  { y: 450, amp: 80, flip: 1, width: 1.2, opacity: 0.38, color: DEEP },
  { y: 640, amp: 140, flip: -1, width: 1.4, opacity: 0.5, color: SAND },
  { y: 820, amp: 90, flip: 1, width: 1.8, opacity: 0.95, color: "#ffffff" },
  { y: 960, amp: 70, flip: -1, width: 1.2, opacity: 0.36, color: DEEP },
];

const SECTION_LINES_B: FlowLine[] = [
  { y: 170, amp: 150, flip: -1, width: 1.2, opacity: 0.9, color: "#ffffff" },
  { y: 540, amp: 110, flip: 1, width: 1.6, opacity: 0.45, color: SAND },
  { y: 880, amp: 150, flip: -1, width: 1, opacity: 0.85, color: "#ffffff" },
];

const SECTION_BOKEH = [
  { x: 2, size: 84, blur: 6, alpha: 0.5, dur: 34, delay: -6, drift: 50 },
  { x: 9, size: 38, blur: 2, alpha: 0.7, dur: 24, delay: -17, drift: -30 },
  { x: 16, size: 120, blur: 9, alpha: 0.38, dur: 42, delay: -30, drift: 70 },
  { x: 26, size: 52, blur: 3, alpha: 0.6, dur: 28, delay: -11, drift: -40 },
  { x: 35, size: 28, blur: 1, alpha: 0.75, dur: 20, delay: -4, drift: 26 },
  { x: 44, size: 96, blur: 7, alpha: 0.4, dur: 38, delay: -25, drift: -60 },
  { x: 53, size: 44, blur: 2.5, alpha: 0.62, dur: 26, delay: -14, drift: 34 },
  { x: 61, size: 72, blur: 5, alpha: 0.48, dur: 32, delay: -21, drift: -46 },
  { x: 68, size: 30, blur: 1, alpha: 0.75, dur: 21, delay: -9, drift: 24 },
  { x: 75, size: 110, blur: 8, alpha: 0.36, dur: 40, delay: -33, drift: 64 },
  { x: 83, size: 48, blur: 3, alpha: 0.6, dur: 27, delay: -3, drift: -36 },
  { x: 90, size: 80, blur: 6, alpha: 0.46, dur: 35, delay: -19, drift: 44 },
  { x: 97, size: 36, blur: 2, alpha: 0.68, dur: 23, delay: -12, drift: -28 },
  { x: 49, size: 24, blur: 1, alpha: 0.7, dur: 19, delay: -16, drift: 20 },
];

const lightStyle = (light: (typeof BOKEH)[number]) =>
  ({
    "--x": `${light.x}%`,
    "--size": `${light.size}px`,
    "--blur": `${light.blur}px`,
    "--alpha": light.alpha,
    "--dur": `${light.dur}s`,
    "--delay": `${light.delay}s`,
    "--drift": `${light.drift}px`,
  }) as CSSProperties;

export default function Reservation() {
  const { dir, t } = useI18n();
  const [open, setOpen] = useState(false);
  // Counts openings, so every opening starts the booking over from the first step.
  const [session, setSession] = useState(0);

  const lines = t.reservation.slogan;

  return (
    <section id="reservation" className={styles.section}>
      <Ambient variant="waves" />
      {/* The section's own background, full width and behind everything: two soft washes of light,
          flowing lines and bokeh. (The card has its own, in dark tones, further in.) */}
      <div className={styles.backdrop} aria-hidden="true">
        <span className={`${styles.wash} ${styles.washA}`} />
        <span className={`${styles.wash} ${styles.washB}`} />
        <FlowLines lines={SECTION_LINES_A} className={`${styles.bgLines} ${styles.bgLinesA}`} />
        <FlowLines lines={SECTION_LINES_B} className={`${styles.bgLines} ${styles.bgLinesB}`} />
        {SECTION_BOKEH.map((light, i) => (
          <span key={i} className={styles.bgBokeh} style={lightStyle(light)} />
        ))}
      </div>

      <div className={`container ${styles.frame}`}>
        <div className={styles.card}>
          {/* The living background, all behind the slogan: two soft lights, flowing lines and rising bokeh. */}
          <span className={`${styles.glow} ${styles.glowA}`} aria-hidden="true" />
          <span className={`${styles.glow} ${styles.glowB}`} aria-hidden="true" />
          <FlowLines lines={LINES_A} className={`${styles.lines} ${styles.linesA}`} />
          <FlowLines lines={LINES_B} className={`${styles.lines} ${styles.linesB}`} />
          {BOKEH.map((light, i) => (
            <span key={i} className={styles.bokeh} aria-hidden="true" style={lightStyle(light)} />
          ))}

          <h2 className={styles.slogan}>
            {lines.map((line, index) => (
              <span key={line} className={index === lines.length - 1 ? styles.accent : styles.line}>
                {line}
              </span>
            ))}
          </h2>

          <button
            type="button"
            className={styles.cta}
            aria-haspopup="dialog"
            aria-controls={BOOKING_DIALOG_ID}
            onClick={() => {
              setSession((count) => count + 1);
              setOpen(true);
            }}
          >
            <span className={styles.ctaLabel}>{t.reservation.cta}</span>
            <span className={styles.ctaIcon} aria-hidden="true">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {/* The arrow points on: to the right in English, to the left when the page reads right to left. */}
                <path d={dir === "rtl" ? "M19 12H5m6-6-6 6 6 6" : "M5 12h14m-6-6 6 6-6 6"} />
              </svg>
            </span>
          </button>
        </div>
      </div>

      <BookingDialog open={open} session={session} onClose={() => setOpen(false)} />
    </section>
  );
}

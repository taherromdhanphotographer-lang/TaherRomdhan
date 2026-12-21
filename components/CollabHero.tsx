import type { CSSProperties } from "react";
import Link from "next/link";
import type { Collaboration } from "@/lib/content";
import type { Locale } from "@/lib/i18n/config";
import { fill } from "@/lib/i18n/format";
import { getDictionary } from "@/lib/i18n";
import Bokeh, { type Light } from "./Bokeh";
import CollabHeroDeck from "./CollabHeroDeck";
import FlowLines, { CREAM, DEEP, SAND, type FlowLine } from "./FlowLines";
import styles from "./CollabHero.module.css";

/** Flowing lines drifting behind the hero (see FlowLines): sand and cream on the dark ink. Two
 *  drawings go opposite ways at different speeds. */
const LINES_A: FlowLine[] = [
  { y: 110, amp: 90, flip: 1, width: 1.4, opacity: 0.4, color: SAND },
  { y: 320, amp: 120, flip: -1, width: 1.2, opacity: 0.26, color: CREAM },
  { y: 560, amp: 80, flip: 1, width: 2, opacity: 0.3, color: DEEP },
  { y: 790, amp: 130, flip: -1, width: 1.2, opacity: 0.3, color: SAND },
  { y: 940, amp: 70, flip: 1, width: 1.2, opacity: 0.2, color: CREAM },
];

const LINES_B: FlowLine[] = [
  { y: 220, amp: 140, flip: -1, width: 1, opacity: 0.22, color: CREAM },
  { y: 470, amp: 100, flip: 1, width: 1.6, opacity: 0.32, color: SAND },
  { y: 700, amp: 150, flip: -1, width: 1, opacity: 0.2, color: CREAM },
];

/** Soft out-of-focus lights rising through the hero (see Bokeh). The delays are negative, so the
 *  hero is already full of them when the page appears. */
const LIGHTS: Light[] = [
  { x: 4, size: 44, blur: 3, alpha: 0.5, dur: 26, delay: -4, drift: 40 },
  { x: 13, size: 20, blur: 1, alpha: 0.6, dur: 19, delay: -13, drift: -30 },
  { x: 22, size: 72, blur: 6, alpha: 0.26, dur: 32, delay: -22, drift: 60 },
  { x: 33, size: 28, blur: 2, alpha: 0.5, dur: 22, delay: -8, drift: -20 },
  { x: 43, size: 16, blur: 0.5, alpha: 0.7, dur: 17, delay: -15, drift: 24 },
  { x: 52, size: 58, blur: 5, alpha: 0.28, dur: 30, delay: -26, drift: -50 },
  { x: 61, size: 26, blur: 1.5, alpha: 0.55, dur: 21, delay: -2, drift: 36 },
  { x: 69, size: 40, blur: 3, alpha: 0.4, dur: 25, delay: -18, drift: -34 },
  { x: 77, size: 18, blur: 0.5, alpha: 0.7, dur: 16, delay: -10, drift: 20 },
  { x: 84, size: 66, blur: 6, alpha: 0.24, dur: 34, delay: -29, drift: -60 },
  { x: 91, size: 30, blur: 2, alpha: 0.5, dur: 23, delay: -6, drift: 30 },
  { x: 97, size: 42, blur: 4, alpha: 0.36, dur: 27, delay: -20, drift: -40 },
];

export default function CollabHero({ collaborations, locale }: { collaborations: Collaboration[]; locale: Locale }) {
  const text = getDictionary(locale).collab.hero;
  const words = text.title;
  return (
    <section id="top" className={styles.hero}>
      {/* Two soft lights that drift slowly behind everything. */}
      <span className={`${styles.glow} ${styles.glowA}`} aria-hidden="true" />
      <span className={`${styles.glow} ${styles.glowB}`} aria-hidden="true" />

      {/* A slow beam of light that crosses the hero, line art that flows behind the content, and
          out-of-focus lights that rise through it. All decorative, all behind the text. */}
      <span className={styles.beam} aria-hidden="true" />
      <FlowLines lines={LINES_A} className={`${styles.lines} ${styles.linesA}`} />
      <FlowLines lines={LINES_B} className={`${styles.lines} ${styles.linesB}`} />
      <Bokeh lights={LIGHTS} rise="100svh" phoneCount={7} />

      <div className={styles.grid}>
        <div className={styles.copy}>
          {/* One word per line, like the name on the home page. The visible words are hidden from
              screen readers, which get a plain sentence from the sr-only text. */}
          <h1 className={styles.title}>
            <span className="sr-only">{fill(text.titleLabel, { title: words.join(" ") })}</span>
            {words.map((word, w) => (
              <span
                key={word}
                className={`${styles.word} ${w === 0 ? styles.first : styles.second}`}
                style={{ "--w": w } as CSSProperties}
                aria-hidden="true"
              >
                {word}
              </span>
            ))}
          </h1>

          <p className={styles.lead}>{text.lead}</p>

          <div className={styles.actions}>
            {/* The arrow sits in its own dark chip inside the pill, and turns to point right on hover. */}
            <Link href="#request" className={`${styles.button} ${styles.primary}`}>
              {text.propose}
              <span className={styles.arrow} aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path d="M3.733 10.5 2.917 9.683l5.6-5.6H3.5V2.917h7v7H9.333V4.9l-5.6 5.6Z" fill="currentColor" />
                </svg>
              </span>
            </Link>
            <Link href="#work" className={`${styles.button} ${styles.secondary}`}>
              {text.browse}
            </Link>
          </div>
        </div>

        <CollabHeroDeck items={collaborations} />
      </div>

      {/* A quiet cue to keep scrolling: a thin track with a light running down it. */}
      <div className={styles.scroll} aria-hidden="true">
        <span className="mono">{text.scroll}</span>
        <span className={styles.scrollTrack}>
          <span className={styles.scrollDot} />
        </span>
      </div>
    </section>
  );
}

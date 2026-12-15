import type { CSSProperties } from "react";
import Link from "next/link";
import { COLLAB_PAGE, type Collaboration } from "@/lib/content";
import Bokeh, { type Light } from "./Bokeh";
import CollabHeroStack from "./CollabHeroStack";
import FlowLines, { CREAM, DEEP, SAND, type FlowLine } from "./FlowLines";
import styles from "./CollabHero.module.css";

const WORDS = COLLAB_PAGE.title;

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

/** Facts for the stats row, worked out from the collaborations themselves so they never go stale. */
function statsOf(collaborations: Collaboration[]) {
  const partners = new Set(collaborations.map((item) => item.partner)).size;
  const since = Math.min(...collaborations.map((item) => Number(item.year)));
  return [
    { value: String(collaborations.length).padStart(2, "0"), label: "Collaborations" },
    { value: String(partners).padStart(2, "0"), label: "Partners" },
    // With none yet there is no first year to show.
    { value: Number.isFinite(since) ? String(since) : "—", label: "Since" },
  ];
}

export default function CollabHero({ collaborations }: { collaborations: Collaboration[] }) {
  const stats = statsOf(collaborations);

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
      <Bokeh lights={LIGHTS} rise={820} phoneCount={7} />

      <div className={`container ${styles.grid}`}>
        <div className={styles.copy}>
          <p className={`mono eyebrow ${styles.tag}`}>
            <span className={styles.tagDot} aria-hidden="true" />
            {COLLAB_PAGE.tag}
          </p>

          {/* One word per line, like the name on the home page. The visible words are hidden from
              screen readers, which get a plain sentence from the sr-only text. */}
          <h1 className={styles.title}>
            <span className="sr-only">Collaborations: {WORDS.join(" ")}</span>
            {WORDS.map((word, w) => (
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

          <p className={styles.lead}>{COLLAB_PAGE.lead}</p>

          <div className={styles.actions}>
            {/* The arrow sits in its own dark chip inside the pill, and turns to point right on hover. */}
            <Link href="#request" className={`${styles.button} ${styles.primary}`}>
              Propose a collaboration
              <span className={styles.arrow} aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path d="M3.733 10.5 2.917 9.683l5.6-5.6H3.5V2.917h7v7H9.333V4.9l-5.6 5.6Z" fill="currentColor" />
                </svg>
              </span>
            </Link>
            <Link href="#work" className={`${styles.button} ${styles.secondary}`}>
              Browse the work
            </Link>
          </div>

          <dl className={styles.stats}>
            {stats.map((stat) => (
              <div key={stat.label} className={styles.stat}>
                <dt className={`mono ${styles.statLabel}`}>{stat.label}</dt>
                <dd className={styles.statValue}>{stat.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <CollabHeroStack items={collaborations.slice(0, 3)} />
      </div>

      {/* A quiet cue to keep scrolling: a thin track with a light running down it. */}
      <div className={styles.scroll} aria-hidden="true">
        <span className="mono">Scroll</span>
        <span className={styles.scrollTrack}>
          <span className={styles.scrollDot} />
        </span>
      </div>
    </section>
  );
}

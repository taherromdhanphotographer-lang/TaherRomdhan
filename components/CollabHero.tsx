import type { CSSProperties } from "react";
import Link from "next/link";
import type { Collaboration } from "@/lib/content";
import type { Locale } from "@/lib/i18n/config";
import { fill } from "@/lib/i18n/format";
import { getDictionary } from "@/lib/i18n";
import Ambient from "./Ambient";
import CollabHeroDeck from "./CollabHeroDeck";
import styles from "./CollabHero.module.css";

export default function CollabHero({ collaborations, locale }: { collaborations: Collaboration[]; locale: Locale }) {
  const text = getDictionary(locale).collab.hero;
  const words = text.title;
  return (
    <section id="top" className={styles.hero}>
      <Ambient variant="threads" />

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

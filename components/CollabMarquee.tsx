import type { Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import styles from "./CollabMarquee.module.css";

/** How many times the word is repeated. There are enough of them that one copy is wider than the band on any screen, so the loop never shows a gap. */
const REPEAT = 12;

/**
 * A slow, endless pill (as wide as the navbar) with the word "Collab" sliding through it, between the
 * collaborations hero and the showcase.
 * The list is repeated once, and the band slides by exactly one copy, so the loop has no seam.
 * It is decorative, so it is hidden from screen readers.
 */
export default function CollabMarquee({ locale }: { locale: Locale }) {
  const word = getDictionary(locale).collab.marquee;
  const words = Array.from({ length: REPEAT }, () => word);
  return (
    <div className={styles.wrap} aria-hidden="true">
      <div className={`container nav-width ${styles.band}`}>
        <div className={styles.track}>
          {[0, 1].map((copy) => (
            <ul key={copy} className={`mono ${styles.group}`}>
              {words.map((item, i) => (
                <li key={`${copy}-${i}`} className={styles.item}>
                  <span>{item}</span>
                  <span className={styles.dot} />
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </div>
  );
}

import { COLLAB_MARQUEE } from "@/lib/content";
import styles from "./CollabMarquee.module.css";

/**
 * A slow, endless pill (as wide as the navbar) with the word "Collab" sliding through it, between the
 * collaborations hero and the showcase.
 * The list is repeated once, and the band slides by exactly one copy, so the loop has no seam.
 * It is decorative, so it is hidden from screen readers.
 */
export default function CollabMarquee() {
  return (
    <div className={styles.wrap} aria-hidden="true">
      <div className={`container nav-width ${styles.band}`}>
        <div className={styles.track}>
          {[0, 1].map((copy) => (
            <ul key={copy} className={`mono ${styles.group}`}>
              {COLLAB_MARQUEE.map((item, i) => (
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

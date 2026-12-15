import styles from "./CollabMarquee.module.css";

/**
 * A slow, endless band of the partners' names, between the collaborations hero and the showcase.
 * The list is repeated once, and the band slides by exactly one copy, so the loop has no seam.
 * It is decorative (the names are all listed in the showcase), so it is hidden from screen readers.
 */
export default function CollabMarquee({ items }: { items: string[] }) {
  if (items.length === 0) return null;

  return (
    <div className={styles.band} aria-hidden="true">
      <div className={styles.track}>
        {[0, 1].map((copy) => (
          <ul key={copy} className={`mono ${styles.group}`}>
            {items.map((item) => (
              <li key={`${copy}-${item}`} className={styles.item}>
                <span>{item}</span>
                <span className={styles.dot} />
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

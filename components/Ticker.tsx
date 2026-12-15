import { TICKER_ITEMS } from "@/lib/content";
import styles from "./Ticker.module.css";

/** Divider band between the hero and About: the photographer's name on a sand pill. */
export default function Ticker() {
  return (
    <section className={styles.band} aria-label="Studio highlights">
      <div className={`mono ${styles.ticker}`}>
        {TICKER_ITEMS.map((item, i) => (
          <span key={`${i}-${item}`} className={styles.group}>
            {i > 0 && <span className={styles.dot} aria-hidden="true" />}
            <span className={styles.text}>{item}</span>
          </span>
        ))}
      </div>
    </section>
  );
}

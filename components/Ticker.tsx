import { TICKER_REPEAT } from "@/lib/content";
import type { Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import styles from "./Ticker.module.css";

/** Divider band between the hero and the gallery: the photographer's name on a sand pill. */
export default function Ticker({ locale }: { locale: Locale }) {
  const name = getDictionary(locale).brand.name;
  const items = Array.from({ length: TICKER_REPEAT }, () => name);
  return (
    <section className={styles.band} aria-label={name}>
      <div className={`mono ${styles.ticker}`}>
        {items.map((item, i) => (
          <span key={`${i}-${item}`} className={styles.group}>
            {i > 0 && <span className={styles.dot} aria-hidden="true" />}
            <span className={styles.text}>{item}</span>
          </span>
        ))}
      </div>
    </section>
  );
}

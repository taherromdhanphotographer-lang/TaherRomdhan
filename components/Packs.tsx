import Ambient from "./Ambient";
import type { Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import type { Pack } from "@/lib/packs-model";
import styles from "./Packs.module.css";

/** The studio's packages, side by side. They come from the dashboard; `packs` is null until the database has their table. */
export default function Packs({ locale, packs }: { locale: Locale; packs: Pack[] | null }) {
  const t = getDictionary(locale).packs;
  // Without the table, the sample packs in lib/i18n stand in, the middle one set apart.
  const list = packs
    ? packs.map((pack) => {
        // French and Arabic words are optional: an empty one falls back to the English.
        const words = locale === "en" ? null : pack[locale];
        return {
          key: pack.id,
          name: words?.name || pack.name,
          description: words?.description || pack.description,
          features: words && words.features.length > 0 ? words.features : pack.features,
          price: words?.price || pack.price || t.price,
          featured: pack.featured,
        };
      })
    : t.items.map((pack, i) => ({ ...pack, key: pack.name, price: t.price, featured: i === 1 }));

  return (
    <section id="packs" className={styles.section} aria-labelledby="packs-title">
      <Ambient variant="arches" />
      <div className={`container ${styles.inner}`}>
        <header className={styles.head}>
          <p className="mono eyebrow kicker">{t.eyebrow}</p>
          <h2 id="packs-title">{t.title}</h2>
        </header>

        {list.length === 0 ? (
          <p className={styles.empty}>{t.empty}</p>
        ) : (
          <ul className={styles.grid}>
            {list.map((pack) => (
              <li key={pack.key} className={`${styles.card} ${pack.featured ? styles.featured : ""}`}>
                <h3 className={styles.name}>{pack.name}</h3>
                <p className={styles.text}>{pack.description}</p>
                <ul className={styles.features}>
                  {pack.features.map((feature, i) => (
                    <li key={i}>{feature}</li>
                  ))}
                </ul>
                <p className={styles.price}>{pack.price}</p>
                <a href="#reservation" className={styles.cta}>
                  {t.cta}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

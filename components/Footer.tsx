import Link from "next/link";
import { FOOTER_LINKS } from "@/lib/content";
import { localePath, type Locale } from "@/lib/i18n/config";
import { fill } from "@/lib/i18n/format";
import { getDictionary } from "@/lib/i18n";
import Year from "./Year";
import styles from "./Footer.module.css";

/**
 * The foot of every public page: one white pill, the same width as the header above it, with the name
 * on the left, the links in the middle and the copyright on the right.
 */
export default function Footer({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.bar}`}>
        <Link href={localePath(locale, "/")} className={styles.brand} aria-label={fill(t.nav.homeLabel, { name: t.brand.name })}>
          {t.brand.name}
        </Link>

        <nav aria-label={t.nav.footerLabel}>
          <ul className={styles.links}>
            {FOOTER_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={localePath(locale, link.href)} className={styles.link}>
                  {t.nav[link.key]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <p className={`mono keep-case ${styles.copy}`}>
          © <Year /> {t.brand.name}
        </p>
      </div>
    </footer>
  );
}

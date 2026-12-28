import Link from "next/link";
import { CONTACT, FOOTER_LINKS, SOCIAL_LINKS } from "@/lib/content";
import { localePath, type Locale } from "@/lib/i18n/config";
import { fill } from "@/lib/i18n/format";
import { getDictionary } from "@/lib/i18n";
import Year from "./Year";
import SocialIcon from "./SocialIcon";
import styles from "./Footer.module.css";

/**
 * The foot of every public page: one white pill, the same width as the header above it, with the name
 * on the left, the links in the middle and the copyright on the right.
 */
export default function Footer({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  return (
    <footer id="contact" className={styles.footer}>
      {/* How to reach the studio. */}
      <div className={styles.contact}>
        <a href={`tel:${CONTACT.phoneHref}`} dir="ltr" className={styles.phone}>
          {CONTACT.phone}
        </a>
        {SOCIAL_LINKS.map((link) => (
          <a key={link.name} href={link.href} className={styles.social} aria-label={link.label} target="_blank" rel="noopener noreferrer">
            <SocialIcon name={link.name} />
          </a>
        ))}
      </div>

      <div className={`container ${styles.bar}`}>
        <Link href={localePath(locale, "/")} className={styles.brand} aria-label={fill(t.nav.homeLabel, { name: t.brand.name })}>
          <span className={styles.brandText}>{t.brand.name}</span>
          {/* The official logo is white: it shows on the dark theme only. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static logo, shown as it is */}
          <img src="/wordmark.png" alt="" className={styles.brandLogo} />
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

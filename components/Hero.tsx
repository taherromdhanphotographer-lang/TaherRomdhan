import Link from "next/link";
import { CLIENT_AREA_HREF, HERO_PHOTOS } from "@/lib/content";
import type { Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import HeroSlideshow from "./HeroSlideshow";
import styles from "./Hero.module.css";

/** `photos` is the studio's choice for the slideshow, in order; empty means the site's own set. */
export default function Hero({ locale, photos }: { locale: Locale; photos: string[] }) {
  const { hero: t, nav } = getDictionary(locale);
  return (
    <section id="top" className={styles.hero}>
      <HeroSlideshow photos={photos.length > 0 ? photos : HERO_PHOTOS} />

      <div className={styles.copy}>
        {/* The official logo is the heading; its words are the image's text. */}
        <h1 className={styles.title}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static logo, shown as it is */}
          <img src="/wordmark.png" alt={t.logoAlt} className={styles.logo} />
        </h1>

        <p className={styles.tag}>{t.slogan}</p>

        <div className={styles.actions}>
          <a href="#gallery" className={styles.work}>
            {t.work}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
              <path d="M4 12h16M14 6l6 6-6 6" />
            </svg>
          </a>
          <a href="#reservation" className={`${styles.work} ${styles.book}`}>
            {nav.reservation}
          </a>
          <Link href={CLIENT_AREA_HREF} className={styles.work}>
            {t.client}
          </Link>
        </div>
      </div>

      <a href="#gallery" className={styles.scroll} aria-label={t.scroll}>
        <svg width="20" height="44" viewBox="0 0 20 44" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <rect x="2" y="1" width="16" height="27" rx="8" />
          <path className={styles.wheel} d="M10 7v6" />
          <path d="m5 35 5 5 5-5" />
        </svg>
      </a>
    </section>
  );
}

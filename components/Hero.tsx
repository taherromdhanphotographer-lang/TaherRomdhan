import Image from "next/image";
import { CONTACT, HERO_WALL, SOCIAL_LINKS, type WallTile } from "@/lib/content";
import type { Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import FlowLines, { CREAM, DEEP, SAND, type FlowLine } from "./FlowLines";
import SocialIcon from "./SocialIcon";
import styles from "./Hero.module.css";

const TONE_CLASS = [styles.tone0, styles.tone1, styles.tone2, styles.tone3];

/**
 * Full-bleed photo wall: three columns drifting forever, the outer two up and the middle one
 * down. Each column's tiles are rendered twice and the track slides by exactly one copy, so the
 * loop has no visible seam. Every column holds several screens' worth of photos, so two copies
 * always cover the hero, even stacked on a phone.
 */
const WALL_COPIES = [0, 1];

/** Seconds of drift per tile, so every column moves at roughly the same pace (~26px/s). */
const SECONDS_PER_TILE = 20;

/**
 * Line art behind the photos. It only shows in the white space between the cards, like a thread
 * weaving past them (see FlowLines). Two drawings drift in opposite directions at different speeds,
 * so the lines cross and part again slowly.
 */
const LINES_A: FlowLine[] = [
  { y: 90, amp: 70, flip: 1, width: 1.6, opacity: 0.55, color: SAND },
  { y: 250, amp: 110, flip: -1, width: 1.2, opacity: 0.95, color: CREAM },
  { y: 420, amp: 60, flip: 1, width: 2.2, opacity: 0.45, color: DEEP },
  { y: 600, amp: 120, flip: -1, width: 1.4, opacity: 0.6, color: SAND },
  { y: 760, amp: 80, flip: 1, width: 1.2, opacity: 0.95, color: CREAM },
  { y: 930, amp: 100, flip: -1, width: 1.8, opacity: 0.4, color: DEEP },
];

const LINES_B: FlowLine[] = [
  { y: 170, amp: 130, flip: -1, width: 1, opacity: 0.8, color: CREAM },
  { y: 520, amp: 90, flip: 1, width: 1.6, opacity: 0.5, color: SAND },
  { y: 850, amp: 140, flip: -1, width: 1, opacity: 0.85, color: CREAM },
];

function PhotoWall({ columns }: { columns: WallTile[][] }) {
  return (
    <div className={styles.wall} aria-hidden="true">
      <FlowLines lines={LINES_A} className={`${styles.lines} ${styles.linesA}`} />
      <FlowLines lines={LINES_B} className={`${styles.lines} ${styles.linesB}`} />
      {columns.map((tiles, column) => (
        <div key={column} className={styles.column}>
          <div
            className={`${styles.track} ${column % 2 === 1 ? styles.down : styles.up}`}
            style={{ animationDuration: `${tiles.length * SECONDS_PER_TILE}s` }}
          >
            {WALL_COPIES.map((copy) =>
              tiles.map((tile, i) => (
                <div
                  key={`${copy}-${i}`}
                  className={`${styles.tile} ${tile.src ? "" : TONE_CLASS[tile.tone]}`}
                  style={{ aspectRatio: tile.ratio }}
                >
                  {tile.src && (
                    <Image
                      src={tile.src}
                      alt=""
                      fill
                      quality={90}
                      sizes="(max-width: 720px) 50vw, 34vw"
                      style={{ objectFit: "cover", objectPosition: "50% 35%" }}
                    />
                  )}
                </div>
              )),
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Handset outline for the phone link (same drawing as the phone card on the collaborations page). */
const PHONE_ICON =
  "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z";

/** `wall` is the studio's choice of photographs (lib/hero-model.ts); empty means the site's own set. */
export default function Hero({ locale, wall }: { locale: Locale; wall: WallTile[][] }) {
  const t = getDictionary(locale).hero;
  return (
    <section id="top" className={styles.hero}>
      <PhotoWall columns={wall.length > 0 ? wall : HERO_WALL} />

      <div className={`container ${styles.grid}`}>
        <div className={styles.copy}>
          {/* The whole name on one line, first name and surname together. */}
          <h1 className={styles.title}>
            <span className={styles.name}>{t.name}</span>
          </h1>

          <p className={`mono eyebrow ${styles.tag}`}>
            <span className={styles.tagDot} aria-hidden="true" />
            {t.slogan}
          </p>

          {/* Facebook and Instagram icons, then the phone number, in one row. */}
          <div className={styles.contact}>
            <ul className={styles.socials} aria-label={t.socialLabel}>
              {SOCIAL_LINKS.map((link) => (
                <li key={link.name}>
                  <a href={link.href} className={styles.social} aria-label={link.label} target="_blank" rel="noopener noreferrer">
                    <SocialIcon name={link.name} />
                  </a>
                </li>
              ))}
            </ul>

            <a href={`tel:${CONTACT.phoneHref}`} dir="ltr" className={`mono keep-case ${styles.phone}`}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d={PHONE_ICON} />
              </svg>
              {CONTACT.phone}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

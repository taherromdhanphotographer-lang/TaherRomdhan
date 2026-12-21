import { ABOUT } from "@/lib/content";
import type { Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import FlowLines, { CREAM, DEEP, SAND, type FlowLine } from "./FlowLines";
import Photo from "./Photo";
import PortraitStage from "./PortraitStage";
import styles from "./About.module.css";

/** The same thread of line art that weaves behind the hero's photographs, here faint and slow. */
const LINES: FlowLine[] = [
  { y: 200, amp: 70, flip: 1, width: 1.2, opacity: 0.6, color: SAND },
  { y: 470, amp: 100, flip: -1, width: 1, opacity: 0.55, color: DEEP },
  { y: 700, amp: 60, flip: 1, width: 1.6, opacity: 0.5, color: CREAM },
  { y: 880, amp: 80, flip: -1, width: 1.2, opacity: 0.45, color: SAND },
];

/** A map pin, for the address badge. */
function PinIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

/** A small floating lens: a second object in the scene that sits in front of the card. It is the
 *  drawing only; the button around it is in PortraitStage.tsx. */
function Lens({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 80 80" aria-hidden="true">
      <defs>
        <linearGradient id="ln-ring" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbfbfc" />
          <stop offset="0.5" stopColor="#bfc2ca" />
          <stop offset="1" stopColor="#8a8e99" />
        </linearGradient>
        <radialGradient id="ln-glass" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#7fa3cf" />
          <stop offset="0.4" stopColor="#25365a" />
          <stop offset="1" stopColor="#070a14" />
        </radialGradient>
      </defs>
      <circle cx="40" cy="40" r="39" fill="#121216" />
      <circle cx="40" cy="40" r="35" fill="none" stroke="url(#ln-ring)" strokeWidth="4" />
      <circle className={styles.lensTicks} cx="40" cy="40" r="29" fill="none" stroke="#5a5d68" strokeWidth="4" strokeDasharray="1.6 2.6" />
      <circle cx="40" cy="40" r="24" fill="#050508" />
      <circle cx="40" cy="40" r="19" fill="url(#ln-glass)" />
      <ellipse cx="33" cy="32" rx="7" ry="3.6" fill="#fff" opacity="0.75" transform="rotate(-35 33 32)" />
      <circle cx="47" cy="48" r="2.6" fill="#9fc0ee" opacity="0.5" />
    </svg>
  );
}

export default function About({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  const about = t.about;
  return (
    <section id="about" className={styles.section}>
      <FlowLines lines={LINES} className={styles.lines} />

      <div className={`container ${styles.grid}`}>
        <div className={styles.heading}>
          <p className="mono eyebrow kicker">{about.eyebrow}</p>
          <h2 className={styles.title}>{t.brand.name}</h2>
        </div>

        <div className={styles.portrait}>
          <PortraitStage lens={<Lens className={styles.lensSvg} />}>
            <div className={styles.panel} aria-hidden="true">
              <span className={styles.glow} />
            </div>
            <span className={`${styles.ring} ${styles.ringA}`} aria-hidden="true" />
            <span className={`${styles.ring} ${styles.ringB}`} aria-hidden="true" />

            <div className={styles.window}>
              <div className={styles.shot}>
                <Photo
                  src={ABOUT.portrait.src}
                  alt={about.portraitAlt}
                  sizes="(max-width: 900px) 70vw, 400px"
                  priority
                />
              </div>
              <span className={styles.glare} aria-hidden="true" />
            </div>

            <span className={`mono keep-case ${styles.chip} ${styles.chipPlace}`}>
              <PinIcon className={styles.chipPin} />
              {about.place}
            </span>
            <span className={`mono keep-case ${styles.chip} ${styles.chipLight}`}>{about.light}</span>
          </PortraitStage>
        </div>

        <div className={styles.details}>
          <p className={styles.body}>{about.description}</p>

          <ul className={styles.disciplines} aria-label={about.disciplinesLabel}>
            {about.disciplines.map((item) => (
              <li key={item} className="mono keep-case">
                {item}
              </li>
            ))}
          </ul>

          {/* The one figure, on a sand card. Term (label) first for screen readers; shown value first. */}
          <dl className={styles.metric}>
            <dt className="mono">{about.statLabel}</dt>
            {/* "5+" is read left to right in every language: in a right-to-left line the plus would jump in front of the digit. */}
            <dd dir="ltr">{about.statValue}</dd>
          </dl>
        </div>
      </div>
    </section>
  );
}

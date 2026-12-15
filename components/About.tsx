import { ABOUT, SITE } from "@/lib/content";
import Photo from "./Photo";
import PortraitStage from "./PortraitStage";
import styles from "./About.module.css";

/** A small floating lens: a second object in the scene that sits in front of the card. */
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
      <circle cx="40" cy="40" r="29" fill="none" stroke="#5a5d68" strokeWidth="4" strokeDasharray="1.6 2.6" />
      <circle cx="40" cy="40" r="24" fill="#050508" />
      <circle cx="40" cy="40" r="19" fill="url(#ln-glass)" />
      <ellipse cx="33" cy="32" rx="7" ry="3.6" fill="#fff" opacity="0.75" transform="rotate(-35 33 32)" />
      <circle cx="47" cy="48" r="2.6" fill="#9fc0ee" opacity="0.5" />
    </svg>
  );
}

export default function About() {
  return (
    <section id="about" className={styles.section}>
      <div className={`container ${styles.grid}`}>
        <div className={styles.heading}>
          <p className="mono eyebrow">ABOUT THE PHOTOGRAPHER</p>
          <h2 className={styles.title}>
            <span className={styles.mark}>{SITE.name}</span>
          </h2>
        </div>

        <div className={styles.portrait}>
          <PortraitStage>
            <div className={styles.panel} aria-hidden="true">
              <span className={styles.glow} />
            </div>
            <span className={`${styles.ring} ${styles.ringA}`} aria-hidden="true" />
            <span className={`${styles.ring} ${styles.ringB}`} aria-hidden="true" />

            <div className={styles.window}>
              <div className={styles.shot}>
                <Photo
                  src={ABOUT.portrait.src}
                  alt={ABOUT.portrait.alt}
                  sizes="(max-width: 900px) 70vw, 400px"
                  priority
                />
              </div>
              <span className={styles.glare} aria-hidden="true" />
            </div>

            <span className={`mono ${styles.chip} ${styles.chipPlace}`}>
              <span className={styles.chipDot} aria-hidden="true" />
              {ABOUT.badges.place}
            </span>
            <span className={`mono ${styles.chip} ${styles.chipLight}`}>{ABOUT.badges.light}</span>
            <Lens className={styles.lens} />
          </PortraitStage>
        </div>

        <div className={styles.details}>
          <p className={styles.body}>{ABOUT.description}</p>

          <ul className={styles.disciplines} aria-label="Disciplines">
            {ABOUT.disciplines.map((item) => (
              <li key={item} className="mono">
                {item}
              </li>
            ))}
          </ul>

          <dl className={styles.stats}>
            {ABOUT.stats.map((stat) => (
              <div key={stat.label} className={styles.stat}>
                <dt className="mono eyebrow">{stat.label}</dt>
                <dd className={styles.statValue}>{stat.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

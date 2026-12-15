import { COLLAB_PROMISES, CONTACT } from "@/lib/content";
import styles from "./CollabRequest.module.css";

function Icon({ path, size = 20 }: { path: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} />
    </svg>
  );
}

const PHONE_ICON =
  "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z";
const MAIL_ICON = "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm18 2-10 7L2 6";
const ARROW_ICON = "M5 12h14m-6-6 6 6-6 6";

/** The two ways to reach the studio. Collaborations are started by a direct call or email, never a form. */
const METHODS = [
  {
    key: "phone",
    label: "Phone",
    value: CONTACT.phone,
    hint: "Call me, or leave a message",
    href: `tel:${CONTACT.phoneHref}`,
    icon: PHONE_ICON,
  },
  {
    key: "email",
    label: "Email",
    value: CONTACT.email,
    hint: "Write to me, I answer personally",
    href: `mailto:${CONTACT.email}`,
    icon: MAIL_ICON,
  },
];

/**
 * The invitation at the foot of the collaborations page. There is no request form: a visitor calls or
 * emails the studio directly, and the studio adds the collaboration to the page once the work is done.
 */
export default function CollabRequest() {
  return (
    <section id="request" className={styles.section} aria-labelledby="collab-request-title">
      <div className="container">
        <div className={styles.card}>
          {/* ---- Left: why and what to expect, on the dark side of the card ---- */}
          <div className={styles.intro}>
            <span className={`${styles.glow} ${styles.glowA}`} aria-hidden="true" />
            <span className={`${styles.glow} ${styles.glowB}`} aria-hidden="true" />

            <p className={`mono ${styles.eyebrow}`}>START A COLLABORATION</p>
            <h2 id="collab-request-title" className={styles.slogan}>
              <span className={styles.line}>Have an idea?</span>
              <span className={styles.accent}>Let&rsquo;s make it.</span>
            </h2>
            <p className={styles.lede}>
              Whether you design, host, brand or create, call or write to me with what you have in mind. Every call and
              every message is answered by me, not a team.
            </p>

            <ul className={styles.promises}>
              {COLLAB_PROMISES.map((promise) => (
                <li key={promise}>
                  <span className={styles.tick} aria-hidden="true">
                    <Icon path="m5 12.5 4.5 4.5L19 7.5" size={14} />
                  </span>
                  {promise}
                </li>
              ))}
            </ul>
          </div>

          {/* ---- Right: the two ways to reach me ---- */}
          <div className={styles.panel}>
            <p className={`mono eyebrow ${styles.panelEyebrow}`}>
              <span className={styles.liveDot} aria-hidden="true" />
              REACH ME DIRECTLY
            </p>
            <h3 className={styles.panelTitle}>Call or write. There is no form to fill in.</h3>

            <ul className={styles.methods}>
              {METHODS.map((method) => (
                <li key={method.key}>
                  <a href={method.href} className={styles.method}>
                    <span className={styles.methodIcon} aria-hidden="true">
                      <Icon path={method.icon} size={22} />
                    </span>
                    <span className={styles.methodText}>
                      <span className={`mono ${styles.methodLabel}`}>{method.label}</span>
                      <span className={styles.methodValue}>{method.value}</span>
                      <span className={styles.methodHint}>{method.hint}</span>
                    </span>
                    <span className={styles.methodGo} aria-hidden="true">
                      <Icon path={ARROW_ICON} size={20} />
                    </span>
                  </a>
                </li>
              ))}
            </ul>

            <p className={styles.note}>
              Every collaboration on this page was added by me, after we spoke and made the work together.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

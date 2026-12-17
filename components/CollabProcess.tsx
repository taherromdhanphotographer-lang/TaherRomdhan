import { CONTACT } from "@/lib/content";
import { ARROW_ICON, Icon, MAIL_ICON, PHONE_ICON } from "./ContactIcon";
import FlowBackdrop from "./FlowBackdrop";
import styles from "./CollabProcess.module.css";

/**
 * How it works, in the fewest words: call, or email. Each card is the link itself. This is also where
 * every "Collaborate" button on the page leads (the #request anchor): there is no form, only a direct
 * call or email.
 */
const WAYS = [
  { key: "call", label: "Call", value: CONTACT.phone, href: `tel:${CONTACT.phoneHref}`, icon: PHONE_ICON },
  { key: "email", label: "Email", value: CONTACT.email, href: `mailto:${CONTACT.email}`, icon: MAIL_ICON },
];

export default function CollabProcess() {
  return (
    <section id="request" className={styles.section} aria-labelledby="collab-process-title">
      {/* The moving background: drifting dots, wandering lights and slow flowing lines. */}
      <FlowBackdrop mirror />

      <div className="container nav-width">
        <div className={styles.heading}>
          <p className="mono eyebrow">HOW IT WORKS</p>
          <h2 id="collab-process-title" className={styles.title}>
            Call or email. <em className={styles.accent}>That&rsquo;s it.</em>
          </h2>
        </div>

        <ul className={styles.ways}>
          {WAYS.map((way) => (
            <li key={way.key} className={styles.slot}>
              <a href={way.href} className={styles.way}>
                <span className={styles.icon} aria-hidden="true">
                  <Icon path={way.icon} size={24} />
                </span>
                <span className={styles.text}>
                  <span className={`mono ${styles.label}`}>{way.label}</span>
                  <span className={styles.value}>{way.value}</span>
                </span>
                <span className={styles.go} aria-hidden="true">
                  <Icon path={ARROW_ICON} size={20} />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

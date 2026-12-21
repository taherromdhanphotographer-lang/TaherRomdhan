import { CONTACT } from "@/lib/content";
import { DIRECTION, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import { ARROW_ICON, ARROW_ICON_BACK, Icon, MAIL_ICON, PHONE_ICON } from "./ContactIcon";
import FlowBackdrop from "./FlowBackdrop";
import styles from "./CollabProcess.module.css";

/**
 * How it works, in the fewest words: call, or email. Each card is the link itself. This is also where
 * every "Collaborate" button on the page leads (the #request anchor): there is no form, only a direct
 * call or email.
 */
const WAYS = [
  { key: "call", value: CONTACT.phone, href: `tel:${CONTACT.phoneHref}`, icon: PHONE_ICON },
  { key: "email", value: CONTACT.email, href: `mailto:${CONTACT.email}`, icon: MAIL_ICON },
] as const;

export default function CollabProcess({ locale }: { locale: Locale }) {
  const text = getDictionary(locale).collab.process;
  return (
    <section id="request" className={styles.section} aria-labelledby="collab-process-title">
      {/* The moving background: drifting dots, wandering lights and slow flowing lines. */}
      <FlowBackdrop mirror />

      <div className="container nav-width">
        <div className={styles.heading}>
          <p className="mono eyebrow">{text.eyebrow}</p>
          <h2 id="collab-process-title" className={styles.title}>
            {text.titleLead} <em className={styles.accent}>{text.titleAccent}</em>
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
                  <span className={`mono ${styles.label}`}>{text[way.key]}</span>
                  {/* A phone number and an email address are read left to right in every language. */}
                  <span className={styles.value} dir="ltr">
                    {way.value}
                  </span>
                </span>
                <span className={styles.go} aria-hidden="true">
                  <Icon path={DIRECTION[locale] === "rtl" ? ARROW_ICON_BACK : ARROW_ICON} size={20} />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

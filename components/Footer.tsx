import { cacheLife } from "next/cache";
import Link from "next/link";
import { CONTACT, FOOTER_LINKS, SITE, SOCIAL_LINKS } from "@/lib/content";
import SocialIcon from "./SocialIcon";
import styles from "./Footer.module.css";

/** The current year, worked out once and cached (reading the clock while rendering is not allowed otherwise). */
async function Year() {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

/** The foot of every public page: the name, the links, how to reach the studio, the social icons. */
export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.grid}`}>
        <div className={styles.about}>
          <p className={styles.brand}>{SITE.name}</p>
          <p className={styles.tagline}>{SITE.description}</p>
        </div>

        <nav aria-label="Footer">
          <p className={`mono eyebrow ${styles.heading}`}>Explore</p>
          <ul className={styles.list}>
            {FOOTER_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={styles.link}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className={`mono eyebrow ${styles.heading}`}>Contact</p>
          <ul className={styles.list}>
            <li>
              <a href={`tel:${CONTACT.phoneHref}`} className={styles.link}>
                {CONTACT.phone}
              </a>
            </li>
            <li>
              <a href={`mailto:${CONTACT.email}`} className={styles.link}>
                {CONTACT.email}
              </a>
            </li>
          </ul>
          <ul className={styles.social} aria-label="Social media">
            {SOCIAL_LINKS.map((social) => (
              <li key={social.name}>
                <a href={social.href} className={styles.socialLink} aria-label={social.label} target="_blank" rel="noopener noreferrer">
                  <SocialIcon name={social.name} />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className={`container ${styles.base}`}>
        <p className="mono">
          © <Year /> {SITE.name}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}

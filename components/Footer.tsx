import { cacheLife } from "next/cache";
import Link from "next/link";
import { FOOTER_LINKS, SITE } from "@/lib/content";
import styles from "./Footer.module.css";

/** The current year, worked out once and cached (reading the clock while rendering is not allowed otherwise). */
async function Year() {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

/**
 * The foot of every public page: one white pill, the same width as the header above it, with the name
 * on the left, the links in the middle and the copyright on the right.
 */
export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.bar}`}>
        <Link href="/" className={styles.brand} aria-label={`${SITE.name}, home`}>
          {SITE.name}
        </Link>

        <nav aria-label="Footer">
          <ul className={styles.links}>
            {FOOTER_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={styles.link}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <p className={`mono keep-case ${styles.copy}`}>
          © <Year /> {SITE.name}
        </p>
      </div>
    </footer>
  );
}

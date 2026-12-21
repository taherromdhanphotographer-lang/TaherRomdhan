import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/(site)/login/actions";
import { SITE } from "@/lib/content";
import DashNav, { type NavItem } from "./DashNav";
import styles from "./DashShell.module.css";

type DashShellProps = {
  /** "admin" is the studio, with a sidebar; "client" is a client's own area, with a slim bar across the top. */
  variant: "admin" | "client";
  nav: NavItem[];
  children: ReactNode;
};

const LABEL = { admin: "Studio", client: "Your work" } as const;
const HOME = { admin: "/admin", client: "/client" } as const;

/** Two letters for the seal: "Taher Romdhan" becomes "TR". */
const initials = SITE.name
  .split(/\s+/)
  .map((word) => word.slice(0, 1))
  .join("")
  .slice(0, 2)
  .toUpperCase();

/**
 * The frame of a dashboard: the brand, the navigation, a way back to the site and a way out, then the
 * page. Wide screens get a sidebar (studio) or a bar (client); phones get a slim top bar with the
 * navigation as a bar along the bottom edge. It is static: each page checks the session itself.
 */
export default function DashShell({ variant, nav, children }: DashShellProps) {
  return (
    <div className={`${styles.shell} ${variant === "admin" ? styles.admin : styles.client}`} data-variant={variant}>
      <a href="#main" className={`mono ${styles.skip}`}>
        Skip to content
      </a>

      <header className={styles.side}>
        <Link href={HOME[variant]} className={styles.brand}>
          <span className={styles.mark} aria-hidden="true">
            {initials}
          </span>
          <span className={styles.brandText}>
            <span className={styles.brandName}>{SITE.name}</span>
            <span className={`mono ${styles.brandLabel}`}>{LABEL[variant]}</span>
          </span>
        </Link>

        <nav className={styles.nav} aria-label={LABEL[variant]}>
          <DashNav items={nav} />
        </nav>

        <div className={styles.tools}>
          <Link href="/" className={styles.tool}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 4h6v6M20 4l-8.5 8.5M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" />
            </svg>
            <span className={styles.toolText}>View site</span>
          </Link>
          <form action={signOutAction} className={styles.signOut}>
            <button type="submit" className={styles.tool}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9.5 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3.5M15 8l4 4-4 4M19 12H9.5" />
              </svg>
              <span className={styles.toolText}>Sign out</span>
            </button>
          </form>
        </div>
      </header>

      <main id="main" tabIndex={-1} className={styles.main}>
        {children}
      </main>
    </div>
  );
}

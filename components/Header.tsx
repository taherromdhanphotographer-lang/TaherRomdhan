"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CLIENT_AREA, NAV_LINKS, SITE } from "@/lib/content";
import styles from "./Header.module.css";

type HeaderProps = {
  /** The link to highlight, one of the hrefs in NAV_LINKS (the home page highlights "/#gallery"). */
  current?: string;
  /** The sand button on the far right. */
  cta?: { label: string; href: string };
  /** The outlined button beside it (the client area by default); null leaves it out. */
  account?: { label: string; href: string } | null;
  /** Hold the bar at the top of the screen for the whole page (the home page does); otherwise it scrolls away. */
  sticky?: boolean;
};

const DEFAULT_CTA = { label: "Reservation", href: "/#reservation" };

/** A small head and shoulders, drawn in the button's own colour. */
function UserIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5c.9-3.6 3.9-5.5 7.5-5.5s6.6 1.9 7.5 5.5" />
    </svg>
  );
}

/** A small arrow pointing up and to the right, drawn in the button's own colour. */
function ArrowUpRight() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M7 17 17 7M8 7h9v9" />
    </svg>
  );
}

/**
 * The navigation bar, shared by every public page: one small white pill that hangs over the top of the
 * page (and over the hero's photographs), with the name on the left, the links in the middle and two
 * buttons on the right: the client area (outlined) and the main sand one. It scrolls away with the page, unless `sticky` is set: then it stays at
 * the top of the screen however far the page is scrolled.
 */
export default function Header({ current, cta = DEFAULT_CTA, account = CLIENT_AREA, sticky = false }: HeaderProps) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const close = () => setOpen(false);

  return (
    <header
      className={styles.header}
      data-sticky={sticky ? "" : undefined}
      data-scrolled={scrolled || open ? "" : undefined}
      data-open={open ? "" : undefined}
    >
      <div className={`container ${styles.bar}`}>
        <Link href="/" className={styles.brand} onClick={close} aria-label={`${SITE.name}, home`}>
          <span className={styles.dot} aria-hidden="true" />
          {SITE.name}
        </Link>

        <nav id="site-menu" className={styles.nav} aria-label="Main">
          <ul className={styles.links}>
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={styles.link} aria-current={current === link.href ? "page" : undefined} onClick={close}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
          {/* The buttons again, for the folded menu (the bar's own are hidden there). */}
          <div className={`${styles.actions} ${styles.actionsInMenu}`}>
            {account && (
              <Link href={account.href} className={`mono keep-case ${styles.cta} ${styles.account}`} onClick={close}>
                <UserIcon />
                {account.label}
              </Link>
            )}
            <Link href={cta.href} className={`mono keep-case ${styles.cta}`} onClick={close}>
              {cta.label}
              <ArrowUpRight />
            </Link>
          </div>
        </nav>

        <div className={`${styles.actions} ${styles.actionsInBar}`}>
          {account && (
            <Link href={account.href} className={`mono keep-case ${styles.cta} ${styles.account}`}>
              <UserIcon />
              {account.label}
            </Link>
          )}
          <Link href={cta.href} className={`mono keep-case ${styles.cta}`}>
            {cta.label}
            <ArrowUpRight />
          </Link>
        </div>

        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls="site-menu"
          onClick={() => setOpen((value) => !value)}
        >
          <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
          <span className={styles.toggleBars} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

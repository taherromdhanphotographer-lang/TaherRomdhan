"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { NAV_LINKS, SITE } from "@/lib/content";
import styles from "./Header.module.css";

type HeaderProps = {
  /** The link to highlight, one of the hrefs in NAV_LINKS (the home page highlights "/#gallery"). */
  current?: string;
  /** The button on the right. */
  cta?: { label: string; href: string };
};

const DEFAULT_CTA = { label: "Book a session", href: "/#reservation" };

/** The floating navigation bar, shared by every public page. It turns solid once the page scrolls. */
export default function Header({ current, cta = DEFAULT_CTA }: HeaderProps) {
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
    <header className={styles.header} data-scrolled={scrolled || open ? "" : undefined} data-open={open ? "" : undefined}>
      <div className={`container ${styles.bar}`}>
        <Link href="/" className={styles.brand} onClick={close} aria-label={`${SITE.name}, home`}>
          {SITE.name}
        </Link>

        <nav id="site-menu" className={styles.nav} aria-label="Main">
          <ul className={styles.links}>
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className={`mono ${styles.link}`}
                  aria-current={current === link.href ? "page" : undefined}
                  onClick={close}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
          <Link href={cta.href} className={`mono ${styles.cta} ${styles.ctaInMenu}`} onClick={close}>
            {cta.label}
          </Link>
        </nav>

        <Link href={cta.href} className={`mono ${styles.cta} ${styles.ctaInBar}`}>
          {cta.label}
        </Link>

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

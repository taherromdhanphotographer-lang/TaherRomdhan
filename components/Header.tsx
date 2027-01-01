"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CLIENT_AREA_HREF, HOME_NAV_LINKS, NAV_LINKS, SOCIAL_LINKS } from "@/lib/content";
import { LANG_SWITCH, LANG_TAG, localePath, otherLocales } from "@/lib/i18n/config";
import { fill } from "@/lib/i18n/format";
import { useI18n } from "./I18nProvider";
import SocialIcon from "./SocialIcon";
import styles from "./Header.module.css";

type HeaderProps = {
  /** The link to highlight, one of the hrefs in NAV_LINKS (the home page highlights "/#gallery"). */
  current?: string;
  /** The sand button on the far right (the reservation by default). Its href is used as given. */
  cta?: { label: string; href: string };
  /** The outlined button beside it (the client area by default); null leaves it out. */
  account?: { label: string; href: string } | null;
  /** The translated page being shown ("/" or "/collaborations"): the language switch links to it in the other languages. Without it, there is no switch. */
  switchPath?: string;
  /** Hold the bar at the top of the screen for the whole page (the home page does); otherwise it scrolls away. */
  sticky?: boolean;
  /** The home page's look: clear over the hero, with the logo, the home links and the social icons. */
  overlay?: boolean;
};

/** A small head and shoulders, drawn in the button's own colour. */
function UserIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5c.9-3.6 3.9-5.5 7.5-5.5s6.6 1.9 7.5 5.5" />
    </svg>
  );
}

/** A small globe, drawn in the button's own colour, for the language switch. */
function GlobeIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.6 2.6 4 5.7 4 9s-1.4 6.4-4 9c-2.6-2.6-4-5.7-4-9s1.4-6.4 4-9z" />
    </svg>
  );
}

/** A small arrow pointing up and to the right (up and to the left when the page reads right to left), drawn in the button's own colour. */
function ArrowUpRight({ rtl }: { rtl: boolean }) {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={rtl ? "M17 17 7 7M16 7H7v9" : "M7 17 17 7M8 7h9v9"} />
    </svg>
  );
}

/**
 * The navigation bar, shared by every public page: one small white pill that hangs over the top of the
 * page (and over the hero's photographs), with the name on the left, the links in the middle and two
 * buttons on the right: the client area (outlined) and the main sand one. It scrolls away with the page, unless `sticky` is set: then it stays at
 * the top of the screen however far the page is scrolled. The home page's `overlay` variant is not a pill: it is clear over the hero and turns
 * dark once the page is scrolled.
 */
export default function Header({ current, cta, account, switchPath, sticky = false, overlay = false }: HeaderProps) {
  const { locale, dir, t } = useI18n();
  const rtl = dir === "rtl";
  const mainCta = cta ?? { label: t.nav.reservation, href: localePath(locale, "/#reservation") };
  // `undefined` is the client area; null leaves the button out.
  const clientArea = account === undefined ? { label: t.nav.clientArea, href: CLIENT_AREA_HREF } : account;
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const switches = switchPath
    ? otherLocales(locale).map((other) => ({ ...LANG_SWITCH[other], href: localePath(other, switchPath), lang: LANG_TAG[other] }))
    : [];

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

  // The overlay bar's right side: the social profiles, the client area and the language.
  const tools = (
    <>
      {SOCIAL_LINKS.map((link) => (
        <a key={link.name} href={link.href} className={styles.round} aria-label={link.label} target="_blank" rel="noopener noreferrer">
          <SocialIcon name={link.name} />
        </a>
      ))}
      <span className={styles.rule} aria-hidden="true" />
      {clientArea && (
        <Link href={clientArea.href} className={styles.round} aria-label={clientArea.label} title={clientArea.label} onClick={close}>
          <UserIcon />
        </Link>
      )}
      {switches.map((other) => (
        // A plain link, not <Link>: the other language may be another root layout, so the page reloads anyway.
        <a key={other.lang} href={other.href} lang={other.lang} hrefLang={other.lang} className={styles.lang} aria-label={other.title}>
          {other.label}
        </a>
      ))}
    </>
  );

  return (
    <header
      className={overlay ? `${styles.header} ${styles.overlay}` : styles.header}
      data-sticky={sticky ? "" : undefined}
      data-scrolled={scrolled || open ? "" : undefined}
      data-open={open ? "" : undefined}
    >
      <div className={`container ${styles.bar}`}>
        <Link href={localePath(locale, "/")} className={styles.brand} onClick={close} aria-label={fill(t.nav.homeLabel, { name: t.brand.name })}>
          {overlay ? (
            // eslint-disable-next-line @next/next/no-img-element -- a small static logo, shown as it is
            <img src="/wordmark.png" alt="" className={styles.logo} />
          ) : (
            <>
              <span className={styles.dot} aria-hidden="true" />
              {t.brand.name}
            </>
          )}
        </Link>

        <nav id="site-menu" className={styles.nav} aria-label={t.nav.mainLabel}>
          <ul className={styles.links}>
            {(overlay ? HOME_NAV_LINKS : NAV_LINKS).map((link) => (
              <li key={link.href}>
                <Link href={localePath(locale, link.href)} className={styles.link} aria-current={current === link.href ? "page" : undefined} onClick={close}>
                  {t.nav[link.key]}
                </Link>
              </li>
            ))}
          </ul>
          {/* The buttons again, for the folded menu (the bar's own are hidden there). */}
          <div className={`${styles.actions} ${styles.actionsInMenu}`}>
            {overlay ? tools : (
              <>
                {switches.map((other) => (
                  <a key={other.lang} href={other.href} lang={other.lang} hrefLang={other.lang} className={`mono keep-case ${styles.cta} ${styles.account}`} aria-label={other.title}>
                    <GlobeIcon />
                    {other.label}
                  </a>
                ))}
                {clientArea && (
                  <Link href={clientArea.href} className={`mono keep-case ${styles.cta} ${styles.account}`} onClick={close}>
                    <UserIcon />
                    {clientArea.label}
                  </Link>
                )}
                <Link href={mainCta.href} className={`mono keep-case ${styles.cta}`} onClick={close}>
                  {mainCta.label}
                  <ArrowUpRight rtl={rtl} />
                </Link>
              </>
            )}
          </div>
        </nav>

        <div className={`${styles.actions} ${styles.actionsInBar}`}>
          {overlay ? tools : (
            <>
              {switches.map((other) => (
                <a key={other.lang} href={other.href} lang={other.lang} hrefLang={other.lang} className={`mono keep-case ${styles.cta} ${styles.account}`} aria-label={other.title}>
                  <GlobeIcon />
                  {other.label}
                </a>
              ))}
              {clientArea && (
                <Link href={clientArea.href} className={`mono keep-case ${styles.cta} ${styles.account}`}>
                  <UserIcon />
                  {clientArea.label}
                </Link>
              )}
              <Link href={mainCta.href} className={`mono keep-case ${styles.cta}`}>
                {mainCta.label}
                <ArrowUpRight rtl={rtl} />
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls="site-menu"
          onClick={() => setOpen((value) => !value)}
        >
          <span className="sr-only">{open ? t.nav.closeMenu : t.nav.openMenu}</span>
          <span className={styles.toggleBars} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

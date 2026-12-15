"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import styles from "./DashShell.module.css";

export type NavIcon = "overview" | "requests" | "schedule" | "gallery" | "collaborations" | "clients" | "works" | "home";
export type NavItem = { label: string; href: string; icon: NavIcon; /** Highlight for every page under this path. */ prefix?: boolean };

const ICONS: Record<NavIcon, ReactNode> = {
  overview: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </>
  ),
  requests: (
    <>
      <path d="M3.5 13.5 6 5.5a2 2 0 0 1 1.9-1.4h8.2A2 2 0 0 1 18 5.5l2.5 8" />
      <path d="M3.5 13.5V18a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-4.5h-5l-1.5 2.5h-5L8.5 13.5z" />
    </>
  ),
  schedule: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
      <path d="M8 14h2M14 14h2M8 17.2h2" />
    </>
  ),
  // The carousel of the home page: one card in the middle, a sliver of its neighbours on each side.
  gallery: (
    <>
      <rect x="7.5" y="4.5" width="9" height="15" rx="2.5" />
      <path d="M3.5 8v8M20.5 8v8" />
    </>
  ),
  collaborations: (
    <>
      <circle cx="9" cy="12" r="5.5" />
      <circle cx="15" cy="12" r="5.5" />
    </>
  ),
  clients: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.6-3.6 3.1-5.5 6.5-5.5s5.9 1.9 6.5 5.5" />
      <path d="M16 4.7a3.5 3.5 0 0 1 0 6.6M18 14.9c1.9.7 3.1 2.4 3.5 5.1" />
    </>
  ),
  works: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
      <circle cx="9" cy="10" r="1.7" />
      <path d="m4 17.5 4.6-4.4a1.6 1.6 0 0 1 2.2 0l3 2.9 1.9-1.8a1.6 1.6 0 0 1 2.2 0l2.1 2" />
    </>
  ),
  home: (
    <>
      <path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-5.5H9v5.5H5.5A1.5 1.5 0 0 1 4 19z" />
    </>
  ),
};

function Icon({ name }: { name: NavIcon }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

/** The links, with `pathname` deciding which one is current. Empty means none (the fallback). */
export function DashNavLinks({ items, pathname }: { items: NavItem[]; pathname: string }) {
  return (
    <>
      {items.map((item) => {
        const current = item.prefix ? pathname === item.href || pathname.startsWith(`${item.href}/`) : pathname === item.href;
        return (
          <Link key={item.href} href={item.href} className={styles.link} aria-current={current ? "page" : undefined}>
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </>
  );
}

export default function DashNav({ items }: { items: NavItem[] }) {
  return <DashNavLinks items={items} pathname={usePathname()} />;
}

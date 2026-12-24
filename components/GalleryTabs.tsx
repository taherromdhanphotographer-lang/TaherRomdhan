import Link from "next/link";
import styles from "./Dash.module.css";

const TABS = [
  { label: "Selected photographs", href: "/admin/gallery" },
  { label: "Home hero", href: "/admin/gallery/hero" },
] as const;

/** The two parts of the Gallery section. */
export default function GalleryTabs({ current }: { current: (typeof TABS)[number]["href"] }) {
  return (
    <nav className={styles.btnRow} aria-label="Gallery sections">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={`${styles.btn} ${styles.btnSmall} ${tab.href === current ? styles.btnDark : ""}`}
          aria-current={tab.href === current ? "page" : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

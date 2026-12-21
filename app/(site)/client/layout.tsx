import type { Metadata } from "next";
import ClientBackdrop from "@/components/ClientBackdrop";
import { SITE } from "@/lib/content";
import styles from "./layout.module.css";

export const metadata: Metadata = {
  title: { default: `Your work — ${SITE.name}`, template: `%s — ${SITE.name}` },
  // Private area: keep it out of search results.
  robots: { index: false, follow: false },
};

/**
 * The frame is only the site's look turned dark, with its flowing-line backdrop behind; each page checks the
 * session itself (see lib/dal.ts) before it shows anything.
 */
export default function ClientLayout({ children }: LayoutProps<"/client">) {
  return (
    <div className={styles.root}>
      <ClientBackdrop tone="dark" />
      {children}
    </div>
  );
}

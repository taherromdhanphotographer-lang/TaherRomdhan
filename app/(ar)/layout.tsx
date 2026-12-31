import type { Metadata } from "next";
import { Amiri, Aref_Ruqaa, Cairo } from "next/font/google";
import { SITE } from "@/lib/content";
import { DIRECTION, LANG_TAG } from "@/lib/i18n/config";
import "../globals.css";

/*
 * The root layout of the Arabic pages (/ar and /ar/collaborations): the same page as the English one, set
 * right to left, with Arabic typefaces in the places where the English site has its own. The fonts keep the
 * same CSS variables, so every stylesheet picks the Arabic ones up without a change:
 *   --font-sans    body copy (Cairo). `html[dir="rtl"]` in globals.css points --font-display and --font-mono at it too.
 *   --font-hero    the editorial serif for titles, in place of Playfair Display (Amiri, a classical naskh).
 *   --font-name    the calligraphic name on the home hero, in place of Norican (Aref Ruqaa).
 */

const sans = Cairo({
  subsets: ["arabic", "latin"],
  variable: "--font-sans",
  display: "swap",
});

const hero = Amiri({
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
  variable: "--font-hero",
  display: "swap",
});

const name = Aref_Ruqaa({
  subsets: ["arabic", "latin"],
  weight: "700",
  variable: "--font-name",
  display: "swap",
});

export const metadata: Metadata = { metadataBase: new URL(SITE.url), applicationName: SITE.name, openGraph: { type: "website", siteName: SITE.name, images: ["/og-cover.jpg"] } };

export default function ArabicRootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-scroll-behavior: the page scrolls smoothly (globals.css), but not when the router moves between pages.
    <html lang={LANG_TAG.ar} dir={DIRECTION.ar} data-scroll-behavior="smooth" className={`${sans.variable} ${hero.variable} ${name.variable}`}>
      <body>{children}</body>
    </html>
  );
}

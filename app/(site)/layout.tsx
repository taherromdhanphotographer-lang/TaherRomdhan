import type { Metadata } from "next";
import { Instrument_Sans, Norican, Plus_Jakarta_Sans, Playfair_Display, Spline_Sans_Mono } from "next/font/google";
import { SITE } from "@/lib/content";
import { getDictionary } from "@/lib/i18n";
import "../globals.css";

// Headings / logo
const display = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

// The name on the home hero, set on one line: Norican, a smooth, fully connected calligraphic script.
// Its strokes are heavy enough to stay readable over the photo wall (thin scripts disappear into the
// photographs). Used by the home hero only.
const name = Norican({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-name",
  display: "swap",
});

// Editorial serif for the titles in the collaborations page, the feedbacks and the gallery's book.
// The rest of the site keeps its clean sans.
const hero = Playfair_Display({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-hero",
  display: "swap",
});

// Body copy (the template uses the default width axis)
const sans = Instrument_Sans({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-sans",
  display: "swap",
});

// Labels, buttons, prices
const mono = Spline_Sans_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const { title, description } = getDictionary("en").meta.home;

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title,
  description,
  applicationName: SITE.name,
  openGraph: { type: "website", siteName: SITE.name, images: ["/og.jpg"] },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-scroll-behavior: the page scrolls smoothly (globals.css), but not when the router moves between pages.
    <html lang="en" data-scroll-behavior="smooth" className={`${display.variable} ${sans.variable} ${mono.variable} ${hero.variable} ${name.variable}`}>
      <body>{children}</body>
    </html>
  );
}

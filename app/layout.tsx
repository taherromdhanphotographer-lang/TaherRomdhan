import type { Metadata } from "next";
import { Cormorant_Garamond, Instrument_Sans, Plus_Jakarta_Sans, Playfair_Display, Spline_Sans_Mono } from "next/font/google";
import { SITE } from "@/lib/content";
import "./globals.css";

// Headings / logo
const display = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

// The name on the home hero, set on one line: a refined, fashion-magazine Garamond with long, graceful
// strokes that suits the warm ivory and sand palette. Semibold and bold, so the letters stay strong
// over the photo wall. Used by the home hero only.
const name = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["600", "700"],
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

export const metadata: Metadata = {
  title: SITE.title,
  description: SITE.description,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-scroll-behavior: the page scrolls smoothly (globals.css), but not when the router moves between pages.
    <html lang="en" data-scroll-behavior="smooth" className={`${display.variable} ${sans.variable} ${mono.variable} ${hero.variable} ${name.variable}`}>
      <body>{children}</body>
    </html>
  );
}

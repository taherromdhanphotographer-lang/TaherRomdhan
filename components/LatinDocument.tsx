import { Cormorant_Garamond, Instrument_Sans, Norican, Pinyon_Script, Plus_Jakarta_Sans, Playfair_Display, Spline_Sans_Mono } from "next/font/google";
import "@/app/globals.css";

// Headings / logo
const display = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

// The name on the client area's loading screen: Norican, a smooth, fully connected calligraphic script.
const name = Norican({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-name",
  display: "swap",
});

// The script of the home page's accents, close to the "photography" of the logo.
const script = Pinyon_Script({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-script",
  display: "swap",
});

// Editorial serif for the titles in the collaborations page, the gallery's book.
// The rest of the site keeps its clean sans.
const hero = Playfair_Display({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-hero",
  display: "swap",
});

// The home page's navigation links, the line under the logo and its button.
const serif = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-serif",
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

/** The <html> of the pages in Latin script, with their typefaces: what the French root layout and the English one share. */
export default function LatinDocument({ lang, children }: { lang: string; children: React.ReactNode }) {
  return (
    // data-scroll-behavior: the page scrolls smoothly (globals.css), but not when the router moves between pages.
    <html lang={lang} data-scroll-behavior="smooth" className={`${display.variable} ${sans.variable} ${mono.variable} ${hero.variable} ${name.variable} ${serif.variable} ${script.variable}`}>
      <body>{children}</body>
    </html>
  );
}

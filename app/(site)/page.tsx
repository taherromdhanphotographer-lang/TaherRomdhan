import type { Metadata } from "next";
import HomePage from "@/components/HomePage";
import { SITE } from "@/lib/content";

// The page's title and description come from the root layout. This only says where its Arabic version is.
export const metadata: Metadata = {
  alternates: { canonical: "/", languages: { en: "/", "ar-TN": "/ar", "x-default": "/" } },
};

// Tells search engines the site's name and which picture is its logo.
const ABOUT_THE_SITE = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", name: SITE.name, url: SITE.url },
    { "@type": "Organization", name: SITE.name, url: SITE.url, logo: `${SITE.url}/logo.png` },
  ],
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ABOUT_THE_SITE) }} />
      <HomePage locale="en" />
    </>
  );
}

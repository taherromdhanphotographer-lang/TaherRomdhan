import type { Metadata } from "next";
import LatinDocument from "@/components/LatinDocument";
import { SITE } from "@/lib/content";
import { getDictionary } from "@/lib/i18n";

/** The root layout of the French pages (/ and /collaborations), the site's main language. */
const { title, description } = getDictionary("fr").meta.home;

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title,
  description,
  applicationName: SITE.name,
  openGraph: { type: "website", siteName: SITE.name, images: ["/og-cover.jpg"] },
};

export default function FrenchRootLayout({ children }: { children: React.ReactNode }) {
  return <LatinDocument lang="fr">{children}</LatinDocument>;
}

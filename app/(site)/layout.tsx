import type { Metadata } from "next";
import LatinDocument from "@/components/LatinDocument";
import { SITE } from "@/lib/content";
import { getDictionary } from "@/lib/i18n";

/** The root layout of what is in English: /en, the sign-in page and the dashboards. */
const { title, description } = getDictionary("en").meta.home;

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title,
  description,
  applicationName: SITE.name,
  openGraph: { type: "website", siteName: SITE.name, images: ["/og-cover.jpg"] },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <LatinDocument lang="en">{children}</LatinDocument>;
}

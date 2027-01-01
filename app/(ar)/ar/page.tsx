import type { Metadata } from "next";
import HomePage from "@/components/HomePage";
import { getDictionary } from "@/lib/i18n";
import { alternates } from "@/lib/i18n/config";

const { title, description } = getDictionary("ar").meta.home;

export const metadata: Metadata = {
  title,
  description,
  alternates: alternates("ar", "/"),
};

export default function ArabicHome() {
  return <HomePage locale="ar" />;
}

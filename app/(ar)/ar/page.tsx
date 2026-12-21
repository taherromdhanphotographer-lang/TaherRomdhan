import type { Metadata } from "next";
import HomePage from "@/components/HomePage";
import { getDictionary } from "@/lib/i18n";

const { title, description } = getDictionary("ar").meta.home;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/ar", languages: { en: "/", "ar-TN": "/ar", "x-default": "/" } },
};

export default function ArabicHome() {
  return <HomePage locale="ar" />;
}

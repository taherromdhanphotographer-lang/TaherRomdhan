import type { Metadata } from "next";
import HomePage from "@/components/HomePage";
import { alternates } from "@/lib/i18n/config";

// The page's title and description come from the root layout. This only says where its other languages are.
export const metadata: Metadata = {
  alternates: alternates("en", "/"),
};

export default function EnglishHome() {
  return <HomePage locale="en" />;
}

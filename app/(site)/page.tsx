import type { Metadata } from "next";
import HomePage from "@/components/HomePage";

// The page's title and description come from the root layout. This only says where its Arabic version is.
export const metadata: Metadata = {
  alternates: { canonical: "/", languages: { en: "/", "ar-TN": "/ar", "x-default": "/" } },
};

export default function Home() {
  return <HomePage locale="en" />;
}

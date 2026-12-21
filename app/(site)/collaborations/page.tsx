import type { Metadata } from "next";
import CollaborationsPage from "@/components/CollaborationsPage";
import { getDictionary } from "@/lib/i18n";

const { title, description } = getDictionary("en").meta.collab;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/collaborations", languages: { en: "/collaborations", "ar-TN": "/ar/collaborations", "x-default": "/collaborations" } },
};

export default function Collaborations() {
  return <CollaborationsPage locale="en" />;
}

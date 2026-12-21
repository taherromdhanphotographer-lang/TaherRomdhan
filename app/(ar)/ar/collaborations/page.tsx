import type { Metadata } from "next";
import CollaborationsPage from "@/components/CollaborationsPage";
import { getDictionary } from "@/lib/i18n";

const { title, description } = getDictionary("ar").meta.collab;

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: "/ar/collaborations",
    languages: { en: "/collaborations", "ar-TN": "/ar/collaborations", "x-default": "/collaborations" },
  },
};

export default function ArabicCollaborations() {
  return <CollaborationsPage locale="ar" />;
}

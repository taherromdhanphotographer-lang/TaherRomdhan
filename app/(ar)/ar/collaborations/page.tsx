import type { Metadata } from "next";
import CollaborationsPage from "@/components/CollaborationsPage";
import { getDictionary } from "@/lib/i18n";
import { alternates } from "@/lib/i18n/config";

const { title, description } = getDictionary("ar").meta.collab;

export const metadata: Metadata = {
  title,
  description,
  alternates: alternates("ar", "/collaborations"),
};

export default function ArabicCollaborations() {
  return <CollaborationsPage locale="ar" />;
}

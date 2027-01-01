import type { Metadata } from "next";
import CollaborationsPage from "@/components/CollaborationsPage";
import { getDictionary } from "@/lib/i18n";
import { alternates } from "@/lib/i18n/config";

const { title, description } = getDictionary("fr").meta.collab;

export const metadata: Metadata = {
  title,
  description,
  alternates: alternates("fr", "/collaborations"),
};

export default function FrenchCollaborations() {
  return <CollaborationsPage locale="fr" />;
}

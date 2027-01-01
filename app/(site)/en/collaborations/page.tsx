import type { Metadata } from "next";
import CollaborationsPage from "@/components/CollaborationsPage";
import { getDictionary } from "@/lib/i18n";
import { alternates } from "@/lib/i18n/config";

const { title, description } = getDictionary("en").meta.collab;

export const metadata: Metadata = {
  title,
  description,
  alternates: alternates("en", "/collaborations"),
};

export default function Collaborations() {
  return <CollaborationsPage locale="en" />;
}

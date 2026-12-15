import type { Metadata } from "next";
import CollabManager from "@/components/CollabManager";
import { listAdminCollaborations } from "@/lib/dal";

export const metadata: Metadata = { title: "Collaborations" };

export default async function CollaborationsAdminPage() {
  return <CollabManager collaborations={await listAdminCollaborations()} />;
}

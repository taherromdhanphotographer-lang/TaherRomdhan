import type { Metadata } from "next";
import CollabManager from "@/components/CollabManager";
import { getCollabAdminData } from "@/lib/dal";

export const metadata: Metadata = { title: "Bon plan" };

export default async function CollaborationsAdminPage() {
  return <CollabManager {...(await getCollabAdminData())} />;
}

import type { Metadata } from "next";
import WorksManager from "@/components/WorksManager";
import { listAllWorks } from "@/lib/dal";

export const metadata: Metadata = { title: "Works" };

export default async function WorksAdminPage() {
  const { works, clients } = await listAllWorks();
  return <WorksManager works={works} clients={clients} />;
}

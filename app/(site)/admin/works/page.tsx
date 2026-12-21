import type { Metadata } from "next";
import WorksManager from "@/components/WorksManager";
import { getWorksByClient } from "@/lib/dal";

export const metadata: Metadata = { title: "Works" };

export default async function WorksAdminPage() {
  return <WorksManager {...(await getWorksByClient())} />;
}

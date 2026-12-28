import type { Metadata } from "next";
import PacksManager from "@/components/PacksManager";
import { getPacksAdminData } from "@/lib/dal";

export const metadata: Metadata = { title: "Packs" };

export default async function PacksAdminPage() {
  return <PacksManager packs={await getPacksAdminData()} />;
}

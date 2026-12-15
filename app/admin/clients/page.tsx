import type { Metadata } from "next";
import ClientsManager from "@/components/ClientsManager";
import { listClients } from "@/lib/dal";

export const metadata: Metadata = { title: "Clients" };

export default async function ClientsAdminPage() {
  return <ClientsManager clients={await listClients()} />;
}

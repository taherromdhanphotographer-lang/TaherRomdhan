import type { Metadata } from "next";
import RequestsBoard from "@/components/RequestsBoard";
import { getRequests } from "@/lib/dal";

export const metadata: Metadata = { title: "Requests" };

export default async function RequestsAdminPage() {
  // Newest first already: new requests are put at the front of the list when they are saved.
  const { reservations, taken, now } = await getRequests();
  return <RequestsBoard reservations={reservations} taken={taken} now={now} />;
}

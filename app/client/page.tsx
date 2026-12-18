import type { Metadata } from "next";
import ClientIntro from "@/components/ClientIntro";
import ClientStage from "@/components/ClientStage";
import { getClientMedia } from "@/lib/dal";
import { SITE } from "@/lib/content";

export const metadata: Metadata = { title: "Your gallery" };

/**
 * The client's area: their videos and photographs, shown the way a streaming service shows its
 * titles (see ClientStage). The loading screen covers the first load (see ClientIntro).
 */
export default async function ClientHomePage() {
  const { client, items } = await getClientMedia();

  return (
    <>
      <ClientIntro brand={SITE.name} />
      <ClientStage brand={SITE.name} firstName={client.name.split(" ")[0]} items={items} />
    </>
  );
}

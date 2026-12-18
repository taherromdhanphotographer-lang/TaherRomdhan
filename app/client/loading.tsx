import ClientLoader from "@/components/ClientLoader";
import { SITE } from "@/lib/content";

/** Shown while the client's page checks the session and loads their gallery: the same loading screen as the intro. */
export default function Loading() {
  return <ClientLoader brand={SITE.name} />;
}

import ClientLoader from "@/components/ClientLoader";

/** Shown while the client's page checks the session and loads their gallery: the same spinner screen as the intro. */
export default function Loading() {
  return <ClientLoader />;
}

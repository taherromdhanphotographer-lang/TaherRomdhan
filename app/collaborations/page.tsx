import type { Metadata } from "next";
import CollabHero from "@/components/CollabHero";
import CollabMarquee from "@/components/CollabMarquee";
import CollabProcess from "@/components/CollabProcess";
import CollabRequest from "@/components/CollabRequest";
import CollabShowcase from "@/components/CollabShowcase";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import { getCollaborations } from "@/lib/collaborations";
import { SITE } from "@/lib/content";

export const metadata: Metadata = {
  title: `Collaborations — ${SITE.name}`,
  description: `Brands, designers, venues and artists ${SITE.name} has made work with, and an open invitation to propose the next collaboration.`,
};

export default async function CollaborationsPage() {
  // The studio edits these in the dashboard; the read is cached, so the page stays static until it does.
  const collaborations = await getCollaborations();
  const partners = [...new Set(collaborations.map((item) => item.partner))];

  return (
    <>
      <Header current="/collaborations" cta={{ label: "Collaborate", href: "#request" }} />
      <main>
        <CollabHero collaborations={collaborations} />
        {partners.length > 0 && <CollabMarquee items={partners} />}
        <CollabShowcase collaborations={collaborations} />
        <CollabProcess />
        <CollabRequest />
      </main>
      <Footer />
    </>
  );
}

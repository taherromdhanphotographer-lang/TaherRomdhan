import About from "@/components/About";
import Feedbacks from "@/components/Feedbacks";
import Footer from "@/components/Footer";
import Gallery from "@/components/Gallery";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import Reservation from "@/components/Reservation";
import Ticker from "@/components/Ticker";
import { getGallery } from "@/lib/gallery";

export default async function Home() {
  // The studio edits the gallery in the dashboard; the read is cached, so the page stays static until it does.
  const gallery = await getGallery();

  return (
    <>
      {/* Sticky: the bar stays at the top of the screen for the whole page. The template highlights
          "Gallery" on the home page. */}
      <Header current="/#gallery" sticky />
      <main>
        <Hero />
        <Ticker />
        <About />
        <Gallery categories={gallery.categories} items={gallery.items} />
        <Reservation />
        <Feedbacks />
      </main>
      <Footer />
    </>
  );
}

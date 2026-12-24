import About from "@/components/About";
import Feedbacks from "@/components/Feedbacks";
import Footer from "@/components/Footer";
import Gallery from "@/components/Gallery";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import { I18nProvider } from "@/components/I18nProvider";
import Reservation from "@/components/Reservation";
import Ticker from "@/components/Ticker";
import { getGallery } from "@/lib/gallery";
import { getHeroImages } from "@/lib/hero";
import { heroWall } from "@/lib/hero-model";
import { getDictionary } from "@/lib/i18n";
import { localePath, otherLocale, type Locale } from "@/lib/i18n/config";

/**
 * The home page, in one language. The English page (app/(site)/page.tsx) and the Arabic one (app/(ar)/ar/page.tsx)
 * are this same page: each only says which language it is.
 */
export default async function HomePage({ locale }: { locale: Locale }) {
  // The studio edits the gallery in the dashboard; the read is cached, so the page stays static until it does.
  const [gallery, heroImages] = await Promise.all([getGallery(), getHeroImages()]);

  return (
    <I18nProvider locale={locale} dictionary={getDictionary(locale)}>
      {/* Sticky: the bar stays at the top of the screen for the whole page. The template highlights
          "Gallery" on the home page. */}
      <Header current="/#gallery" sticky switchHref={localePath(otherLocale(locale), "/")} />
      <main>
        <Hero locale={locale} wall={heroWall(heroImages)} />
        <Ticker locale={locale} />
        <About locale={locale} />
        <Gallery categories={gallery.categories} items={gallery.items} />
        <Reservation />
        <Feedbacks />
      </main>
      <Footer locale={locale} />
    </I18nProvider>
  );
}

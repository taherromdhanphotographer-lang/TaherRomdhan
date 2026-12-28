import Feedbacks from "@/components/Feedbacks";
import Footer from "@/components/Footer";
import Gallery from "@/components/Gallery";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import { I18nProvider } from "@/components/I18nProvider";
import Packs from "@/components/Packs";
import Reservation from "@/components/Reservation";
import Ticker from "@/components/Ticker";
import { getGallery } from "@/lib/gallery";
import { getHeroImages } from "@/lib/hero";
import { getPacks } from "@/lib/packs";
import { getDictionary } from "@/lib/i18n";
import { localePath, otherLocale, type Locale } from "@/lib/i18n/config";

/**
 * The home page, in one language. The English page (app/(site)/page.tsx) and the Arabic one (app/(ar)/ar/page.tsx)
 * are this same page: each only says which language it is.
 */
export default async function HomePage({ locale }: { locale: Locale }) {
  // The studio edits the gallery and the packs in the dashboard; the reads are cached, so the page stays static until it does.
  const [gallery, heroImages, packs] = await Promise.all([getGallery(), getHeroImages(), getPacks()]);

  return (
    <I18nProvider locale={locale} dictionary={getDictionary(locale)}>
      {/* The home page's dark brown theme (app/globals.css). */}
      <div className="theme-espresso">
        {/* Sticky: the bar stays at the top of the screen for the whole page. */}
        <Header current="/" sticky overlay switchHref={localePath(otherLocale(locale), "/")} />
        <main>
          <Hero locale={locale} photos={heroImages} />
          <Ticker locale={locale} />
          <Gallery categories={gallery.categories} items={gallery.items} />
          <Packs locale={locale} packs={packs} />
          <Reservation />
          <Feedbacks />
        </main>
        <Footer locale={locale} />
      </div>
    </I18nProvider>
  );
}

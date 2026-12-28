import CollabHero from "@/components/CollabHero";
import CollabMarquee from "@/components/CollabMarquee";
import CollabProcess from "@/components/CollabProcess";
import CollabShowcase from "@/components/CollabShowcase";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import { I18nProvider } from "@/components/I18nProvider";
import { getCollabCategories, getCollaborations } from "@/lib/collaborations";
import { getDictionary } from "@/lib/i18n";
import { localePath, otherLocale, type Locale } from "@/lib/i18n/config";

/**
 * The collaborations page, in one language. The English page (app/(site)/collaborations/page.tsx) and the Arabic
 * one (app/(ar)/ar/collaborations/page.tsx) are this same page: each only says which language it is.
 */
export default async function CollaborationsPage({ locale }: { locale: Locale }) {
  // The studio edits these in the dashboard; the read is cached, so the page stays static until it does.
  const [collaborations, categories] = await Promise.all([getCollaborations(), getCollabCategories()]);
  const t = getDictionary(locale);

  return (
    <I18nProvider locale={locale} dictionary={t}>
      <div className="theme-espresso">
      <Header current="/collaborations" sticky overlay switchHref={localePath(otherLocale(locale), "/collaborations")} />
      <main>
        <CollabHero collaborations={collaborations} locale={locale} />
        <CollabMarquee locale={locale} />
        <CollabShowcase collaborations={collaborations} categories={categories} />
        <CollabProcess locale={locale} />
      </main>
      <Footer locale={locale} />
      </div>
    </I18nProvider>
  );
}

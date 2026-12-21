import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import Bokeh, { type Light } from "@/components/Bokeh";
import FlowLines, { CREAM, DEEP, SAND, type FlowLine } from "@/components/FlowLines";
import Header from "@/components/Header";
import { I18nProvider } from "@/components/I18nProvider";
import LoginForm from "@/components/LoginForm";
import styles from "@/components/Login.module.css";
import { getSession } from "@/lib/auth";
import { SITE } from "@/lib/content";
import { getDictionary } from "@/lib/i18n";
import { DEMO_CLIENTS } from "@/lib/seed";

export const metadata: Metadata = {
  title: `Sign in — ${SITE.name}`,
  robots: { index: false, follow: false },
};

/** Flowing lines and rising lights behind the card (see FlowLines and Bokeh): the same quiet motion
 *  as the collaborations hero. */
const LINES_A: FlowLine[] = [
  { y: 130, amp: 90, flip: 1, width: 1.4, opacity: 0.38, color: SAND },
  { y: 360, amp: 120, flip: -1, width: 1.2, opacity: 0.24, color: CREAM },
  { y: 600, amp: 80, flip: 1, width: 2, opacity: 0.28, color: DEEP },
  { y: 840, amp: 130, flip: -1, width: 1.2, opacity: 0.28, color: SAND },
];

const LINES_B: FlowLine[] = [
  { y: 240, amp: 140, flip: -1, width: 1, opacity: 0.2, color: CREAM },
  { y: 500, amp: 100, flip: 1, width: 1.6, opacity: 0.3, color: SAND },
  { y: 740, amp: 150, flip: -1, width: 1, opacity: 0.18, color: CREAM },
];

const LIGHTS: Light[] = [
  { x: 6, size: 44, blur: 3, alpha: 0.5, dur: 26, delay: -4, drift: 40 },
  { x: 17, size: 20, blur: 1, alpha: 0.6, dur: 19, delay: -13, drift: -30 },
  { x: 28, size: 70, blur: 6, alpha: 0.26, dur: 32, delay: -22, drift: 60 },
  { x: 41, size: 26, blur: 2, alpha: 0.5, dur: 22, delay: -8, drift: -20 },
  { x: 58, size: 18, blur: 0.5, alpha: 0.7, dur: 17, delay: -15, drift: 24 },
  { x: 70, size: 60, blur: 5, alpha: 0.28, dur: 30, delay: -26, drift: -50 },
  { x: 82, size: 30, blur: 2, alpha: 0.5, dur: 21, delay: -2, drift: 36 },
  { x: 93, size: 42, blur: 3, alpha: 0.4, dur: 25, delay: -18, drift: -34 },
];

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <>
      {/* No client-area button here: this is the client area. */}
      <I18nProvider locale="en" dictionary={getDictionary("en")}>
        <Header cta={{ label: "Back to site", href: "/" }} account={null} />
      </I18nProvider>
      <main className={styles.page}>
        {/* The stage: two slow lights, line art and bokeh behind the card. All decorative. */}
        <span className={`${styles.glow} ${styles.glowA}`} aria-hidden="true" />
        <span className={`${styles.glow} ${styles.glowB}`} aria-hidden="true" />
        <FlowLines lines={LINES_A} className={`${styles.lines} ${styles.linesA}`} />
        <FlowLines lines={LINES_B} className={`${styles.lines} ${styles.linesB}`} />
        <Bokeh lights={LIGHTS} rise={900} phoneCount={5} />

        <div className={`container ${styles.wrap}`}>
          <section className={styles.card} aria-labelledby="login-title">
            {/* Reading the URL and the session needs the request, so it streams in; the form shows at once. */}
            <Suspense fallback={<LoginForm initialRole="client" />}>
              <LoginPanel searchParams={searchParams} />
            </Suspense>
          </section>
        </div>
      </main>
    </>
  );
}

async function LoginPanel({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { role } = await searchParams;

  // Someone who is already signed in goes straight to their dashboard.
  const session = await getSession();
  if (session) redirect(session.role === "admin" ? "/admin" : "/client");

  const demo =
    process.env.NODE_ENV === "production"
      ? undefined
      : { email: DEMO_CLIENTS[0].email, code: DEMO_CLIENTS[0].code };

  return <LoginForm initialRole={role === "admin" ? "admin" : "client"} demo={demo} />;
}

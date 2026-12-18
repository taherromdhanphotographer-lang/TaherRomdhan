"use client";

import { useEffect, useState } from "react";
import ClientLoader from "./ClientLoader";

/** How long the loading screen stays up, and how long its fade-out takes (see ClientLoader.module.css). */
const SHOW_MS = 1400;
const FADE_MS = 750;

/**
 * The loading screen that covers the client's gallery on the first load. While it is up, the page
 * root carries data-intro="on" (ClientStage holds its content back until it is gone); then the screen
 * fades out and removes itself. If these scripts never run, ClientLoader fades out on its own.
 */
export default function ClientIntro({ brand }: { brand: string }) {
  const [phase, setPhase] = useState<"showing" | "leaving" | "gone">("showing");

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.intro = "on";
    const leave = window.setTimeout(() => {
      delete root.dataset.intro;
      setPhase("leaving");
    }, SHOW_MS);
    const remove = window.setTimeout(() => setPhase("gone"), SHOW_MS + FADE_MS);
    return () => {
      window.clearTimeout(leave);
      window.clearTimeout(remove);
      delete root.dataset.intro;
    };
  }, []);

  if (phase === "gone") return null;
  return <ClientLoader brand={brand} leaving={phase === "leaving"} failsafe />;
}

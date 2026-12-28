"use client";

import { useEffect, useState } from "react";
import Image from "./MediaImage";
import styles from "./Hero.module.css";

/** How long each photograph stays before the next one fades in. */
const SLIDE_MS = 5500;

/**
 * The hero's slideshow: one photograph at a time, cross-fading into the next while it slowly zooms. Behind each
 * one, a blurred copy fills the rest of the screen, so a portrait photograph never needs cropping to a wide shape.
 *
 * Only the photographs already reached (and the one after) are in the page, so a long set is not loaded at once.
 * It holds still for visitors who ask for reduced motion, and while the tab is hidden.
 */
export default function HeroSlideshow({ photos }: { photos: string[] }) {
  const [{ active, reached }, setSlide] = useState({ active: 0, reached: 0 });

  useEffect(() => {
    if (photos.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setSlide((slide) => {
        const next = (slide.active + 1) % photos.length;
        return { active: next, reached: Math.max(slide.reached, next) };
      });
    }, SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [photos.length]);

  return (
    <div className={styles.slides} aria-hidden="true">
      {photos.slice(0, reached + 2).map((src, i) => (
        <div key={src} className={styles.slide} data-active={i === active ? "" : undefined}>
          <div className={styles.backdrop}>
            <Image src={src} alt="" fill sizes="25vw" loading={i === 0 ? "eager" : "lazy"} />
          </div>
          <div className={styles.frame}>
            <Image
              src={src}
              variant="preview"
              alt=""
              fill
              quality={90}
              sizes="(max-width: 820px) 100vw, 64vw"
              loading={i === 0 ? "eager" : "lazy"}
              fetchPriority={i === 0 ? "high" : "auto"}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

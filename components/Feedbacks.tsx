"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { TESTIMONIALS } from "@/lib/content";
import styles from "./Feedbacks.module.css";

/** Client feedback as a slider of cards: scroll, swipe, or use the arrows (and the arrow keys). */
export default function Feedbacks() {
  const track = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);

  const goTo = useCallback((next: number) => {
    const node = track.current;
    if (!node) return;
    const clamped = Math.max(0, Math.min(TESTIMONIALS.length - 1, next));
    const card = node.children[clamped] as HTMLElement | undefined;
    card?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
  }, []);

  // Follow the scroll position, so the dots and arrows match swiping.
  useEffect(() => {
    const node = track.current;
    if (!node) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const first = node.children[0] as HTMLElement | undefined;
        const step = first ? first.offsetWidth + 24 : 1;
        setIndex(Math.round(node.scrollLeft / step));
      });
    };
    node.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      node.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <section id="feedbacks" className={styles.section} aria-labelledby="feedbacks-title">
      <div className="container">
        <header className={styles.head}>
          <div>
            <p className="mono eyebrow">Feedbacks</p>
            <h2 id="feedbacks-title" className={styles.title}>
              Kind words
            </h2>
          </div>
          <div className={styles.arrows}>
            <button type="button" className={styles.arrow} onClick={() => goTo(index - 1)} disabled={index <= 0} aria-label="Previous feedback">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M19 12H5m6-6-6 6 6 6" />
              </svg>
            </button>
            <button type="button" className={styles.arrow} onClick={() => goTo(index + 1)} disabled={index >= TESTIMONIALS.length - 1} aria-label="Next feedback">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14m-6-6 6 6-6 6" />
              </svg>
            </button>
          </div>
        </header>
      </div>

      <ul
        ref={track}
        className={styles.track}
        tabIndex={0}
        aria-label="Client feedback"
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") goTo(index + 1);
          if (event.key === "ArrowLeft") goTo(index - 1);
        }}
      >
        {TESTIMONIALS.map((item) => (
          <li key={item.name} className={styles.card}>
            <svg className={styles.mark} width="34" height="26" viewBox="0 0 34 26" fill="currentColor" aria-hidden="true">
              <path d="M0 26V15.6C0 6.6 4.6 1.2 13 0l1.3 3.6C9.8 5 7.7 8 7.5 12H14v14H0Zm20 0V15.6C20 6.6 24.6 1.2 33 0l1 3.6C29.8 5 27.7 8 27.5 12H34v14H20Z" />
            </svg>
            <blockquote className={styles.quote}>{item.quote}</blockquote>
            <footer className={styles.who}>
              <span className={styles.name}>{item.name}</span>
              <span className={`mono ${styles.role}`}>{item.role}</span>
            </footer>
          </li>
        ))}
      </ul>
    </section>
  );
}

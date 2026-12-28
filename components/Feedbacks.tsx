"use client";

import Ambient from "./Ambient";
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { TESTIMONIALS } from "@/lib/content";
import { fill } from "@/lib/i18n/format";
import { useI18n } from "./I18nProvider";
import styles from "./Feedbacks.module.css";

/** How many cards on each side of the middle one are drawn; the rest wait, invisible, off to the sides. */
const REACH = 2;

/** The share of a card's width the pointer must drag before the carousel moves on. */
const DRAG_THRESHOLD = 0.14;

/** "Karim & Salma Trabelsi" -> "KS": the first letters of the first two names. */
function initials(name: string) {
  return name
    .split(/\s+/)
    .filter((word) => /^\p{L}/u.test(word))
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

function Star() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="m12 2.6 2.9 6.2 6.7.8-5 4.6 1.4 6.7L12 17.6l-6 3.3 1.4-6.7-5-4.6 6.7-.8z" />
    </svg>
  );
}

/**
 * Client feedback as a loop of cards. The one in the middle is raised and a little larger, its
 * neighbours sit either side and recede, and the carousel never runs out: after the last card comes
 * the first again. Move it with the arrows, the arrow keys, or by dragging or swiping. Every third
 * card is set in sand instead of white.
 */
export default function Feedbacks() {
  const { locale, dir, t } = useI18n();
  const text = t.feedbacks;
  const count = TESTIMONIALS.length;
  const [active, setActive] = useState(0);
  // While the pointer drags, the cards follow it (in pixels); null otherwise.
  const [drag, setDrag] = useState<number | null>(null);
  const gesture = useRef<{ x: number; width: number } | null>(null);

  const go = (steps: number) => setActive((current) => (((current + steps) % count) + count) % count);

  /** Signed distance (in cards) from the middle card, going the short way round the loop. */
  const offsetOf = (index: number) => {
    const raw = (((index - active) % count) + count) % count;
    return raw > count / 2 ? raw - count : raw;
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const card = event.currentTarget.querySelector<HTMLElement>("[data-slide]");
    gesture.current = { x: event.clientX, width: card?.offsetWidth ?? 400 };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = gesture.current;
    if (!state) return;
    const dx = event.clientX - state.x;
    // A few pixels of wobble are not a drag, so a plain click stays a click.
    if (drag === null && Math.abs(dx) < 6) return;
    if (drag === null) event.currentTarget.setPointerCapture(event.pointerId);
    setDrag(dx);
  };

  const endDrag = () => {
    const state = gesture.current;
    gesture.current = null;
    if (!state || drag === null) return;
    const moved = drag / state.width;
    setDrag(null);
    if (moved <= -DRAG_THRESHOLD) go(1);
    else if (moved >= DRAG_THRESHOLD) go(-1);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      go(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(-1);
    }
  };

  return (
    <section id="feedbacks" className={styles.section} aria-labelledby="feedbacks-title">
      <Ambient variant="threads" />
      <div className="container">
        <header className={styles.head}>
          <div className={styles.heading}>
            <p className="mono eyebrow kicker">{text.eyebrow}</p>
            <h2 id="feedbacks-title" className={styles.title}>
              {text.titleLead} <span className={styles.mark}>{text.titleMark}</span>
            </h2>
          </div>
          {/* The arrows follow the cards, which move left and right in every language. */}
          <div className={styles.arrows} dir="ltr">
            <button type="button" className={styles.arrow} onClick={() => go(-1)} aria-label={text.previous}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M19 12H5m6-6-6 6 6 6" />
              </svg>
            </button>
            <button type="button" className={styles.arrow} onClick={() => go(1)} aria-label={text.next}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14m-6-6 6 6-6 6" />
              </svg>
            </button>
          </div>
        </header>
      </div>

      <div
        className={`${styles.viewport} ${drag !== null ? styles.dragging : ""}`}
        role="group"
        aria-roledescription="carousel"
        aria-label={text.label}
        // The cards slide left and right with the arrow keys and swipes in every language; their text reads in the page's direction.
        dir="ltr"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDragStart={(event) => event.preventDefault()}
      >
        <div className={styles.stage} style={{ "--drag": `${drag ?? 0}px` } as CSSProperties}>
          {TESTIMONIALS.map((testimonial, index) => {
            // The Arabic page shows a card's Arabic quote and role when it has them.
            const item = locale === "ar" && testimonial.ar ? { ...testimonial, ...testimonial.ar } : testimonial;
            const offset = offsetOf(index);
            const near = Math.abs(offset) <= REACH;
            return (
              <article
                key={item.name}
                data-slide
                className={`${styles.card} ${index % 3 === 0 ? styles.featured : ""}`}
                style={{ "--d": offset, "--a": Math.abs(offset) } as CSSProperties}
                data-active={offset === 0 ? "" : undefined}
                data-near={near ? "" : undefined}
                role="group"
                dir={dir}
                aria-roledescription="slide"
                aria-label={fill(text.slide, { i: index + 1, n: count })}
                aria-hidden={near ? undefined : true}
                inert={near ? undefined : true}
              >
                <div className={styles.top}>
                  <span className={styles.mark2} aria-hidden="true">
                    “
                  </span>
                  <span className={styles.stars} role="img" aria-label={text.stars}>
                    <Star />
                    <Star />
                    <Star />
                    <Star />
                    <Star />
                  </span>
                </div>
                <blockquote className={styles.quote}>{item.quote}</blockquote>
                <footer className={styles.who}>
                  <span className={styles.avatar} aria-hidden="true">
                    {initials(item.name)}
                  </span>
                  <span className={styles.person}>
                    <span className={styles.name}>{item.name}</span>
                    <span className={`mono keep-case ${styles.role}`}>{item.role}</span>
                  </span>
                </footer>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

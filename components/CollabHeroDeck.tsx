"use client";

import { useEffect, useRef, useState } from "react";
import Image from "./MediaImage";
import type { Collaboration } from "@/lib/content";
import styles from "./CollabHeroDeck.module.css";

/** When the first photograph is sent away (long enough after the page opens for all three to have
 *  unfolded and been looked at), and how long each one stays in front after that. */
const FIRST_MS = 6400;
const INTERVAL_MS = 5400;

/** How long the photograph on top takes to leave, and the short beat after that before it reappears at
 *  the back (so it never travels across the deck on its way there). */
const LEAVE_MS = 1100;
const PARK_MS = 90;

/** How long the opening unfolding lasts (the two photographs behind slide out from the first one). */
const INTRO_MS = 2800;

/** How many photographs can be seen at once: the one in front and two more stepping out behind it. */
const VISIBLE = 3;

/** The deck shows the latest few collaborations, not all of them. */
const MAX_PHOTOS = 8;

type Photo = { src: string; slug: string };

/**
 * Three photographs in a row of steps, all in sight: a large one in front, and two more stepping out to
 * the right behind it, each a little smaller. They unfold when the page opens; then, every few seconds,
 * the one in front is lifted away, the others each move up a step, and the next photograph arrives at the
 * end. Every move is one eased glide with a calm pause in between. It waits while the tab is hidden or
 * the hero is off screen, and does not move at all for someone who asks for less motion. Purely
 * decorative, so hidden from assistive technology.
 */
export default function CollabHeroDeck({ items }: { items: Collaboration[] }) {
  const photos = items.flatMap((item): Photo[] => (item.src ? [{ src: item.src, slug: item.slug }] : [])).slice(0, MAX_PHOTOS);
  const count = photos.length;

  // Which photograph is in front; which is on its way out; which has just left and is being put back.
  const [active, setActive] = useState(0);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [parked, setParked] = useState<number | null>(null);
  const [intro, setIntro] = useState(true);
  const activeRef = useRef(0);
  const deckRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opening = setTimeout(() => setIntro(false), INTRO_MS);
    return () => clearTimeout(opening);
  }, []);

  useEffect(() => {
    const deck = deckRef.current;
    if (!deck || count < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let onScreen = true;
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
    });
    observer.observe(deck);

    let next: ReturnType<typeof setTimeout> | undefined;
    let landed: ReturnType<typeof setTimeout> | undefined;
    let unparked: ReturnType<typeof setTimeout> | undefined;

    const advance = () => {
      if (onScreen && !document.hidden) {
        const from = activeRef.current;
        const to = (from + 1) % count;
        activeRef.current = to;
        setLeaving(from);
        setActive(to);
        clearTimeout(landed);
        clearTimeout(unparked);
        landed = setTimeout(() => {
          // The photograph that left is put at the back out of sight, then allowed to take its place.
          setLeaving(null);
          setParked(from);
          unparked = setTimeout(() => setParked(null), PARK_MS);
        }, LEAVE_MS);
      }
      next = setTimeout(advance, INTERVAL_MS);
    };
    next = setTimeout(advance, FIRST_MS);

    return () => {
      clearTimeout(next);
      clearTimeout(landed);
      clearTimeout(unparked);
      observer.disconnect();
    };
  }, [count]);

  if (count === 0) return null;

  return (
    <div className={styles.deck} ref={deckRef} data-intro={intro ? "" : undefined} aria-hidden="true">
      {photos.map((photo, index) => {
        // 0 is the front; 1 and 2 are the steps behind it; the rest wait out of sight at the back.
        const place = parked === index ? count : (index - active + count) % count;
        return (
          <div
            key={photo.slug}
            className={styles.card}
            data-place={place < VISIBLE ? place : "back"}
            data-leaving={index === leaving ? "" : undefined}
            data-parked={index === parked ? "" : undefined}
          >
            <Image
              variant="preview"
              src={photo.src}
              alt=""
              fill
              quality={90}
              // They are all inside the window (the ones at the back are only invisible), so none of them waits.
              loading="eager"
              fetchPriority={index === 0 ? "high" : undefined}
              sizes="(max-width: 900px) 56vw, (max-width: 1800px) 360px, 440px"
              className={styles.photo}
              // Bias the crop upward so faces stay in frame when a portrait shot fills a wider slot.
              style={{ objectFit: "cover", objectPosition: "50% 35%" }}
            />
          </div>
        );
      })}
    </div>
  );
}

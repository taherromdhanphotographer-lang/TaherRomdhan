"use client";

import { useEffect, useRef } from "react";
import type { Collaboration } from "@/lib/content";
import Photo from "./Photo";
import styles from "./CollabHeroStack.module.css";

/**
 * Three photographs fanned out and floating. On a device with a mouse they also drift a little the
 * other way from the pointer, each at its own depth, so the stack feels like it has layers.
 * Purely decorative: it is hidden from assistive technology.
 */
export default function CollabHeroStack({ items }: { items: Collaboration[] }) {
  const stackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stack = stackRef.current;
    if (!stack) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    if (!fine.matches) return;

    let frame = 0;
    const aim = (x: number, y: number) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        stack.style.setProperty("--px", x.toFixed(3));
        stack.style.setProperty("--py", y.toFixed(3));
      });
    };
    // -1 to 1 across the whole window, so the stack responds wherever the pointer is on the hero.
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      aim((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1);
    };
    const onLeave = () => aim(0, 0);

    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  const latest = items[0];

  return (
    <div className={styles.stack} ref={stackRef} aria-hidden="true">
      {items.map((item, index) => (
        <div key={item.slug} className={styles.slot}>
          <div className={styles.card}>
            {/* The middle photograph is the largest on screen, so it is the one to load first. */}
            <Photo src={item.src} alt="" sizes="(max-width: 900px) 40vw, 300px" priority={index === 1} />
          </div>
        </div>
      ))}

      {latest && (
        <p className={`mono ${styles.badge}`}>
          <span className={styles.badgeDot} />
          Latest · {latest.partner}
        </p>
      )}
    </div>
  );
}

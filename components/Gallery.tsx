"use client";

import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type { GalleryItem } from "@/lib/content";
import { ALL_TAB } from "@/lib/gallery-model";
import Photo from "./Photo";
import ProjectDialog from "./ProjectDialog";
import styles from "./Gallery.module.css";

/** The photographs are laid out three times in a row, so the strip can loop without an end. */
const COPIES = 3;
/** Time between automatic slides, and how long the eased glide to the next card takes. */
const AUTOPLAY_INTERVAL = 2000;
const SLIDE_DURATION = 850;
const RELEASE_DURATION = 650;
/** How long the strip must sit still before it is moved back into its middle copy. */
const SETTLE_DELAY = 140;

/** Wall-clock reading for event handlers and timers (never used while rendering). */
const timestamp = () => performance.now();

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Layout numbers of the strip. Cards are centred in the viewport when they snap, so card `i` is
 * centred at `scrollLeft = i * step + inset`.
 */
type Geometry = { step: number; inset: number; view: number };

function readGeometry(track: HTMLElement): Geometry | null {
  const card = track.querySelector<HTMLElement>("[data-card]");
  if (!card) return null;
  // Computed (fractional) sizes: offsetWidth would round, and getBoundingClientRect is affected by
  // the scale each card gets from its scroll-driven animation.
  const width = parseFloat(getComputedStyle(card).width);
  const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
  const view = track.clientWidth;
  return { step: width + gap, inset: (width - view) / 2, view };
}

const centerOn = (g: Geometry, index: number) => index * g.step + g.inset;
const nearestIndex = (g: Geometry, left: number) => Math.round((left - g.inset) / g.step);

/** Follows the visitor's "reduce motion" setting (false while rendering on the server). */
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const getReducedMotion = () => window.matchMedia(REDUCED_MOTION).matches;

type GalleryProps = {
  /** The tabs after "All", in order: only categories that have a project (see lib/gallery.ts). */
  categories: string[];
  /** Every project, in the order of the dashboard. */
  items: GalleryItem[];
};

export default function Gallery({ categories, items: everything }: GalleryProps) {
  const [chosen, setChosen] = useState(ALL_TAB);
  // If the studio removes or empties the category a visitor has open, the gallery falls back to "All".
  const category = categories.includes(chosen) ? chosen : ALL_TAB;
  // With one category, "All" and that category would show the same thing, so there are no tabs.
  const tabs = [ALL_TAB, ...categories];
  const showTabs = categories.length > 1;
  // How many times the filtered photographs are repeated inside one copy, so that a copy is always
  // wider than the screen (a category with only two photographs still fills the strip).
  const [repeat, setRepeat] = useState(1);
  const [dragging, setDragging] = useState(false);
  // The project whose dialog is open.
  const [openProject, setOpenProject] = useState<GalleryItem | null>(null);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);

  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number; active: boolean } | null>(null);
  const moved = useRef(false);
  // Smooth-slide bookkeeping.
  const glide = useRef({ raf: 0, active: false, target: 0, settleTimer: 0 });
  // Which card of one copy was last centred, so the position survives a resize.
  const rest = useRef(0);
  // Reasons autoplay may be holding still.
  const hovering = useRef(false);
  const keyboardFocus = useRef(false);
  const touching = useRef(false);
  const modalOpen = useRef(false);
  const onScreen = useRef(true);
  const lastInteraction = useRef(0);

  const items = useMemo(
    () => (category === ALL_TAB ? everything : everything.filter((item) => item.category === category)),
    [category, everything],
  );

  /** Stops any glide in progress (the visitor took over) and gives scroll-snapping back. */
  const stopGlide = () => {
    cancelAnimationFrame(glide.current.raf);
    if (glide.current.active) {
      glide.current.active = false;
      if (trackRef.current) trackRef.current.style.scrollSnapType = "";
    }
  };

  /**
   * Keeps the strip inside its middle copy. Once the visitor has drifted into the first or last
   * copy, jump back by exactly one copy: every copy looks the same, so the jump cannot be seen.
   */
  const settle = () => {
    const track = trackRef.current;
    const g = track && readGeometry(track);
    if (!track || !g) return;
    const set = track.querySelectorAll("[data-card]").length / COPIES;
    const index = nearestIndex(g, track.scrollLeft);
    rest.current = ((index % set) + set) % set;
    if (index < set) track.scrollLeft += set * g.step;
    else if (index >= 2 * set) track.scrollLeft -= set * g.step;
  };

  const scheduleSettle = () => {
    window.clearTimeout(glide.current.settleTimer);
    glide.current.settleTimer = window.setTimeout(() => {
      if (glide.current.active || drag.current?.active || touching.current) return;
      settle();
    }, SETTLE_DELAY);
  };

  /**
   * Slides the track to `left` on a long ease-in-out curve. The browser's own smooth scrolling is
   * short and abrupt, so every programmatic slide (keys, clicks, autoplay, drag release) goes
   * through this instead. Snapping is switched off while it runs and restored at the end.
   */
  const glideTo = (left: number, duration: number, ease: (t: number) => number = easeInOutCubic) => {
    const track = trackRef.current;
    if (!track) return;
    const to = Math.max(0, Math.min(track.scrollWidth - track.clientWidth, left));
    const from = track.scrollLeft;
    glide.current.target = to;
    if (Math.abs(to - from) < 1 || reducedMotion) {
      stopGlide();
      track.scrollLeft = to;
      settle();
      return;
    }
    cancelAnimationFrame(glide.current.raf);
    glide.current.active = true;
    track.style.scrollSnapType = "none";
    const startedAt = timestamp();
    const tick = (now: number) => {
      const t = Math.min(1, (now - startedAt) / duration);
      track.scrollLeft = from + (to - from) * ease(t);
      if (t < 1) {
        glide.current.raf = requestAnimationFrame(tick);
      } else {
        glide.current.active = false;
        track.style.scrollSnapType = "";
        track.scrollLeft = to;
        settle();
      }
    };
    glide.current.raf = requestAnimationFrame(tick);
  };

  /** Card index the strip is at, or is gliding towards. */
  const currentIndex = (track: HTMLElement, g: Geometry) =>
    nearestIndex(g, glide.current.active ? glide.current.target : track.scrollLeft);

  const slide = (direction: 1 | -1) => {
    const track = trackRef.current;
    const g = track && readGeometry(track);
    if (!track || !g) return;
    lastInteraction.current = timestamp();
    glideTo(centerOn(g, currentIndex(track, g) + direction), SLIDE_DURATION);
  };

  const slideTo = (index: number) => {
    const track = trackRef.current;
    const g = track && readGeometry(track);
    if (!track || !g) return;
    lastInteraction.current = timestamp();
    glideTo(centerOn(g, index), SLIDE_DURATION);
  };

  /** One autoplay beat: glide to the next card (the strip loops, so it never rewinds). */
  const advance = () => {
    const track = trackRef.current;
    if (!track || document.hidden || !onScreen.current || glide.current.active || modalOpen.current) return;
    if (hovering.current || keyboardFocus.current || touching.current || drag.current?.active) return;
    if (timestamp() - lastInteraction.current < AUTOPLAY_INTERVAL - 200) return;
    const g = readGeometry(track);
    if (g) glideTo(centerOn(g, currentIndex(track, g) + 1), SLIDE_DURATION);
  };
  const onAutoplayTick = useEffectEvent(advance);

  /** Repeats the photographs inside a copy until a copy is wider than the screen plus two cards. */
  const fitRepeat = useEffectEvent(() => {
    const track = trackRef.current;
    const g = track && readGeometry(track);
    if (!g) return;
    const next = Math.max(1, Math.ceil((g.view + 2 * g.step) / (items.length * g.step)));
    setRepeat((current) => (current === next ? current : next));
  });

  /** Puts the strip back on the card it was resting on, inside the middle copy. */
  const placeAtRest = useEffectEvent(() => {
    const track = trackRef.current;
    const g = track && readGeometry(track);
    if (!track || !g) return;
    const set = track.querySelectorAll("[data-card]").length / COPIES;
    stopGlide();
    track.scrollLeft = centerOn(g, set + (rest.current % set));
  });

  // A new category or a new repeat count changes the cards: measure, then centre before painting.
  useLayoutEffect(() => {
    fitRepeat();
    placeAtRest();
  }, [items, repeat]);

  // Re-measure whenever the strip changes width (window resize, rotation).
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const glideState = glide.current;
    let width = track.clientWidth;
    const observer = new ResizeObserver(() => {
      fitRepeat();
      if (track.clientWidth !== width) {
        width = track.clientWidth;
        placeAtRest();
      }
    });
    observer.observe(track);
    return () => {
      observer.disconnect();
      window.clearTimeout(glideState.settleTimer);
      cancelAnimationFrame(glideState.raf);
    };
  }, []);

  // Autoplay: runs unless the visitor prefers reduced motion.
  useEffect(() => {
    if (reducedMotion) return;
    const timer = window.setInterval(() => onAutoplayTick(), AUTOPLAY_INTERVAL);
    return () => window.clearInterval(timer);
  }, [reducedMotion]);

  // Autoplay only moves while the gallery is on screen.
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        onScreen.current = entry.isIntersecting;
      },
      { threshold: 0.3 },
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const showProject = (item: GalleryItem) => {
    modalOpen.current = true;
    setOpenProject(item);
  };

  const closeProject = () => {
    modalOpen.current = false;
    setOpenProject(null);
  };

  const chooseCategory = (name: string) => {
    stopGlide();
    lastInteraction.current = timestamp();
    rest.current = 0;
    setChosen(name);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (items.length === 0) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      slide(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      slide(-1);
    } else if ((event.key === "Enter" || event.key === " ") && event.target === event.currentTarget) {
      // Focus is on the strip itself: open the photograph in the middle.
      const track = trackRef.current;
      const g = track && readGeometry(track);
      if (!track || !g) return;
      event.preventDefault();
      const position = ((currentIndex(track, g) % items.length) + items.length) % items.length;
      showProject(items[position]);
    }
  };

  // The visitor taking over (touch, wheel or mouse) cancels a glide in progress.
  const takeOver = () => {
    lastInteraction.current = timestamp();
    stopGlide();
  };

  // Mouse drag-to-scroll. Touch and trackpads already scroll natively.
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    takeOver();
    if (event.pointerType !== "mouse" || event.button !== 0 || !trackRef.current) return;
    drag.current = { x: event.clientX, left: trackRef.current.scrollLeft, active: false };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    const state = drag.current;
    if (!track || !state) return;
    const dx = event.clientX - state.x;
    if (!state.active) {
      if (Math.abs(dx) < 5) return;
      state.active = true;
      moved.current = true;
      track.setPointerCapture(event.pointerId);
      setDragging(true);
    }
    track.scrollLeft = state.left - dx;
  };

  const endDrag = () => {
    const track = trackRef.current;
    const state = drag.current;
    drag.current = null;
    if (!track || !state?.active) return;
    // A drag must not also count as a click on the card under the pointer.
    window.setTimeout(() => {
      moved.current = false;
    }, 0);
    lastInteraction.current = timestamp();
    setDragging(false);
    const g = readGeometry(track);
    if (g) glideTo(centerOn(g, nearestIndex(g, track.scrollLeft)), RELEASE_DURATION, easeOutCubic);
  };

  const onTouchEnd = () => {
    touching.current = false;
    scheduleSettle();
  };

  // Every copy of the photographs, one after the other. A copy is `repeat` blocks of the filtered
  // list; only the first block of the middle copy is exposed to assistive technology.
  const cards = Array.from({ length: COPIES * repeat }, (_, block) => block).flatMap((block) =>
    items.map((item, position) => {
      const index = block * items.length + position;
      const original = block === repeat;
      return (
        <article
          key={`${block}-${item.number}`}
          className={styles.card}
          data-card
          data-index={index}
          aria-hidden={original ? undefined : true}
        >
          <div className={styles.photo} role="img" aria-label={item.alt}>
            <Photo src={item.src} alt={item.alt} sizes="(max-width: 720px) 72vw, 380px" />
          </div>
          <div className={styles.shade} aria-hidden="true" />
          <span className={`mono ${styles.chip} ${styles.category}`}>{item.category}</span>
          <span className={`mono ${styles.chip} ${styles.number}`}>{item.number}</span>
          <div className={styles.caption}>
            <h3 className={styles.name}>{item.title}</h3>
            <span className={`mono ${styles.view}`} aria-hidden="true">
              View project
            </span>
          </div>
          {/* Covers the whole card. Only the real (not repeated) cards can be tabbed to. */}
          <button
            type="button"
            className={styles.open}
            aria-label={`View project: ${item.title}, ${item.images.length} photographs`}
            tabIndex={original ? 0 : -1}
            onClick={() => {
              if (!moved.current) showProject(item);
            }}
            onFocus={(event) => {
              // Tabbing to a card brings it to the middle of the strip.
              if (original && event.currentTarget.matches(":focus-visible")) slideTo(index);
            }}
          />
        </article>
      );
    }),
  );

  return (
    <section
      id="gallery"
      ref={sectionRef}
      className={styles.section}
      // The gallery holds still while a mouse is over it, and carries on as soon as the mouse leaves.
      // Only a real mouse counts: a touch screen fakes mouse events on a tap and never sends the
      // "leave", which would leave the gallery stuck.
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") hovering.current = true;
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") hovering.current = false;
      }}
      onFocus={(event) => {
        // Only keyboard focus holds autoplay still (a mouse click on a tab shouldn't).
        if (event.target.matches(":focus-visible")) keyboardFocus.current = true;
      }}
      onBlur={() => {
        keyboardFocus.current = false;
      }}
    >
      <div className={`container ${styles.header}`}>
        <div className={styles.heading}>
          <p className="mono eyebrow">CURATED GALLERY</p>
          <h2 className={styles.title}>Selected Photographs</h2>
        </div>

        {showTabs && (
          <div className={styles.tabs} role="tablist" aria-label="Gallery categories">
            {tabs.map((name, index) => (
              <button
                key={name}
                type="button"
                role="tab"
                // By position: a category name can hold spaces, which an id reference cannot.
                id={`gallery-tab-${index}`}
                aria-selected={category === name}
                aria-controls="gallery-panel"
                className={`mono ${styles.tab} ${category === name ? styles.tabActive : ""}`}
                onClick={() => chooseCategory(name)}
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>

      {everything.length === 0 && (
        <p className={`container ${styles.empty}`}>New projects are on their way. Please check back soon.</p>
      )}

      {/* The strip runs from the left edge of the page to the right edge. The photograph in the
          middle is in focus, and its neighbours are cut off by the edges of the screen. */}
      <div
        ref={trackRef}
        id="gallery-panel"
        role={showTabs ? "tabpanel" : "region"}
        aria-labelledby={showTabs ? `gallery-tab-${tabs.indexOf(category)}` : undefined}
        aria-label={showTabs ? undefined : "Selected photographs"}
        aria-roledescription="carousel"
        tabIndex={items.length > 0 ? 0 : -1}
        className={`${styles.track} ${dragging ? styles.dragging : ""}`}
        onScroll={scheduleSettle}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onWheel={takeOver}
        onTouchStart={() => {
          touching.current = true;
          takeOver();
        }}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        onDragStart={(event) => event.preventDefault()}
      >
        {cards}
      </div>

      <ProjectDialog project={openProject} onClose={closeProject} />
    </section>
  );
}

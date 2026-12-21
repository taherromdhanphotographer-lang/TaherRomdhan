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
import { fill, plural } from "@/lib/i18n/format";
import { useI18n } from "./I18nProvider";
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
  const { locale, dir, t } = useI18n();
  const text = t.gallery;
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
  // Where the sliding thumb of the tab bar sits (measured from the chosen tab), once it is known.
  const [thumb, setThumb] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  // The project whose dialog is open.
  const [openProject, setOpenProject] = useState<GalleryItem | null>(null);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);

  const sectionRef = useRef<HTMLElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number; active: boolean } | null>(null);
  const moved = useRef(false);
  // Smooth-slide bookkeeping.
  const glide = useRef({ raf: 0, active: false, target: 0, settleTimer: 0 });
  // Which card of one copy was last centred, so the position survives a resize.
  const rest = useRef(0);
  // Reasons autoplay may be holding still. `hovering` is true only while a mouse is over a project.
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

  // How many projects each tab holds, shown on the tab ("All" holds everything).
  const counts = useMemo(() => {
    const byCategory = new Map<string, number>();
    for (const item of everything) byCategory.set(item.category, (byCategory.get(item.category) ?? 0) + 1);
    return (name: string) => (name === ALL_TAB ? everything.length : (byCategory.get(name) ?? 0));
  }, [everything]);

  /** Puts the sliding thumb behind the chosen tab. */
  const measureThumb = useEffectEvent(() => {
    const bar = tabsRef.current;
    const tab = bar?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!tab) {
      setThumb(null);
      return;
    }
    const next = { x: tab.offsetLeft, y: tab.offsetTop, w: tab.offsetWidth, h: tab.offsetHeight };
    setThumb((current) =>
      current && current.x === next.x && current.y === next.y && current.w === next.w && current.h === next.h
        ? current
        : next,
    );
  });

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

  // The thumb follows the chosen tab, and the tab bar when it changes size (window resize, fonts).
  useLayoutEffect(() => {
    measureThumb();
  }, [category, showTabs, tabs.length]);

  useEffect(() => {
    const bar = tabsRef.current;
    if (!bar) return;
    const observer = new ResizeObserver(() => measureThumb());
    observer.observe(bar);
    return () => observer.disconnect();
  }, [showTabs]);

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
          dir={dir}
          data-card
          data-index={index}
          aria-hidden={original ? undefined : true}
          // The gallery holds still while a mouse is over a project, and carries on as soon as the
          // mouse leaves it (the title, the tabs and the gaps between projects don't count). Only a
          // real mouse counts: a touch screen fakes mouse events on a tap and never sends the
          // "leave", which would leave the gallery stuck.
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") hovering.current = true;
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") hovering.current = false;
          }}
        >
          <div className={styles.photo} role="img" aria-label={item.alt}>
            <Photo src={item.src} alt={item.alt} sizes="(max-width: 720px) 70vw, (max-width: 1024px) 36vw, 24vw" />
          </div>
          <div className={styles.shade} aria-hidden="true" />
          <span className={`mono keep-case ${styles.chip} ${styles.category}`}>{item.category}</span>
          <span className={`mono keep-case ${styles.chip} ${styles.number}`}>{item.number}</span>
          <div className={styles.caption}>
            <h3 className={styles.name}>{item.title}</h3>
            <span className={`mono ${styles.view}`} aria-hidden="true">
              {text.viewProject}
            </span>
          </div>
          {/* Covers the whole card. Only the real (not repeated) cards can be tabbed to. */}
          <button
            type="button"
            className={styles.open}
            aria-label={fill(plural(text.openProject, item.images.length, locale), { title: item.title })}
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
          <p className="mono eyebrow kicker">{text.eyebrow}</p>
          <h2 className={styles.title}>{text.title}</h2>
        </div>

        {showTabs && (
          <div
            ref={tabsRef}
            className={styles.tabs}
            role="tablist"
            aria-label={text.tabsLabel}
            data-thumb={thumb ? "" : undefined}
          >
            {/* The sand pill that glides from tab to tab. Until it is measured, the chosen tab paints
                its own background instead. */}
            {thumb && (
              <span
                className={styles.thumb}
                aria-hidden="true"
                style={{ width: thumb.w, height: thumb.h, transform: `translate(${thumb.x}px, ${thumb.y}px)` }}
              />
            )}
            {tabs.map((name, index) => (
              <button
                key={name}
                type="button"
                role="tab"
                // By position: a category name can hold spaces, which an id reference cannot.
                id={`gallery-tab-${index}`}
                aria-selected={category === name}
                aria-controls="gallery-panel"
                aria-label={fill(plural(text.tab, counts(name), locale), { name: name === ALL_TAB ? text.all : name })}
                className={`mono keep-case ${styles.tab} ${category === name ? styles.tabActive : ""}`}
                onClick={() => chooseCategory(name)}
              >
                <span className={styles.tabName}>{name === ALL_TAB ? text.all : name}</span>
                <span className={styles.count} aria-hidden="true">
                  {counts(name)}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {everything.length === 0 && (
        <p className={`container ${styles.empty}`}>{text.empty}</p>
      )}

      {/* The strip runs from the left edge of the page to the right edge. The photograph in the
          middle is in focus, and its neighbours are cut off by the edges of the screen. */}
      <div
        ref={trackRef}
        id="gallery-panel"
        role={showTabs ? "tabpanel" : "region"}
        aria-labelledby={showTabs ? `gallery-tab-${tabs.indexOf(category)}` : undefined}
        aria-label={showTabs ? undefined : text.regionLabel}
        aria-roledescription="carousel"
        // The strip is measured and scrolled with left-to-right maths (scrollLeft, offsets), so it stays left to
        // right in every language. The cards inside it read in the page's direction (see `dir` on the card).
        dir="ltr"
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

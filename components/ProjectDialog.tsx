"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type AnimationEvent as ReactAnimationEvent,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type TouchEvent,
} from "react";
import type { GalleryItem } from "@/lib/content";
import { fill, plural } from "@/lib/i18n/format";
import { useI18n } from "./I18nProvider";
import Photo from "./Photo";
import styles from "./ProjectDialog.module.css";

type ProjectDialogProps = {
  /** The project to show, or null while the dialog is closed. */
  project: GalleryItem | null;
  onClose: () => void;
};

/** How long one page takes to turn. It is handed to the CSS as --flip, so the two stay in step. */
const FLIP_MS = 1100;

/** Two pages side by side from here up; below it the book shows one page at a time. */
const TWO_PAGES = "(min-width: 861px)";
const subscribeLayout = (onChange: () => void) => {
  const query = window.matchMedia(TWO_PAGES);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const isTwoPages = () => window.matchMedia(TWO_PAGES).matches;

function Icon({ path }: { path: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} />
    </svg>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

type PageProps = {
  /** Which hand the page is on: the spine is on its right (left) or on its left (right). */
  side: "left" | "right";
  project: GalleryItem;
  /** Which photograph is on the page. Past the last one, the page is the closing page. */
  index: number;
  /** A copy that only exists for the turn: hidden from assistive technology. */
  decorative?: boolean;
  /** Shading while a leaf turns over it: it comes out from under the leaf, or goes under it. */
  shade?: "reveal" | "cover";
};

/**
 * One page of the book: paper, a running head along the top, a photograph mounted like a print,
 * and the page number in the foot margin.
 */
function Page({ side, project, index, decorative, shade }: PageProps) {
  const { locale, dir, t } = useI18n();
  const book = t.gallery.book;
  const image = project.images[index];
  return (
    <div
      className={`${styles.page} ${side === "left" ? styles.pageLeft : styles.pageRight}`}
      // The book itself is drawn left to right (its spine, its turning leaf); the words on the pages are not.
      dir={dir}
      data-shade={shade}
      aria-hidden={decorative ? true : undefined}
    >
      <p className={`mono ${styles.runningHead}`} aria-hidden="true">
        {side === "left" ? fill(book.runningHead, { name: t.brand.name, number: project.number }) : project.title}
      </p>

      {image ? (
        <>
          <div className={styles.print}>
            <Photo src={image.src} alt={decorative ? "" : image.alt} sizes="(max-width: 860px) 90vw, 540px" />
          </div>
          <p className={`mono ${styles.folio}`} aria-hidden="true">
            {pad(index + 1)}
          </p>
        </>
      ) : (
        <div className={`${styles.print} ${styles.closing}`} aria-hidden="true">
          <span className={styles.fin}>{book.fin}</span>
          <span className={styles.rule} />
          <span className="mono">{fill(plural(book.closing, project.images.length, locale), { category: project.category })}</span>
        </div>
      )}
    </div>
  );
}

/**
 * Modal viewer for one gallery project, built as an open book. Every page holds a photograph, two
 * to a spread, and turning a page works like a real book: the right-hand page lifts, swings over
 * the spine and lands on the left with the next photograph on its back, uncovering the next
 * right-hand page. Going back turns it the other way. Arrows, arrow keys and swipes turn pages;
 * on a narrow screen the book shows one page at a time and the page turns the same way.
 * Built on the native <dialog> element, so the browser provides the focus trap, the Esc key and
 * the inert page behind it.
 */
export default function ProjectDialog({ project, onClose }: ProjectDialogProps) {
  const { t } = useI18n();
  const book = t.gallery.book;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const swipeStart = useRef<number | null>(null);
  const twoPages = useSyncExternalStore(subscribeLayout, isTwoPages, () => true);
  // Keep showing the last project while the dialog closes, and start each opening on the first page.
  const [shown, setShown] = useState<GalleryItem | null>(project);
  const [previous, setPrevious] = useState<GalleryItem | null>(project);
  const [current, setCurrent] = useState(0);
  // The turn in progress, as the spread it started on and the one it ends on.
  const [flip, setFlip] = useState<{ from: number; to: number } | null>(null);

  if (project !== previous) {
    setPrevious(project);
    if (project) {
      setShown(project);
      setCurrent(0);
      setFlip(null);
    }
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (project && !dialog.open) dialog.showModal();
    else if (!project && dialog.open) dialog.close();
  }, [project]);

  // The turn clears itself when the leaf's animation ends (see onTurnEnd); this is the backstop.
  useEffect(() => {
    if (!flip) return;
    const timer = window.setTimeout(() => setFlip(null), FLIP_MS + 300);
    return () => window.clearTimeout(timer);
  }, [flip]);

  const count = shown?.images.length ?? 0;

  // A spread is named by its first photograph: even numbers on two pages, any number on one.
  const spreadOf = (index: number) => (twoPages ? index - (index % 2) : index);
  const step = twoPages ? 2 : 1;
  const at = spreadOf(current);
  const last = Math.max(0, spreadOf(count - 1));

  const turnTo = (to: number) => {
    if (flip || to === at || to < 0 || to > last) return;
    // With reduced motion the page simply changes, with no leaf to turn.
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setFlip({ from: at, to });
    setCurrent(to);
  };
  const go = (direction: 1 | -1) => turnTo(at + direction * step);

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      go(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(-1);
    }
  };

  // A click on the dark area outside the book lands on the <dialog> itself, so close then.
  const onBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) onClose();
  };

  const onTouchStart = (event: TouchEvent) => {
    swipeStart.current = event.touches[0].clientX;
  };

  const onTouchEnd = (event: TouchEvent) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (start === null) return;
    const dx = event.changedTouches[0].clientX - start;
    if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
  };

  // The leaf's own animation ending (not one of its faces' shading animations bubbling up).
  const onTurnEnd = (event: ReactAnimationEvent) => {
    if (event.target === event.currentTarget) setFlip(null);
  };

  /**
   * What is on the book. Resting, the left page holds photograph `at` and the right page `at + 1`.
   * During a turn the leaf is the page that moves: going forward it is the right-hand page, with
   * the next left-hand photograph on its back; going back it is the left-hand page, with the
   * previous right-hand photograph on its front. The pages under it are the ones it leaves and the
   * ones it uncovers. On one page at a time there is no left page, and no back to the leaf.
   */
  const forward = flip ? flip.to > flip.from : true;
  let left = at;
  let right = twoPages ? at + 1 : at;
  let leaf: { front: number; back: number | null } | null = null;
  if (flip) {
    if (forward) {
      left = flip.from;
      right = twoPages ? flip.to + 1 : flip.to;
      leaf = { front: twoPages ? flip.from + 1 : flip.from, back: twoPages ? flip.to : null };
    } else {
      left = flip.to;
      right = twoPages ? flip.from + 1 : flip.from;
      leaf = { front: twoPages ? flip.to + 1 : flip.to, back: twoPages ? flip.from : null };
    }
  }

  const shownFrom = at + 1;
  const shownTo = Math.min(count, twoPages ? at + 2 : at + 1);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="project-title"
      onClose={onClose}
      onClick={onBackdropClick}
      onKeyDown={onKeyDown}
    >
      {shown && (
        <div className={styles.frame}>
          {/* First in the DOM so it is the first thing keyboard focus lands on. */}
          <button type="button" className={styles.close} aria-label={book.close} onClick={onClose}>
            <Icon path="M6 6l12 12M18 6 6 18" />
          </button>

          <h2 id="project-title" className="sr-only">
            {shown.title}
          </h2>
          <p className="sr-only" aria-live="polite">
            {shownFrom === shownTo
              ? fill(book.oneSpread, { a: shownFrom, n: count })
              : fill(book.twoSpread, { a: shownFrom, b: shownTo, n: count })}
          </p>

          <div
            className={styles.book}
            dir="ltr"
            style={{ "--flip": `${FLIP_MS}ms` } as CSSProperties}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          >
            {twoPages && (
              <div className={styles.slotLeft}>
                <Page
                  side="left"
                  project={shown}
                  index={left}
                  shade={flip ? (forward ? "cover" : "reveal") : undefined}
                />
              </div>
            )}

            <div className={styles.slotRight}>
              <Page
                side="right"
                project={shown}
                index={right}
                shade={flip ? (forward ? "reveal" : "cover") : undefined}
              />
            </div>

            {flip && leaf && (
              <div
                className={styles.leaf}
                data-dir={forward ? "1" : "-1"}
                data-single={twoPages ? undefined : ""}
                onAnimationEnd={onTurnEnd}
                aria-hidden="true"
              >
                <div className={`${styles.face} ${styles.front}`}>
                  <Page side="right" project={shown} index={leaf.front} decorative />
                </div>
                {leaf.back !== null && (
                  <div className={`${styles.face} ${styles.back}`}>
                    <Page side="left" project={shown} index={leaf.back} decorative />
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              className={`${styles.nav} ${styles.prev}`}
              aria-label={book.previous}
              disabled={at <= 0}
              onClick={() => go(-1)}
            >
              <Icon path="M19 12H5m6-6-6 6 6 6" />
            </button>
            <button
              type="button"
              className={`${styles.nav} ${styles.next}`}
              aria-label={book.next}
              disabled={at >= last}
              onClick={() => go(1)}
            >
              <Icon path="M5 12h14m-6-6 6 6-6 6" />
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}

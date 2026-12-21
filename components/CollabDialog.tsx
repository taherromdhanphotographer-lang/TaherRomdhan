"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type TouchEvent } from "react";
import type { Collaboration } from "@/lib/content";
import { fill } from "@/lib/i18n/format";
import { useI18n } from "./I18nProvider";
import Photo from "./Photo";
import styles from "./CollabDialog.module.css";

type CollabDialogProps = {
  /** The collaboration to show, or null while the dialog is closed. */
  collab: Collaboration | null;
  onClose: () => void;
  /** The visitor wants to make something like this one. */
  onCollaborate: (collab: Collaboration) => void;
};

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

/**
 * Modal viewer for one collaboration: its photographs on the left (arrows, swipe, thumbnails), and on
 * the right just the two names, the date and a short description. Built on the native <dialog> element, so the browser provides the focus trap,
 * the Esc key and the inert page behind it, exactly like the gallery's project dialog.
 */
export default function CollabDialog({ collab, onClose, onCollaborate }: CollabDialogProps) {
  const { dir, t } = useI18n();
  const text = t.collab.dialog;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const swipeStart = useRef<number | null>(null);
  // Keep showing the last collaboration while the dialog fades out, and start each opening on the first image.
  const [shown, setShown] = useState<Collaboration | null>(collab);
  const [previous, setPrevious] = useState<Collaboration | null>(collab);
  const [active, setActive] = useState(0);

  if (collab !== previous) {
    setPrevious(collab);
    if (collab) {
      setShown(collab);
      setActive(0);
    }
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (collab && !dialog.open) dialog.showModal();
    else if (!collab && dialog.open) dialog.close();
  }, [collab]);

  // The photographs, then the films: one run of slides, numbered together.
  const photoCount = shown?.images.length ?? 0;
  const films = shown?.videos ?? [];
  const count = photoCount + films.length;
  const showingFilm = active >= photoCount;
  const go = (delta: number) => setActive((index) => (index + delta + count) % count);

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    // On a film's own controls the arrow keys skip through the film.
    if (count < 2 || (event.target as HTMLElement).tagName === "VIDEO") return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      go(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(-1);
    }
  };

  // A click on the dark area outside the frame lands on the <dialog> itself, so close then.
  const onBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) onClose();
  };

  const onTouchStart = (event: TouchEvent) => {
    // A finger on a film is for its controls (skipping through it), not for turning the page.
    swipeStart.current = (event.target as HTMLElement).closest("video") ? null : event.touches[0].clientX;
  };

  const onTouchEnd = (event: TouchEvent) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (start === null || count < 2) return;
    const dx = event.changedTouches[0].clientX - start;
    if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
  };

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="collab-title"
      onClose={onClose}
      onClick={onBackdropClick}
      onKeyDown={onKeyDown}
    >
      {shown && (
        <div className={styles.frame}>
          {/* First in the DOM so it is the first thing keyboard focus lands on. */}
          <button type="button" className={styles.close} aria-label={text.close} onClick={onClose}>
            <Icon path="M6 6l12 12M18 6 6 18" />
          </button>

          <div className={styles.stage}>
            {/* The photographs slide left and right (arrow keys, swipes) in every language, so the slides are laid out left to right. */}
            <div className={styles.slides} dir="ltr" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
              {shown.images.map((image, index) => (
                <div
                  key={image.src}
                  className={styles.slide}
                  data-active={index === active ? "" : undefined}
                  aria-hidden={index === active ? undefined : true}
                >
                  <Photo src={image.src} alt={image.alt} sizes="(max-width: 860px) 90vw, 540px" />
                </div>
              ))}

              {/* The films. Only the one on show is on the page, and only while the dialog is open, so a film
                  never plays on behind another slide or after the dialog is closed. */}
              {films.map((film, index) => {
                const slide = photoCount + index;
                return (
                  <div
                    key={film.src}
                    className={`${styles.slide} ${styles.filmSlide}`}
                    data-active={slide === active ? "" : undefined}
                    aria-hidden={slide === active ? undefined : true}
                  >
                    {slide === active && collab && (
                      // The cover is shown until the film is played. A film with no cover shows a frame of its own instead (the #t asks for one a moment in: a phone's browser paints nothing before play otherwise).
                      <video
                        className={styles.film}
                        src={film.poster ? film.src : `${film.src}#t=0.1`}
                        poster={film.poster}
                        aria-label={film.title}
                        controls
                        playsInline
                        preload="metadata"
                      />
                    )}
                  </div>
                );
              })}

              {count > 1 && (
                <>
                  <button
                    type="button"
                    className={`${styles.nav} ${styles.prev}`}
                    aria-label={text.previous}
                    onClick={() => go(-1)}
                  >
                    <Icon path="M19 12H5m6-6-6 6 6 6" />
                  </button>
                  <button
                    type="button"
                    className={`${styles.nav} ${styles.next}`}
                    aria-label={text.next}
                    onClick={() => go(1)}
                  >
                    <Icon path="M5 12h14m-6-6 6 6-6 6" />
                  </button>
                </>
              )}

              <p className={`mono ${styles.counter}`} data-film={showingFilm ? "" : undefined} aria-live="polite">
                <span className="sr-only">{showingFilm ? text.film : text.photograph}</span>
                {pad(active + 1)} / {pad(count)}
              </p>
            </div>
          </div>

          <div className={styles.info}>
            {/* Just what a visitor needs: who made it together, when, and a line about it. */}
            <div className={styles.scroll}>
              <h2 id="collab-title" className={styles.names}>
                <span className={styles.name}>{t.brand.name}</span>
                <span className={styles.name}>
                  <span className={styles.times} aria-hidden="true">
                    ×
                  </span>
                  <span className="sr-only">{text.with}</span> {shown.partner}
                </span>
              </h2>

              <p className={`mono ${styles.date}`}>
                <span className={styles.dateDot} aria-hidden="true" />
                <time dateTime={shown.year}>{shown.year}</time>
              </p>

              <p className={styles.summary}>{shown.summary}</p>
            </div>

            {count > 1 && (
              <ul className={styles.thumbs}>
                {shown.images.map((image, index) => (
                  <li key={image.src}>
                    <button
                      type="button"
                      className={styles.thumb}
                      data-active={index === active ? "" : undefined}
                      aria-label={fill(text.showPhoto, { i: index + 1, n: count })}
                      aria-current={index === active ? "true" : undefined}
                      onClick={() => setActive(index)}
                    >
                      <Photo src={image.src} alt="" sizes="120px" />
                    </button>
                  </li>
                ))}
                {films.map((film, index) => {
                  const slide = photoCount + index;
                  return (
                    <li key={film.src}>
                      <button
                        type="button"
                        className={`${styles.thumb} ${styles.filmThumb}`}
                        data-active={slide === active ? "" : undefined}
                        aria-label={fill(text.showFilm, { i: index + 1, n: films.length })}
                        aria-current={slide === active ? "true" : undefined}
                        onClick={() => setActive(slide)}
                      >
                        {film.poster ? (
                          <Photo src={film.poster} alt="" sizes="120px" />
                        ) : (
                          <video className={styles.filmFrame} src={`${film.src}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} aria-hidden="true" />
                        )}
                        <span className={styles.playMark}>
                          <Icon path="M8 5.5v13l11-6.5z" />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className={styles.foot}>
              <p className={styles.footText}>{text.prompt}</p>
              <button type="button" className={styles.cta} onClick={() => onCollaborate(shown)}>
                {text.cta}
                <Icon path={dir === "rtl" ? "M19 12H5m6-6-6 6 6 6" : "M5 12h14m-6-6 6 6-6 6"} />
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}

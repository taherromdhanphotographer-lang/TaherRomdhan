"use client";

import Image from "./MediaImage";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { MediaItem } from "@/lib/dashboard";
import { downloadHref } from "@/lib/media-keys";
import styles from "./WorkGallery.module.css";

type Kind = MediaItem["kind"];

/**
 * The client's gallery in two sections, Videos then Photos (a section with nothing in it is left
 * out). Every item has its own download button, and a click opens it in a full-size viewer that
 * steps through the items of that same section (arrow keys, the buttons, or a swipe on a touch screen).
 */
export default function WorkGallery({ items }: { items: MediaItem[] }) {
  const [viewing, setViewing] = useState<{ kind: Kind; index: number } | null>(null);
  // The file whose download button was just pressed: it says "Saving…" for a moment, so a press is never silent.
  const [saved, setSaved] = useState<string | null>(null);
  const savedTimer = useRef<number | undefined>(undefined);
  const swipeFrom = useRef<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  const videos = items.filter((item) => item.kind === "video");
  const photos = items.filter((item) => item.kind === "photo");
  const listOf = (kind: Kind) => (kind === "video" ? videos : photos);

  const list = viewing ? listOf(viewing.kind) : [];
  const current = viewing ? (list[viewing.index] ?? null) : null;

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (viewing !== null && !element.open) element.showModal();
    if (viewing === null && element.open) element.close();
  }, [viewing]);

  useEffect(() => () => window.clearTimeout(savedTimer.current), []);

  const markSaved = (src: string) => {
    setSaved(src);
    window.clearTimeout(savedTimer.current);
    savedTimer.current = window.setTimeout(() => setSaved(null), 2200);
  };

  const step = (by: number) =>
    setViewing((at) => (at === null ? at : { kind: at.kind, index: (at.index + by + listOf(at.kind).length) % listOf(at.kind).length }));

  // A video previews while the mouse is over it. (Touch has no hover: a tap opens it instead.)
  const preview = (event: PointerEvent<HTMLElement>, on: boolean) => {
    if (event.pointerType !== "mouse") return;
    const video = event.currentTarget.querySelector("video");
    if (!video) return;
    if (on) {
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) video.play().catch(() => undefined);
    } else {
      video.pause();
      video.currentTime = 0.1;
    }
  };

  const section = (kind: Kind, title: string, hint: string, entries: MediaItem[]) =>
    entries.length === 0 ? null : (
      <section className={styles.group} aria-labelledby={`gallery-${kind}`}>
        <div className={styles.groupHead}>
          <h2 id={`gallery-${kind}`} className={styles.groupTitle}>
            {title}
          </h2>
          <span className={`mono ${styles.groupCount}`}>{entries.length}</span>
        </div>
        <p className={styles.groupHint}>{hint}</p>

        <ul className={`${styles.grid} ${kind === "video" ? styles.wide : ""}`}>
          {entries.map((item, position) => (
            <li
              key={item.src}
              className={styles.item}
              style={{ "--i": position } as CSSProperties}
              onPointerEnter={(event) => preview(event, true)}
              onPointerLeave={(event) => preview(event, false)}
            >
              <button
                type="button"
                className={styles.thumb}
                onClick={() => setViewing({ kind, index: position })}
                aria-label={`Open ${kind} ${position + 1} of ${entries.length}`}
              >
                {item.kind === "photo" ? (
                  <Image
                    src={item.src}
                    alt={item.label}
                    fill
                    sizes="(max-width: 720px) 46vw, (max-width: 1100px) 30vw, 290px"
                    // The first row of the first section is on screen at once, so load it eagerly.
                    priority={position < 4 && videos.length === 0}
                    style={{ objectFit: "cover", objectPosition: "50% 35%" }}
                  />
                ) : (
                  <>
                    {/* The first frame is the thumbnail; "#t" asks for it without loading the whole file. */}
                    <video className={styles.clip} src={`${item.src}#t=0.1`} muted loop playsInline preload="metadata" aria-hidden="true" tabIndex={-1} />
                    <span className={styles.play} aria-hidden="true">
                      <PlayIcon size={22} />
                    </span>
                  </>
                )}
              </button>
              <a
                className={`mono ${styles.download}`}
                href={downloadHref(item.src, item.fileName)}
                download
                data-saved={saved === item.src ? "" : undefined}
                aria-label={`Download ${kind} ${position + 1}`}
                onClick={() => markSaved(item.src)}
              >
                {saved === item.src ? <CheckIcon size={16} /> : <DownloadIcon size={16} />}
                <span>{saved === item.src ? "Saving…" : "Download"}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <div className={styles.gallery}>
      {section("video", "Videos", "Tap a video to watch it, or save it with the button.", videos)}
      {section("photo", "Photos", "Tap a photo to see it full size, or save it with the button.", photos)}

      <dialog
        ref={dialog}
        className={styles.viewer}
        aria-label="Photo and video viewer"
        onClose={() => setViewing(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setViewing(null);
        }}
        onKeyDown={(event) => {
          // On a playing video the arrow keys seek; leave them to the player.
          if (event.target instanceof HTMLVideoElement) return;
          if (event.key === "ArrowRight") step(1);
          if (event.key === "ArrowLeft") step(-1);
        }}
      >
        {current && viewing && (
          <div className={styles.frame}>
            <div
              className={styles.stage}
              // A swipe on a touch screen goes to the next or the previous one (the player keeps its own gestures).
              onPointerDown={(event) => {
                swipeFrom.current = event.pointerType !== "mouse" && !(event.target instanceof HTMLVideoElement) ? event.clientX : null;
              }}
              onPointerUp={(event) => {
                const from = swipeFrom.current;
                swipeFrom.current = null;
                if (from === null) return;
                const moved = event.clientX - from;
                if (Math.abs(moved) > 50) step(moved < 0 ? 1 : -1);
              }}
              onPointerCancel={() => {
                swipeFrom.current = null;
              }}
            >
              {current.kind === "photo" ? (
                <Image
                  key={current.src}
                  src={current.src}
                  variant="preview"
                  alt={current.label}
                  fill
                  sizes="(max-width: 1100px) 100vw, 1100px"
                  quality={90}
                  className={styles.image}
                  style={{ objectFit: "contain" }}
                />
              ) : (
                <video key={current.src} className={styles.player} src={current.src} controls autoPlay playsInline aria-label={current.label} />
              )}
            </div>
            <div className={styles.bar}>
              <div className={styles.meta}>
                <p className={styles.project}>{current.project}</p>
                <p className={`mono ${styles.counter}`} aria-live="polite">
                  {current.kind === "video" ? "Video" : "Photo"} {viewing.index + 1} / {list.length}
                </p>
              </div>
              <div className={styles.controls}>
                <button type="button" className={styles.round} onClick={() => step(-1)} aria-label="Previous">
                  <ArrowIcon direction="left" />
                </button>
                <button type="button" className={styles.round} onClick={() => step(1)} aria-label="Next">
                  <ArrowIcon direction="right" />
                </button>
                <a className={`mono ${styles.save}`} href={downloadHref(current.src, current.fileName)} download data-saved={saved === current.src ? "" : undefined} onClick={() => markSaved(current.src)}>
                  {saved === current.src ? <CheckIcon size={16} /> : <DownloadIcon size={16} />}
                  {saved === current.src ? "Saving…" : "Download"}
                </a>
                <button type="button" className={styles.round} onClick={() => setViewing(null)} aria-label="Close viewer">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

function DownloadIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 20h14" />
    </svg>
  );
}

function CheckIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

function PlayIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.6-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6Z" />
    </svg>
  );
}

function ArrowIcon({ direction }: { direction: "left" | "right" }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={direction === "left" ? "M19 12H5m6-6-6 6 6 6" : "M5 12h14m-6-6 6 6-6 6"} />
    </svg>
  );
}

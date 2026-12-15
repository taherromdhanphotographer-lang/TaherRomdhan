"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { signOutAction } from "@/app/login/actions";
import { formatMonth } from "@/lib/availability";
import type { MediaItem } from "@/lib/dashboard";
import ClientPlayer from "./ClientPlayer";
import PhotoDrift from "./PhotoDrift";
import styles from "./ClientStage.module.css";

type Props = {
  /** The studio's name, as the logo. */
  brand: string;
  /** The client's first name. */
  firstName: string;
  /** All the client's photographs and videos. */
  items: MediaItem[];
};

type View = "browse" | "title" | "photos";

/** What is known about a video once its first bytes have loaded: its shape (so its frame is right before it is opened) and its length. */
type VideoFacts = { portrait: boolean; seconds: number; /** width ÷ height */ ratio: number };

/** A video, with its place in the list of the client's videos (which is what the player and the title page are given). */
type Entry = { item: MediaItem; index: number };

/** A row of videos under a heading. */
type Section = { id: string; title: string; entries: Entry[] };

/** 83 → "1:23". */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/**
 * The client area, laid out the way a streaming service lays out its titles, in the site's own look.
 * The pages show the videos only; the photographs pass by slowly in the background (PhotoDrift) and
 * have a page of their own, behind a "Watch photos" button.
 *  - "browse"  "What are we watching?", a square tile for each video, and a row for each shoot
 *  - "title"   the page of one video: its picture in a frame, its note, a Play button, and rows of other videos
 *  - "photos"  all the photographs, to open full size and to download
 * Play opens the full-screen player (ClientPlayer).
 */
export default function ClientStage({ brand, firstName, items }: Props) {
  const videos = items.filter((item) => item.kind === "video");
  const photos = items.filter((item) => item.kind === "photo");

  const [view, setView] = useState<View>("browse");
  const [titleAt, setTitleAt] = useState(0);
  const [playing, setPlaying] = useState<number | null>(null);
  const [photoAt, setPhotoAt] = useState<number | null>(null);
  const [facts, setFacts] = useState<Record<string, VideoFacts>>({});

  const headingRef = useRef<HTMLHeadingElement>(null);
  const heroVideo = useRef<HTMLVideoElement>(null);
  const moved = useRef(false);

  // A new screen starts at the top, and its heading takes the focus so a screen reader announces it.
  // (Not on the very first render: the intro screen is still up.)
  useEffect(() => {
    if (!moved.current) {
      moved.current = true;
      return;
    }
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [view, titleAt]);

  // The picture behind a title waits while the player is open, and carries on when it closes.
  useEffect(() => {
    const player = heroVideo.current;
    if (!player) return;
    if (playing !== null) player.pause();
    else if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) void player.play().catch(() => undefined);
  }, [playing]);

  const watch = (index: number) => {
    setTitleAt(index);
    setView("title");
  };

  // Both a tile and a title page report what they learn about their video.
  const noteFacts = (src: string, clip: HTMLVideoElement) => {
    if (!clip.videoWidth || !clip.videoHeight) return;
    const known: VideoFacts = { portrait: clip.videoHeight > clip.videoWidth, seconds: clip.duration, ratio: clip.videoWidth / clip.videoHeight };
    setFacts((all) => (all[src]?.ratio === known.ratio && all[src]?.seconds === known.seconds ? all : { ...all, [src]: known }));
  };

  const video = videos[titleAt];

  // The rows of videos. On a video's page: the rest of its shoot, then the other videos, newest first.
  // On the first page: a row for each shoot, when there is more than one.
  const entries: Entry[] = videos.map((item, index) => ({ item, index }));
  const newestFirst = (list: Entry[]) => [...list].sort((a, b) => b.item.shotOn.localeCompare(a.item.shotOn) || a.index - b.index);
  const titleSections: Section[] = video
    ? [
        { id: "from-shoot", title: "From this shoot", entries: entries.filter((entry) => entry.index !== titleAt && entry.item.project === video.project) },
        { id: "more-videos", title: "More videos", entries: newestFirst(entries.filter((entry) => entry.item.project !== video.project)) },
      ].filter((section) => section.entries.length > 0)
    : [];
  const shoots = [...new Set(videos.map((item) => item.project))];
  const browseSections: Section[] =
    shoots.length > 1 ? shoots.map((project, n) => ({ id: `shoot-${n}`, title: project, entries: entries.filter((entry) => entry.item.project === project) })) : [];

  const shown: View = view === "title" && !video ? "browse" : view;

  // A video's tile plays a few seconds while the mouse is over it. (Touch has no hover: a tap opens it.)
  const preview = (event: PointerEvent<HTMLElement>, on: boolean) => {
    if (event.pointerType !== "mouse") return;
    const clip = event.currentTarget.querySelector("video");
    if (!clip) return;
    if (on) {
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) clip.play().catch(() => undefined);
    } else {
      clip.pause();
      clip.currentTime = 0.1;
    }
  };

  const videoTile = (item: MediaItem, index: number, size: "profile" | "row", current?: boolean): ReactNode => (
    <li key={item.src} className={styles.profile} style={{ "--i": index } as CSSProperties} onPointerEnter={(event) => preview(event, true)} onPointerLeave={(event) => preview(event, false)}>
      <button type="button" className={styles.profileButton} data-size={size} aria-current={current ? "true" : undefined} onClick={() => watch(index)}>
        <span className={styles.avatar}>
          {/* The first picture is the tile; "#t" asks for it without loading the whole file. */}
          <video
            className={styles.avatarMedia}
            src={`${item.src}#t=0.1`}
            muted
            loop
            playsInline
            preload="metadata"
            aria-hidden="true"
            tabIndex={-1}
            onLoadedMetadata={(event) => noteFacts(item.src, event.currentTarget)}
          />
        </span>
        <span className={styles.profileName}>{item.label}</span>
        <span className={styles.visuallyHidden}>, video</span>
      </button>
    </li>
  );

  const topBar = (active: "home" | "photos") => (
    <header className={styles.bar}>
      <button type="button" className={styles.logo} onClick={() => setView("browse")} aria-label={`${brand}, home`}>
        {brand}
      </button>
      <nav className={styles.nav} aria-label="Your area">
        <button type="button" className={styles.navLink} aria-current={active === "home" ? "page" : undefined} onClick={() => setView("browse")}>
          Home
        </button>
        {photos.length > 0 && (
          <button type="button" className={styles.navLink} aria-current={active === "photos" ? "page" : undefined} onClick={() => setView("photos")}>
            Photos
          </button>
        )}
      </nav>
      <form action={signOutAction} className={styles.signOutForm}>
        <button type="submit" className={styles.signOut}>
          Sign out
        </button>
      </form>
    </header>
  );

  return (
    <div className={styles.stage}>
      {/* The photographs pass by behind the videos' pages; on their own page they are in front. */}
      {shown !== "photos" && <PhotoDrift photos={photos.map((photo) => photo.src)} paused={playing !== null || photoAt !== null} />}

      {/* ------------------------------------------------ Who's watching? */}
      {shown === "browse" && (
        <section className={styles.browse} aria-labelledby="stage-heading">
          <div className={styles.browseBar}>
            <span className={styles.logo}>{brand}</span>
          </div>

          <div className={styles.browseBody}>
            <div className={styles.browseHead}>
              <p className={`mono ${styles.eyebrow}`}>Your private gallery</p>
              <h1 id="stage-heading" ref={headingRef} tabIndex={-1} className={styles.browseTitle}>
                {items.length === 0 ? (
                  "Nothing to watch yet"
                ) : videos.length === 0 ? (
                  "No videos yet"
                ) : (
                  <>
                    What are we watching{firstName ? ", " : ""}
                    {firstName && <span className={styles.accent}>{firstName}</span>}?
                  </>
                )}
              </h1>
            </div>

            {videos.length === 0 ? (
              <p className={styles.emptyText}>
                {photos.length > 0 ? "Your videos will appear here as soon as they are ready. Your photos are already waiting." : "Your photos and videos will appear here as soon as they are ready."}
              </p>
            ) : (
              <ul className={styles.profiles}>{videos.map((item, index) => videoTile(item, index, "profile"))}</ul>
            )}

            <div className={styles.browseActions}>
              {photos.length > 0 && (
                <button type="button" className={styles.play} onClick={() => setView("photos")}>
                  <Icon path="M4 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6Zm0 11 5-5 4 4 3-3 4 4M9 9.5h.01" size={18} />
                  Watch photos
                  <span className={styles.playCount}>{photos.length}</span>
                </button>
              )}
              <form action={signOutAction}>
                <button type="submit" className={styles.manage}>
                  Sign out
                </button>
              </form>
            </div>
          </div>

          {browseSections.map((section) => (
            <VideoRow key={section.id} section={section} renderTile={(item, index) => videoTile(item, index, "row")} />
          ))}
        </section>
      )}

      {/* ---------------------------------------------- A video's page */}
      {shown === "title" && video && (
        <TitlePage
          key={video.src}
          video={video}
          sections={titleSections}
          facts={facts[video.src] ?? null}
          heroRef={heroVideo}
          headingRef={headingRef}
          topBar={topBar("home")}
          hasPhotos={photos.length > 0}
          renderTile={(item, index) => videoTile(item, index, "row")}
          onFacts={noteFacts}
          onPlay={() => setPlaying(titleAt)}
          onPhotos={() => setView("photos")}
        />
      )}

      {/* ----------------------------------------------------- Photos */}
      {shown === "photos" && (
        <section className={styles.photos} aria-labelledby="stage-heading">
          {topBar("photos")}
          <div className={styles.photosBody}>
            <div className={styles.photosHead}>
              <h1 id="stage-heading" ref={headingRef} tabIndex={-1} className={styles.photosTitle}>
                Photos
              </h1>
              <span className={`mono ${styles.count}`}>{photos.length}</span>
            </div>
            <ul className={styles.photoGrid}>
              {photos.map((photo, index) => (
                <li key={photo.src} className={styles.photoItem} style={{ "--i": index } as CSSProperties}>
                  <button type="button" className={styles.photoButton} onClick={() => setPhotoAt(index)} aria-label={`Open photo ${index + 1} of ${photos.length}`}>
                    <Image src={photo.src} alt={photo.label} fill sizes="(max-width: 720px) 46vw, (max-width: 1100px) 30vw, 260px" style={{ objectFit: "cover" }} priority={index < 6} />
                  </button>
                  <a className={styles.photoSave} href={photo.src} download aria-label={`Download photo ${index + 1}`}>
                    <Icon path="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 20h14" size={18} />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <ClientPlayer videos={videos} index={playing} onChange={setPlaying} onClose={() => setPlaying(null)} />
      <PhotoViewer photos={photos} index={photoAt} onChange={setPhotoAt} onClose={() => setPhotoAt(null)} />
    </div>
  );
}

/* ------------------------------------------------------------ A title page */

type TitlePageProps = {
  video: MediaItem;
  sections: Section[];
  facts: VideoFacts | null;
  heroRef: React.RefObject<HTMLVideoElement | null>;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  topBar: ReactNode;
  hasPhotos: boolean;
  renderTile: (item: MediaItem, index: number) => ReactNode;
  onFacts: (src: string, clip: HTMLVideoElement) => void;
  onPlay: () => void;
  onPhotos: () => void;
};

function TitlePage({ video, sections, facts, heroRef, headingRef, topBar, hasPhotos, renderTile, onFacts, onPlay, onPhotos }: TitlePageProps) {
  const synopsis = video.note.trim() || `Your video from “${video.project}”.`;

  return (
    <section className={styles.title} data-portrait={facts?.portrait ? "" : undefined} style={facts ? ({ "--ratio": facts.ratio } as CSSProperties) : undefined} aria-labelledby="stage-heading">
      {topBar}

      <div className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={`mono ${styles.kind}`}>
            <span className={styles.mark} aria-hidden="true" />
            Video
          </p>
          <h1 id="stage-heading" ref={headingRef} tabIndex={-1} className={styles.heroTitle}>
            {video.label}
          </h1>
          <p className={styles.meta}>
            <span>{formatMonth(video.shotOn)}</span>
            <span>{video.project}</span>
            {facts && Number.isFinite(facts.seconds) && <span>{clock(facts.seconds)}</span>}
          </p>
          <p className={styles.synopsis}>{synopsis}</p>
          <div className={styles.actions}>
            <button type="button" className={styles.play} onClick={onPlay}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
                <path d="M7 4.6v14.8a1 1 0 0 0 1.5.86l12-7.4a1 1 0 0 0 0-1.72l-12-7.4A1 1 0 0 0 7 4.6Z" />
              </svg>
              Play
            </button>
            <a className={styles.moreInfo} href={video.src} download>
              <Icon path="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 20h14" size={18} />
              Download
            </a>
          </div>
        </div>

        {/* The video itself plays, quietly, in its frame. */}
        <div className={styles.heroMedia}>
          <video
            ref={heroRef}
            className={styles.heroVideo}
            src={video.src}
            autoPlay
            muted
            loop
            playsInline
            aria-hidden="true"
            tabIndex={-1}
            onLoadedMetadata={(event) => {
              const clip = event.currentTarget;
              onFacts(video.src, clip);
              if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) clip.pause();
            }}
          />
        </div>
      </div>

      <nav className={styles.tabs} aria-label="Sections">
        <button type="button" className={styles.tab} aria-current="true">
          Overview
        </button>
        {sections.map((section) => (
          <button key={section.id} type="button" className={styles.tab} onClick={() => document.getElementById(section.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}>
            {section.title}
          </button>
        ))}
        {hasPhotos && (
          <button type="button" className={styles.tab} onClick={onPhotos}>
            Watch photos
          </button>
        )}
      </nav>

      {sections.map((section) => (
        <VideoRow key={section.id} section={section} renderTile={renderTile} />
      ))}
    </section>
  );
}

/** A heading and a row of video tiles. */
function VideoRow({ section, renderTile }: { section: Section; renderTile: (item: MediaItem, index: number) => ReactNode }) {
  return (
    <section id={section.id} className={styles.rowSection} aria-labelledby={`${section.id}-heading`}>
      <h2 id={`${section.id}-heading`} className={styles.rowTitle}>
        {section.title}
      </h2>
      <ul className={styles.row}>{section.entries.map(({ item, index }) => renderTile(item, index))}</ul>
    </section>
  );
}

/* ------------------------------------------------------------ Photo viewer */

type PhotoViewerProps = {
  photos: MediaItem[];
  /** Which photograph is open; null while the viewer is closed. */
  index: number | null;
  onChange: (index: number) => void;
  onClose: () => void;
};

/** One photograph full screen, on a warm black: arrows (or the arrow keys) go to the next, Esc closes. */
function PhotoViewer({ photos, index, onChange, onClose }: PhotoViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const photo = index === null ? null : (photos[index] ?? null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (photo && !element.open) element.showModal();
    if (!photo && element.open) element.close();
  }, [photo]);

  const step = (by: number) => {
    if (index !== null) onChange((index + by + photos.length) % photos.length);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key === "ArrowRight") step(1);
    if (event.key === "ArrowLeft") step(-1);
  };

  return (
    <dialog ref={dialog} className={styles.viewer} aria-label="Photo viewer" onClose={onClose} onKeyDown={onKeyDown}>
      {photo && index !== null && (
        <div className={styles.viewerFrame}>
          <Image key={photo.src} src={photo.src} alt={photo.label} fill sizes="100vw" quality={90} className={styles.viewerImage} style={{ objectFit: "contain" }} />
          <div className={styles.viewerTop}>
            <button type="button" className={styles.viewerButton} onClick={onClose} aria-label="Close">
              <Icon path="M6 6l12 12M18 6 6 18" size={24} />
            </button>
            <p className={`mono ${styles.viewerCount}`} aria-live="polite">
              {index + 1} / {photos.length}
            </p>
            <a className={styles.viewerButton} href={photo.src} download aria-label="Download this photo">
              <Icon path="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 20h14" size={22} />
            </a>
          </div>
          {photos.length > 1 && (
            <>
              <button type="button" className={`${styles.viewerButton} ${styles.viewerPrev}`} onClick={() => step(-1)} aria-label="Previous photo">
                <Icon path="m15 6-6 6 6 6" size={28} />
              </button>
              <button type="button" className={`${styles.viewerButton} ${styles.viewerNext}`} onClick={() => step(1)} aria-label="Next photo">
                <Icon path="m9 6 6 6-6 6" size={28} />
              </button>
            </>
          )}
        </div>
      )}
    </dialog>
  );
}

function Icon({ path, size = 24 }: { path: string; size?: number }): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={path} />
    </svg>
  );
}

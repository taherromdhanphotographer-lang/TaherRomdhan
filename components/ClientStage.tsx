"use client";

import Image from "./MediaImage";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { signOutAction } from "@/app/(site)/login/actions";
import { formatMonth } from "@/lib/availability";
import { groupPhotos, type MediaItem } from "@/lib/dashboard";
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

/** One screen of the client area: which page it is and, on a video's page, which video (its place in the list of videos). */
type Screen = { view: View; titleAt: number };

/** What is known about a video once its first bytes have loaded: its shape (so its frame is right before it is opened) and its length. */
type VideoFacts = { portrait: boolean; seconds: number; /** width ÷ height */ ratio: number };

/** 83 → "1:23". */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/**
 * The client area, laid out the way a streaming service lays out its titles, in the site's own look.
 * Three pages, each reached from the one before and left through the bar at the top (or the browser's own Back):
 *  - "browse"  the first page: a tile for every video the client has; "See photos" and "Sign out" sit at its top right
 *  - "title"   one video: its picture, its name, and the Play and Download buttons
 *  - "photos"  the photographs, by category, to open full size and to download (one by one, a category, or all of them)
 * Play opens the full-screen player (ClientPlayer). The photographs also pass by slowly in the
 * background of the first two pages (PhotoDrift).
 */
export default function ClientStage({ brand, firstName, items }: Props) {
  const videos = items.filter((item) => item.kind === "video");
  const photos = items.filter((item) => item.kind === "photo");

  const [view, setView] = useState<View>("browse");
  const [titleAt, setTitleAt] = useState(0);
  const [playing, setPlaying] = useState<number | null>(null);
  const [photoAt, setPhotoAt] = useState<number | null>(null);
  const [facts, setFacts] = useState<Record<string, VideoFacts>>({});
  // The category the photos page shows; "" is all of them.
  const [category, setCategory] = useState("");

  const headingRef = useRef<HTMLHeadingElement>(null);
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

  // Each screen is a step in the browser's history, so the browser's Back button (and a phone's back
  // gesture) returns to the screen before instead of leaving the client area.
  const go = (next: Screen) => {
    if (next.view === view && (next.view !== "title" || next.titleAt === titleAt)) return;
    setView(next.view);
    setTitleAt(next.titleAt);
    window.history.pushState({ clientScreen: next }, "");
  };

  useEffect(() => {
    const onBack = (event: PopStateEvent) => {
      const screen = (event.state as { clientScreen?: Screen } | null)?.clientScreen;
      setView(screen?.view ?? "browse");
      setTitleAt(screen?.titleAt ?? 0);
      // Whatever was open on top of the old screen closes with it.
      setPlaying(null);
      setPhotoAt(null);
    };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);

  // Both a tile and a video's page report what they learn about their video.
  const noteFacts = (src: string, clip: HTMLVideoElement) => {
    if (!clip.videoWidth || !clip.videoHeight) return;
    const known: VideoFacts = { portrait: clip.videoHeight > clip.videoWidth, seconds: clip.duration, ratio: clip.videoWidth / clip.videoHeight };
    setFacts((all) => (all[src]?.ratio === known.ratio && all[src]?.seconds === known.seconds ? all : { ...all, [src]: known }));
  };

  const video = videos[titleAt];
  const shown: View = view === "title" && !video ? "browse" : view;

  // The photographs by category, and the ones the photos page shows now, in the order it shows them (what the viewer steps through).
  const groups = groupPhotos(photos);
  const active = groups.some((group) => group.category === category) ? category : "";
  const visible = groups.filter((group) => !active || group.category === active);
  const shownPhotos = visible.flatMap((group) => group.photos);
  const home = () => go({ view: "browse", titleAt });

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

  const videoTile = (item: MediaItem, index: number): ReactNode => (
    <li key={item.src} className={styles.profile} style={{ "--i": index } as CSSProperties} onPointerEnter={(event) => preview(event, true)} onPointerLeave={(event) => preview(event, false)}>
      <button type="button" className={styles.profileButton} onClick={() => go({ view: "title", titleAt: index })}>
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
      <button type="button" className={styles.logo} onClick={home} aria-label={`${brand}, home`}>
        {brand}
      </button>
      <nav className={styles.nav} aria-label="Your area">
        <button type="button" className={styles.navLink} aria-current={active === "home" ? "page" : undefined} onClick={home}>
          Home
        </button>
        {photos.length > 0 && (
          <button type="button" className={styles.navLink} aria-current={active === "photos" ? "page" : undefined} onClick={() => go({ view: "photos", titleAt })}>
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
      {/* The photographs pass by behind the first two pages; on their own page they are in front. */}
      {shown !== "photos" && <PhotoDrift photos={photos.map((photo) => photo.src)} paused={playing !== null || photoAt !== null} />}

      {/* ------------------------------------------- First page: every video */}
      {shown === "browse" && (
        <section className={styles.browse} aria-labelledby="stage-heading">
          {/* Top right: the two things to do besides watching. */}
          <div className={styles.browseBar}>
            {photos.length > 0 && (
              <button type="button" className={styles.play} onClick={() => go({ view: "photos", titleAt })}>
                <Icon path="M4 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6Zm0 11 5-5 4 4 3-3 4 4M9 9.5h.01" size={18} />
                See photos
                <span className={styles.playCount}>{photos.length}</span>
              </button>
            )}
            <form action={signOutAction}>
              <button type="submit" className={styles.manage}>
                Sign out
              </button>
            </form>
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
              <ul className={styles.profiles}>{videos.map((item, index) => videoTile(item, index))}</ul>
            )}
          </div>
        </section>
      )}

      {/* ---------------------------------------------- One video's page */}
      {shown === "title" && video && (
        <TitlePage
          key={video.src}
          video={video}
          facts={facts[video.src] ?? null}
          headingRef={headingRef}
          topBar={topBar("home")}
          onFacts={noteFacts}
          onPlay={() => setPlaying(titleAt)}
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
              {/* Every photograph, in a zip with a folder for each category. */}
              <a className={`${styles.moreInfo} ${styles.photosAll}`} href="/client/download">
                <Icon path="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 20h14" size={18} />
                Download all
              </a>
            </div>

            {groups.length > 1 && (
              <div className={styles.categories} role="group" aria-label="Show photos of">
                <button type="button" className={styles.category} aria-pressed={active === ""} onClick={() => setCategory("")}>
                  All <span className={styles.categoryCount}>{photos.length}</span>
                </button>
                {groups.map((group) => (
                  <button key={group.category} type="button" className={styles.category} aria-pressed={active === group.category} onClick={() => setCategory(group.category)}>
                    {group.category} <span className={styles.categoryCount}>{group.photos.length}</span>
                  </button>
                ))}
              </div>
            )}

            {visible.map((group, groupIndex) => {
              // Where the category's first photograph is in the list the viewer steps through.
              const start = visible.slice(0, groupIndex).reduce((total, earlier) => total + earlier.photos.length, 0);
              return (
                <section key={group.category} className={styles.group} aria-labelledby={`category-${groupIndex}`}>
                  <div className={styles.groupHead}>
                    <h2 id={`category-${groupIndex}`} className={styles.groupTitle}>
                      {group.category}
                    </h2>
                    <span className={`mono ${styles.count}`}>{group.photos.length}</span>
                    {groups.length > 1 && (
                      <a className={styles.groupSave} href={`/client/download?category=${encodeURIComponent(group.category)}`}>
                        <Icon path="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 20h14" size={16} />
                        Download {group.category}
                      </a>
                    )}
                  </div>
                  <ul className={styles.photoGrid}>
                    {group.photos.map((photo, position) => {
                      const index = start + position;
                      return (
                        <li key={photo.src} className={styles.photoItem} style={{ "--i": position } as CSSProperties}>
                          <button type="button" className={styles.photoButton} onClick={() => setPhotoAt(index)} aria-label={`Open photo ${position + 1} of ${group.photos.length}, ${group.category}`}>
                            <Image src={photo.src} alt={photo.label} fill sizes="(max-width: 720px) 46vw, (max-width: 1100px) 30vw, 260px" style={{ objectFit: "cover" }} priority={index < 6} />
                          </button>
                          <a className={styles.photoSave} href={photo.src} download={photo.fileName} aria-label={`Download photo ${position + 1}, ${group.category}`}>
                            <Icon path="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 20h14" size={18} />
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </section>
      )}

      <ClientPlayer videos={videos} index={playing} onChange={setPlaying} onClose={() => setPlaying(null)} />
      <PhotoViewer photos={shownPhotos} index={photoAt} onChange={setPhotoAt} onClose={() => setPhotoAt(null)} />
    </div>
  );
}

/* ------------------------------------------------------------ A video's page */

type TitlePageProps = {
  video: MediaItem;
  facts: VideoFacts | null;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  topBar: ReactNode;
  onFacts: (src: string, clip: HTMLVideoElement) => void;
  onPlay: () => void;
};

/** One video: its name, and what to do with it: play it, or download it. Nothing else on the page. */
function TitlePage({ video, facts, headingRef, topBar, onFacts, onPlay }: TitlePageProps) {
  // The photographer's note about the session, when there is one.
  const note = video.note.trim();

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
          {note && <p className={styles.synopsis}>{note}</p>}
          <div className={styles.actions}>
            <button type="button" className={styles.play} onClick={onPlay}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
                <path d="M7 4.6v14.8a1 1 0 0 0 1.5.86l12-7.4a1 1 0 0 0 0-1.72l-12-7.4A1 1 0 0 0 7 4.6Z" />
              </svg>
              Play
            </button>
            <a className={styles.moreInfo} href={video.src} download={video.fileName}>
              <Icon path="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 20h14" size={18} />
              Download
            </a>
          </div>
        </div>

        {/* The video's first picture in its frame; pressing it plays the video (the file is only fetched, in full, when played). */}
        <button type="button" className={styles.heroMedia} onClick={onPlay} aria-label={`Play ${video.label}`}>
          <video
            className={styles.heroVideo}
            src={`${video.src}#t=0.1`}
            muted
            playsInline
            preload="metadata"
            aria-hidden="true"
            tabIndex={-1}
            onLoadedMetadata={(event) => onFacts(video.src, event.currentTarget)}
          />
          <span className={styles.heroPlay} aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" focusable="false">
              <path d="M7 4.6v14.8a1 1 0 0 0 1.5.86l12-7.4a1 1 0 0 0 0-1.72l-12-7.4A1 1 0 0 0 7 4.6Z" />
            </svg>
          </span>
        </button>
      </div>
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
          <Image key={photo.src} variant="preview" src={photo.src} alt={photo.label} fill sizes="100vw" quality={90} className={styles.viewerImage} style={{ objectFit: "contain" }} />
          <div className={styles.viewerTop}>
            <button type="button" className={styles.viewerButton} onClick={onClose} aria-label="Close">
              <Icon path="M6 6l12 12M18 6 6 18" size={24} />
            </button>
            <p className={`mono ${styles.viewerCount}`} aria-live="polite">
              {photo.category} · {index + 1} / {photos.length}
            </p>
            <a className={styles.viewerButton} href={photo.src} download={photo.fileName} aria-label="Download this photo">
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

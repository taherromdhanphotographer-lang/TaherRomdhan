"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import type { MediaItem } from "@/lib/dashboard";
import styles from "./ClientPlayer.module.css";

type Props = {
  videos: MediaItem[];
  /** Which video is playing; null while the player is closed. */
  index: number | null;
  onChange: (index: number) => void;
  onClose: () => void;
};

/** How far the skip buttons and the arrow keys jump, in seconds. */
const SKIP = 10;
/** How long the controls stay on screen once the pointer or the keys rest. */
const IDLE_MS = 2800;

/** 83 seconds → "1:23". */
function clock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = String(whole % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

/**
 * The full-screen video player: the site's warm black, with a sand progress bar. The
 * browser's own <dialog> gives it focus handling and the Esc key. When a video ends the next one
 * starts by itself.
 */
export default function ClientPlayer({ videos, index, onChange, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const current = index === null ? null : (videos[index] ?? null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (current && !element.open) element.showModal();
    if (!current && element.open) element.close();
  }, [current]);

  return (
    <dialog ref={dialog} className={styles.dialog} aria-label="Video player" onClose={onClose}>
      {current && index !== null && (
        // Keyed by the file, so each video starts from a clean state.
        <Surface key={current.src} video={current} hasNext={index + 1 < videos.length} onNext={() => onChange(index + 1)} onClose={onClose} />
      )}
    </dialog>
  );
}

function Surface({ video, hasNext, onNext, onClose }: { video: MediaItem; hasNext: boolean; onNext: () => void; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const media = useRef<HTMLVideoElement>(null);
  const idle = useRef<number | undefined>(undefined);
  const [paused, setPaused] = useState(false);
  const [now, setNow] = useState(0);
  const [total, setTotal] = useState(0);
  const [muted, setMuted] = useState(false);
  const [awake, setAwake] = useState(true);
  const [full, setFull] = useState(false);

  const sleepSoon = useCallback(() => {
    window.clearTimeout(idle.current);
    idle.current = window.setTimeout(() => setAwake(false), IDLE_MS);
  }, []);
  const wake = useCallback(() => {
    setAwake(true);
    sleepSoon();
  }, [sleepSoon]);

  useEffect(() => {
    sleepSoon();
    const onFullscreen = () => setFull(document.fullscreenElement !== null);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      window.clearTimeout(idle.current);
      document.removeEventListener("fullscreenchange", onFullscreen);
      // Closing the player must not leave the browser in full screen.
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, [sleepSoon]);

  const toggle = () => {
    const player = media.current;
    if (!player) return;
    if (player.paused) void player.play().catch(() => undefined);
    else player.pause();
  };

  const seek = (to: number) => {
    const player = media.current;
    if (!player) return;
    const end = Number.isFinite(player.duration) ? player.duration : to;
    player.currentTime = Math.min(Math.max(to, 0), end);
  };

  const toggleMute = () => {
    const player = media.current;
    if (!player) return;
    player.muted = !player.muted;
    setMuted(player.muted);
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void root.current?.closest("dialog")?.requestFullscreen().catch(() => undefined);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    wake();
    const target = event.target;
    // A focused button or slider keeps its own keys (space presses the button, arrows move the slider).
    const onControl = target instanceof HTMLButtonElement || target instanceof HTMLAnchorElement || target instanceof HTMLInputElement;
    if (event.key === " " && !onControl) {
      event.preventDefault();
      toggle();
    } else if (event.key === "k") {
      toggle();
    } else if (event.key === "ArrowRight" && !(target instanceof HTMLInputElement)) {
      seek((media.current?.currentTime ?? 0) + SKIP);
    } else if (event.key === "ArrowLeft" && !(target instanceof HTMLInputElement)) {
      seek((media.current?.currentTime ?? 0) - SKIP);
    } else if (event.key === "m") {
      toggleMute();
    } else if (event.key === "f") {
      toggleFullscreen();
    }
  };

  const progress = total > 0 ? Math.min(now / total, 1) * 100 : 0;

  return (
    <div
      ref={root}
      className={styles.root}
      data-awake={awake || paused ? "" : undefined}
      onPointerMove={wake}
      onPointerDown={wake}
      onKeyDown={onKeyDown}
    >
      <video
        ref={media}
        className={styles.video}
        src={video.src}
        autoPlay
        playsInline
        aria-label={video.label}
        onClick={toggle}
        onDoubleClick={toggleFullscreen}
        onPlay={() => setPaused(false)}
        onPause={() => setPaused(true)}
        onTimeUpdate={(event) => setNow(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => setTotal(event.currentTarget.duration)}
        onEnded={() => {
          if (hasNext) onNext();
        }}
      />

      <div className={styles.top}>
        <button type="button" className={styles.icon} onClick={onClose} aria-label="Back">
          <Icon path="M19 12H5m6-6-6 6 6 6" size={26} />
        </button>
        <p className={styles.title}>{video.label}</p>
        <span aria-hidden="true" />
      </div>

      {paused && (
        <button type="button" className={styles.bigPlay} onClick={toggle} aria-label="Play">
          <PlayIcon size={44} />
        </button>
      )}

      <div className={styles.bottom}>
        <div className={styles.scrub}>
          <input
            type="range"
            className={styles.range}
            min={0}
            max={total || 1}
            step={0.25}
            value={Math.min(now, total || 1)}
            onChange={(event) => seek(Number(event.target.value))}
            aria-label="Position in the video"
            aria-valuetext={`${clock(now)} of ${clock(total)}`}
            style={{ "--played": `${progress}%` } as CSSProperties}
          />
          <span className={`mono ${styles.time}`}>-{clock(total - now)}</span>
        </div>

        <div className={styles.controls}>
          <div className={styles.group}>
            <button type="button" className={styles.icon} onClick={toggle} aria-label={paused ? "Play" : "Pause"}>
              {paused ? <PlayIcon size={30} /> : <PauseIcon size={30} />}
            </button>
            <button type="button" className={styles.icon} onClick={() => seek((media.current?.currentTime ?? 0) - SKIP)} aria-label={`Back ${SKIP} seconds`}>
              <Icon path="M3 12a9 9 0 1 0 3-6.7M3 4v5h5" size={28} />
              <span className={styles.skipNumber}>{SKIP}</span>
            </button>
            <button type="button" className={styles.icon} onClick={() => seek((media.current?.currentTime ?? 0) + SKIP)} aria-label={`Forward ${SKIP} seconds`}>
              <Icon path="M21 12a9 9 0 1 1-3-6.7M21 4v5h-5" size={28} />
              <span className={styles.skipNumber}>{SKIP}</span>
            </button>
            <button type="button" className={styles.icon} onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"} aria-pressed={muted}>
              <Icon
                path={muted ? "M11 5 6 9H3v6h3l5 4V5Zm5 4 5 6m0-6-5 6" : "M11 5 6 9H3v6h3l5 4V5Zm4.5 3.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"}
                size={26}
              />
            </button>
          </div>

          <div className={styles.group}>
            {hasNext && (
              <button type="button" className={styles.labelled} onClick={onNext}>
                <Icon path="M6 5v14l9-7-9-7Zm12 0v14" size={22} />
                <span>Next video</span>
              </button>
            )}
            <a className={styles.labelled} href={video.src} download>
              <Icon path="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 20h14" size={22} />
              <span>Download</span>
            </a>
            <button type="button" className={styles.icon} onClick={toggleFullscreen} aria-label={full ? "Leave full screen" : "Full screen"}>
              <Icon path={full ? "M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5" : "M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5"} size={26} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Icon({ path, size = 24 }: { path: string; size?: number }): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={path} />
    </svg>
  );
}

function PlayIcon({ size }: { size: number }): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M7 4.6v14.8a1 1 0 0 0 1.5.86l12-7.4a1 1 0 0 0 0-1.72l-12-7.4A1 1 0 0 0 7 4.6Z" />
    </svg>
  );
}

function PauseIcon({ size }: { size: number }): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <rect x="5.5" y="4" width="4.5" height="16" rx="1" />
      <rect x="14" y="4" width="4.5" height="16" rx="1" />
    </svg>
  );
}

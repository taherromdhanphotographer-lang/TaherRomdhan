"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import Image from "next/image";
import { fill, plural } from "@/lib/i18n/format";
import { POSES, POSE_GROUPS, poseCount, posesOf, poseSrc, type Pose, type PoseGroup } from "@/lib/poses";
import { useI18n } from "./I18nProvider";
import styles from "./PoseSwiper.module.css";

/** One decision on one pose. The list of them, in order, is what the visitor has swiped so far. */
export type Swipe = { id: string; like: boolean };

/** How far (in pixels) a card must be dragged to count as a swipe, and how fast a flick must be. */
const THRESHOLD = 110;
const FLICK_SPEED = 0.6;
/** How long a card takes to fly off the screen. */
const FLY_MS = 320;
/** How many cards are drawn: the one on top and the ones waiting under it. */
const VISIBLE = 3;
/** How many pictures beyond those are fetched ahead, so that no card arrives blank. */
const AHEAD = 3;
/** The same for a card and for its fetch ahead, so both ask for the same file. */
const CARD_SIZES = "(max-width: 720px) 70vw, 380px";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function Glyph({ path, size = 26 }: { path: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={path} />
    </svg>
  );
}

const CROSS = "M6 6l12 12M18 6 6 18";
const HEART = "M12 20.5s-7.5-4.6-9.3-9.2C1.4 7.9 3.6 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.6 3.4 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2Z";
const UNDO = "M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11";

type Props = {
  /** Everything swiped so far, oldest first. */
  swipes: Swipe[];
  /** Which poses are in the deck. */
  group: PoseGroup | "all";
  onGroup: (group: PoseGroup | "all") => void;
  onSwipe: (id: string, like: boolean) => void;
  /** Takes the last swipe back: that pose returns to the top of the deck. */
  onUndo: () => void;
  /** Forgets the decision on one pose, so it comes back into the deck. */
  onForget: (id: string) => void;
  onReset: () => void;
};

/**
 * Step 3 of the reservation: the poses as a deck of cards. Dragging a card to the right likes it,
 * to the left skips it; the round buttons and the arrow keys do the same for anyone who does not
 * want (or cannot) drag. The deck holds the poses that have no decision yet, so going back a step
 * and returning picks up where the visitor stopped.
 */
export default function PoseSwiper({ swipes, group, onGroup, onSwipe, onUndo, onForget, onReset }: Props) {
  const { locale, dir, t } = useI18n();
  const text = t.booking.swiper;
  /** A pose's title in the page's language (English uses the one in lib/poses.ts). */
  const titleOf = (pose: Pose) => text.titles[pose.id] ?? pose.title;
  const cardRef = useRef<HTMLDivElement>(null);
  // The finger or mouse that is dragging the top card: where it started and how fast it is moving.
  const drag = useRef<{ x: number; y: number; dx: number; lastX: number; lastTime: number; speed: number } | null>(null);
  // True while a card is flying off: nothing else can be swiped until it has gone.
  const flying = useRef(false);
  const [announcement, setAnnouncement] = useState("");

  const decided = new Set(swipes.map((swipe) => swipe.id));
  const deck = POSES.filter((pose) => (group === "all" || pose.group === group) && !decided.has(pose.id));
  const top = deck[0];
  const liked = posesOf(swipes.filter((swipe) => swipe.like).map((swipe) => swipe.id));

  /** Puts the top card at `dx`/`dy` from rest, tilted with the drag, and lights the matching stamp. */
  function paint(dx: number, dy: number, animate: boolean) {
    const card = cardRef.current;
    if (!card) return;
    card.style.transition = animate ? `transform ${FLY_MS}ms cubic-bezier(0.2, 0.8, 0.3, 1)` : "none";
    card.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${clamp(dx / 18, -28, 28)}deg)`;
    card.style.setProperty("--like", String(clamp(dx / THRESHOLD, 0, 1)));
    card.style.setProperty("--nope", String(clamp(-dx / THRESHOLD, 0, 1)));
  }

  /** Sends the top card off to the right (like) or the left (skip), then records the decision. */
  function decide(like: boolean) {
    if (!top || flying.current) return;
    flying.current = true;
    const pose = top;
    const finish = () => {
      flying.current = false;
      onSwipe(pose.id, like);
      setAnnouncement(fill(like ? text.announceLiked : text.announceSkipped, { title: titleOf(pose) }));
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finish();
      return;
    }
    paint((like ? 1 : -1) * (window.innerWidth + 200), -40, true);
    window.setTimeout(finish, FLY_MS);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (flying.current || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, dx: 0, lastX: event.clientX, lastTime: event.timeStamp, speed: 0 };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state) return;
    const dx = event.clientX - state.x;
    const dy = event.clientY - state.y;
    state.speed = (event.clientX - state.lastX) / Math.max(1, event.timeStamp - state.lastTime);
    state.lastX = event.clientX;
    state.lastTime = event.timeStamp;
    state.dx = dx;
    paint(dx, dy * 0.4, false);
  }

  function onPointerUp() {
    const state = drag.current;
    drag.current = null;
    if (!state) return;
    const flick = Math.abs(state.speed) > FLICK_SPEED && Math.abs(state.dx) > 40;
    if (Math.abs(state.dx) > THRESHOLD || flick) {
      decide(Math.abs(state.dx) > THRESHOLD ? state.dx > 0 : state.speed > 0);
    } else {
      paint(0, 0, true);
    }
  }

  /** The browser took the gesture over (a vertical scroll, say): the card springs back. */
  function onPointerCancel() {
    if (!drag.current) return;
    drag.current = null;
    paint(0, 0, true);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      decide(true);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      decide(false);
    }
  }

  const undo = () => {
    if (flying.current || swipes.length === 0) return;
    onUndo();
    setAnnouncement(text.announceUndone);
  };

  return (
    <div className={styles.swiper}>
      <div className={styles.bar}>
        <div className={styles.tabs} role="group" aria-label={text.showPosesFor}>
          {([{ id: "all" }, ...POSE_GROUPS] as const).map((item) => (
            <button key={item.id} type="button" className={styles.tab} aria-pressed={group === item.id} onClick={() => onGroup(item.id)}>
              {item.id === "all" ? text.all : text.groups[item.id]}
              <span className={styles.tabCount} aria-hidden="true">
                {poseCount(item.id)}
              </span>
            </button>
          ))}
        </div>
        <div className={styles.status}>
          <p className={`mono ${styles.left}`}>{deck.length === 0 ? text.noMore : fill(text.left, { n: deck.length })}</p>
          {top && (
            <button type="button" className={styles.undoButton} onClick={undo} disabled={swipes.length === 0} aria-label={text.undoLast}>
              <Glyph path={UNDO} size={15} />
              {text.undo}
            </button>
          )}
        </div>
      </div>

      {top ? (
        /* Skip and Like sit on either side of the card on a wide screen, and under it on a phone. They stay
           where the swipe goes (skip on the left, like on the right) in every language: the deck is a physical
           gesture, so it is laid out left to right, and only the words on the cards follow the page. */
        <div className={styles.arena} dir="ltr">
          <button type="button" className={`${styles.round} ${styles.nope}`} onClick={() => decide(false)} aria-label={fill(text.skip, { title: titleOf(top) })}>
            <Glyph path={CROSS} />
          </button>

          {/* On a phone the Undo button moves here, between Skip and Like (the bar has no room for it). */}
          <button type="button" className={styles.undoCenter} onClick={undo} disabled={swipes.length === 0} aria-label={text.undoLast}>
            <Glyph path={UNDO} size={18} />
          </button>

          <div
            className={styles.stage}
            role="group"
            aria-roledescription={text.deckRole}
            aria-label={text.deckLabel}
            tabIndex={0}
            onKeyDown={onKeyDown}
          >
            {deck.slice(0, VISIBLE).map((pose, depth) => (
              <div
                key={pose.id}
                ref={depth === 0 ? cardRef : undefined}
                className={styles.card}
                data-depth={depth}
                aria-hidden={depth === 0 ? undefined : true}
                onPointerDown={depth === 0 ? onPointerDown : undefined}
                onPointerMove={depth === 0 ? onPointerMove : undefined}
                onPointerUp={depth === 0 ? onPointerUp : undefined}
                onPointerCancel={depth === 0 ? onPointerCancel : undefined}
              >
                <div className={styles.art}>
                  <Image
                    src={poseSrc(pose.id)}
                    alt={depth === 0 ? titleOf(pose) : ""}
                    fill
                    sizes={CARD_SIZES}
                    loading="eager"
                    draggable={false}
                    className={styles.image}
                  />
                </div>
                <div className={styles.caption} dir={dir}>
                  <span className={styles.name}>{titleOf(pose)}</span>
                  <span className={`mono ${styles.group}`}>{text.groups[pose.group]}</span>
                </div>
                <span className={styles.tint} aria-hidden="true" />
                <span className={`mono ${styles.stamp} ${styles.stampLike}`} aria-hidden="true">
                  {text.stampLike}
                </span>
                <span className={`mono ${styles.stamp} ${styles.stampNope}`} aria-hidden="true">
                  {text.stampNope}
                </span>
              </div>
            ))}
          </div>

          <button type="button" className={`${styles.round} ${styles.like}`} onClick={() => decide(true)} aria-label={fill(text.like, { title: titleOf(top) })}>
            <Glyph path={HEART} />
          </button>
        </div>
      ) : (
        <div className={styles.summary}>
          <p className={styles.summaryTitle}>{swipes.length === 0 ? text.noPosesHere : group === "all" ? text.everyPose : text.everyPoseInGroup}</p>
          <p className={styles.summaryText}>
            {liked.length === 0 ? text.noneLiked : fill(text.liked, { poses: plural(t.booking.poses, liked.length, locale) })}
          </p>
          {liked.length > 0 && (
            <ul className={styles.likedList} aria-label={text.likedLabel}>
              {liked.map((pose) => (
                <li key={pose.id}>
                  <button type="button" className={styles.liked} onClick={() => onForget(pose.id)} aria-label={fill(text.remove, { title: titleOf(pose) })}>
                    <span className={styles.likedArt}>
                      <Image src={poseSrc(pose.id)} alt="" fill sizes="84px" className={styles.image} draggable={false} />
                    </span>
                    <span className={styles.likedName}>{titleOf(pose)}</span>
                    <span className={styles.likedRemove} aria-hidden="true">
                      <Glyph path={CROSS} size={12} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className={styles.summaryActions}>
            <button type="button" className={styles.textButton} onClick={undo} disabled={swipes.length === 0}>
              {text.undoLastText}
            </button>
            <button type="button" className={styles.textButton} onClick={onReset} disabled={swipes.length === 0}>
              {text.startOver}
            </button>
          </div>
        </div>
      )}

      <div className={styles.preload} aria-hidden="true">
        {deck.slice(VISIBLE, VISIBLE + AHEAD).map((pose) => (
          <Image key={pose.id} src={poseSrc(pose.id)} alt="" width={380} height={507} sizes={CARD_SIZES} loading="eager" />
        ))}
      </div>

      {/* Tells screen readers what a swipe did. */}
      <p className={styles.srOnly} aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}

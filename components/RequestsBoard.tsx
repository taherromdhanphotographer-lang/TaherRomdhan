"use client";

import { useState } from "react";
import { setCollabStatus, setReservationStatus } from "@/app/admin/actions";
import { DAY_CAPACITY, describeDays, describeTime, formatShortDate } from "@/lib/availability";
import { COLLAB_TIMEFRAMES, COLLAB_TYPES, SESSION_TYPES } from "@/lib/content";
import {
  formatLongDate,
  reservationDates,
  timeAgo,
  type CollabRecord,
  type CollabStatus,
  type ReservationRecord,
  type ReservationStatus,
} from "@/lib/dashboard";
import styles from "./Dash.module.css";
import board from "./RequestsBoard.module.css";

type Props = {
  reservations: ReservationRecord[];
  /** How many confirmed reservations take each day. Each day takes two. */
  taken: Record<string, number>;
  collabs: CollabRecord[];
  /** The collaborations on the site, to name the one a request was inspired by. */
  collaborations: { slug: string; title: string }[];
  now: number;
};

type Kind = "reservations" | "collaborations";
type Filter = "all" | "open" | "done";

const labelOf = (list: readonly { value: string; label: string }[], value: string) =>
  list.find((entry) => entry.value === value)?.label ?? value;

const TONE: Record<ReservationStatus | CollabStatus, string> = {
  new: "new",
  confirmed: "good",
  replied: "good",
  declined: "bad",
  archived: "muted",
};

/** "Open" is what still needs an answer: new requests. Everything else has been dealt with. */
const isOpen = (status: string) => status === "new";

export default function RequestsBoard({ reservations, taken, collabs, collaborations, now }: Props) {
  const [kind, setKind] = useState<Kind>("reservations");
  const [filter, setFilter] = useState<Filter>("open");

  const all = kind === "reservations" ? reservations : collabs;
  const shown = all.filter((item) => filter === "all" || (filter === "open") === isOpen(item.status));
  const openCount = (items: { status: string }[]) => items.filter((item) => isOpen(item.status)).length;

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.headText}>
          <p className="mono eyebrow">Studio</p>
          <h1 className={styles.title}>Requests</h1>
          <p className={styles.sub}>Reservations and collaboration proposals sent from the website.</p>
        </div>
      </header>

      <div className={styles.toolbar}>
        <div className={styles.chips} role="group" aria-label="Type of request">
          <button type="button" className={styles.chip} aria-pressed={kind === "reservations"} onClick={() => setKind("reservations")}>
            Reservations <span className={styles.chipCount}>{openCount(reservations)} new</span>
          </button>
          <button type="button" className={styles.chip} aria-pressed={kind === "collaborations"} onClick={() => setKind("collaborations")}>
            Collaborations <span className={styles.chipCount}>{openCount(collabs)} new</span>
          </button>
        </div>
        <div className={styles.chips} role="group" aria-label="Show">
          {(
            [
              ["open", "New"],
              ["done", "Handled"],
              ["all", "All"],
            ] as const
          ).map(([value, text]) => (
            <button key={value} type="button" className={styles.chip} aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {text}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className={`${styles.card} ${styles.empty}`}>
          <p className={styles.emptyTitle}>{filter === "open" ? "Nothing new" : "Nothing here"}</p>
          <p className={styles.emptyText}>
            {filter === "open"
              ? `You have answered every ${kind === "reservations" ? "reservation" : "collaboration request"}.`
              : "Requests will appear here as they arrive."}
          </p>
        </div>
      ) : (
        <ul className={board.list}>
          {kind === "reservations"
            ? (shown as ReservationRecord[]).map((item) => <ReservationCard key={item.id} item={item} taken={taken} now={now} />)
            : (shown as CollabRecord[]).map((item) => <CollabCard key={item.id} item={item} collaborations={collaborations} now={now} />)}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Cards */

/** How to reach the person: a link that calls or writes to them. */
type Contact = { href: string; label: string };

const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

function CardHead({ name, contact, status, createdAt, now }: { name: string; contact: Contact | null; status: keyof typeof TONE; createdAt: string; now: number }) {
  return (
    <div className={board.head}>
      <span className={styles.avatar} aria-hidden="true">
        {name.slice(0, 1).toUpperCase()}
      </span>
      <div className={board.who}>
        <h2 className={board.name}>{name}</h2>
        {contact && (
          <a href={contact.href} className={board.email}>
            {contact.label}
          </a>
        )}
      </div>
      <div className={board.when}>
        <span className={`mono ${styles.pill}`} data-tone={TONE[status]}>
          {status}
        </span>
        <span className={board.ago}>{timeAgo(createdAt, now)}</span>
      </div>
    </div>
  );
}

function Detail({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className={board.detail}>
      <dt className="mono eyebrow">{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function StatusButton({
  action,
  id,
  status,
  children,
  tone,
  disabled,
}: {
  action: (formData: FormData) => Promise<void>;
  id: string;
  status: string;
  children: string;
  tone?: "primary" | "danger";
  disabled?: boolean;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button
        type="submit"
        disabled={disabled}
        className={`${styles.btn} ${styles.btnSmall} ${tone === "primary" ? styles.btnPrimary : ""} ${tone === "danger" ? styles.btnDanger : ""}`}
      >
        {children}
      </button>
    </form>
  );
}

function ReservationCard({ item, taken, now }: { item: ReservationRecord; taken: Record<string, number>; now: number }) {
  // A visitor can ask for several days at once (an interval).
  const days = reservationDates(item);
  // A request takes a place on each of its days only once it is confirmed. While it waits, show how many
  // places are already confirmed on its days, and do not offer to confirm it into a day that is full.
  const waiting = item.status === "new";
  const takenDays = waiting ? days.filter((day) => (taken[day] ?? 0) > 0) : [];
  const fullDays = waiting ? days.filter((day) => (taken[day] ?? 0) >= DAY_CAPACITY) : [];
  // The booking form asks for a phone number and an address; reservations made before that have an email.
  const reachBy: Contact | null = item.phone
    ? { href: telHref(item.phone), label: item.phone }
    : item.email
      ? { href: `mailto:${item.email}`, label: item.email }
      : null;

  return (
    <li className={`${styles.card} ${board.card}`}>
      <CardHead name={item.name} contact={reachBy} status={item.status} createdAt={item.createdAt} now={now} />
      <dl className={board.details}>
        {item.sessionType && <Detail term="Session">{labelOf(SESSION_TYPES, item.sessionType)}</Detail>}
        <Detail term={days.length === 1 ? "Date" : "Dates"}>{describeDays(days, formatLongDate)}</Detail>
        <Detail term="Time">{describeTime(item.timeSlot)}</Detail>
        {item.address && <Detail term="Address">{item.address}</Detail>}
        {waiting && (
          <Detail term="Confirmed so far">
            {takenDays.length > 0 ? takenDays.map((day) => `${formatShortDate(day)} ${taken[day]}/${DAY_CAPACITY}`).join(" · ") : "Every day is still free"}
          </Detail>
        )}
      </dl>
      {item.notes && <p className={board.message}>{item.notes}</p>}
      {fullDays.length > 0 && (
        <p role="status" className={board.warning}>
          {fullDays.map(formatShortDate).join(", ")} {fullDays.length === 1 ? "is" : "are"} already full ({DAY_CAPACITY}/{DAY_CAPACITY} confirmed), so this request cannot be
          confirmed. Call the client to choose other days, or decline it.
        </p>
      )}
      <div className={`${styles.btnRow} ${board.actions}`}>
        {reachBy && (
          <a href={reachBy.href} className={`${styles.btn} ${styles.btnSmall} ${styles.btnDark}`}>
            {item.phone ? "Call" : "Reply by email"}
          </a>
        )}
        {item.status === "new" ? (
          <>
            <StatusButton action={setReservationStatus} id={item.id} status="confirmed" tone="primary" disabled={fullDays.length > 0}>
              Confirm
            </StatusButton>
            <StatusButton action={setReservationStatus} id={item.id} status="declined" tone="danger">
              Decline
            </StatusButton>
          </>
        ) : (
          <StatusButton action={setReservationStatus} id={item.id} status="new">
            Mark as new
          </StatusButton>
        )}
        {item.status !== "archived" && (
          <StatusButton action={setReservationStatus} id={item.id} status="archived">
            Archive
          </StatusButton>
        )}
      </div>
    </li>
  );
}

function CollabCard({ item, collaborations, now }: { item: CollabRecord; collaborations: Props["collaborations"]; now: number }) {
  const inspiredBy = collaborations.find((entry) => entry.slug === item.reference);

  return (
    <li className={`${styles.card} ${board.card}`}>
      <CardHead name={item.name} contact={{ href: `mailto:${item.email}`, label: item.email }} status={item.status} createdAt={item.createdAt} now={now} />
      <dl className={board.details}>
        <Detail term="Project">{labelOf(COLLAB_TYPES, item.type)}</Detail>
        <Detail term="Timing">{labelOf(COLLAB_TIMEFRAMES, item.timeframe)}</Detail>
        {item.brand && <Detail term="Brand">{item.brand}</Detail>}
        {item.link && <Detail term="Link">{item.link}</Detail>}
        {inspiredBy && <Detail term="Inspired by">{inspiredBy.title}</Detail>}
      </dl>
      <p className={board.message}>{item.message}</p>
      <div className={`${styles.btnRow} ${board.actions}`}>
        <a
          href={`mailto:${item.email}?subject=${encodeURIComponent(`Your collaboration idea${item.brand ? ` for ${item.brand}` : ""}`)}`}
          className={`${styles.btn} ${styles.btnSmall} ${styles.btnDark}`}
        >
          Reply by email
        </a>
        {item.status === "new" ? (
          <StatusButton action={setCollabStatus} id={item.id} status="replied" tone="primary">
            Mark as replied
          </StatusButton>
        ) : (
          <StatusButton action={setCollabStatus} id={item.id} status="new">
            Mark as new
          </StatusButton>
        )}
        {item.status !== "archived" && (
          <StatusButton action={setCollabStatus} id={item.id} status="archived">
            Archive
          </StatusButton>
        )}
      </div>
    </li>
  );
}

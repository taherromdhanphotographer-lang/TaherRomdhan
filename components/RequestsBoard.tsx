"use client";

import { useMemo, useState, type ReactNode } from "react";
import Image from "next/image";
import { setReservationStatus } from "@/app/(site)/admin/actions";
import { DAY_CAPACITY, describeDays, describeTime, formatShortDate } from "@/lib/availability";
import { SESSION_TYPES } from "@/lib/content";
import { contestedDays, formatLongDate, reservationDates, timeAgo, type ReservationRecord, type ReservationStatus } from "@/lib/dashboard";
import { posesOf, poseSrc } from "@/lib/poses";
import { fold, matchesTerms, searchTerms } from "@/lib/search";
import DashDialog from "./DashDialog";
import DashSearch from "./DashSearch";
import Pager from "./Pager";
import styles from "./Dash.module.css";
import board from "./RequestsBoard.module.css";

type Props = {
  reservations: ReservationRecord[];
  /** How many confirmed reservations take each day. Each day takes two. */
  taken: Record<string, number>;
  now: number;
};

type Filter = "all" | "accepted" | "rejected";

/** How many requests a page of the list holds. */
const PAGE_SIZE = 8;

const labelOf = (list: readonly { value: string; label: string }[], value: string) =>
  list.find((entry) => entry.value === value)?.label ?? value;

/** What the studio calls each answer. (In the data an accepted request is "confirmed" and a rejected one "declined".) */
const STATUS_LABEL: Record<ReservationStatus, string> = {
  new: "Waiting",
  confirmed: "Accepted",
  declined: "Rejected",
  canceled: "Canceled",
  archived: "Archived",
};

const TONE: Record<ReservationStatus, string> = {
  new: "new",
  confirmed: "good",
  declined: "bad",
  canceled: "bad",
  archived: "muted",
};

const FILTERS: { value: Filter; label: string; matches: (status: ReservationStatus) => boolean }[] = [
  { value: "all", label: "All", matches: () => true },
  { value: "accepted", label: "Accepted", matches: (status) => status === "confirmed" },
  { value: "rejected", label: "Rejected", matches: (status) => status === "declined" },
];

/**
 * The list orders itself: what still needs an answer comes first, then everything answered, each group with
 * the newest request at the top.
 */
function ordered(reservations: ReservationRecord[]) {
  const waitingFirst = (item: ReservationRecord) => (item.status === "new" ? 0 : 1);
  return [...reservations].sort((a, b) => waitingFirst(a) - waitingFirst(b) || b.createdAt.localeCompare(a.createdAt));
}

/** The days of a request that already have their two accepted bookings: it cannot be accepted into them. */
const fullDaysOf = (item: ReservationRecord, taken: Record<string, number>) =>
  item.status === "confirmed" ? [] : reservationDates(item).filter((day) => (taken[day] ?? 0) >= DAY_CAPACITY);

const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/**
 * Everything a search can find in a request: who it is from and how to reach them, what it is for, the notes, the
 * days (as the list writes them, and as dates), the poses they picked, and how it stands ("waiting", "accepted"...).
 * The phone is there twice, as typed and as bare digits, so "22345678" finds "+216 22 345 678".
 */
const searchText = (item: ReservationRecord) => {
  const days = reservationDates(item);
  const phone = item.phone ?? "";
  return fold(
    [
      item.name,
      phone,
      phone.replace(/\D/g, ""),
      item.email,
      item.address,
      item.notes,
      item.sessionType && labelOf(SESSION_TYPES, item.sessionType),
      describeDays(days, formatShortDate),
      describeDays(days, formatLongDate),
      days.join(" "),
      STATUS_LABEL[item.status],
      ...posesOf(item.poses).map((pose) => pose.title),
    ].join(" "),
  );
};

export default function RequestsBoard({ reservations, taken, now }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  // The page of the list, counted from 1. It starts over when the filter or the search changes.
  const [pageNumber, setPageNumber] = useState(1);
  // The request whose details are shown. Closing keeps its id, so the dialog still has its content while it fades out.
  const [detail, setDetail] = useState<{ id: string; open: boolean } | null>(null);

  const sorted = ordered(reservations);
  const current = FILTERS.find((entry) => entry.value === filter) ?? FILTERS[0];
  // The search: every word typed has to be found (in any order). Its text is built once per request, not per keystroke.
  const texts = useMemo(() => new Map(reservations.map((item) => [item.id, searchText(item)])), [reservations]);
  const terms = searchTerms(query);
  const found = terms.length === 0 ? sorted : sorted.filter((item) => matchesTerms(texts.get(item.id) ?? "", terms));
  const shown = found.filter((item) => current.matches(item.status));
  // Answering or deleting requests can leave fewer pages than the one being shown: stay on the last one.
  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const page = Math.min(pageNumber, pageCount);
  const first = (page - 1) * PAGE_SIZE;
  const onPage = shown.slice(first, first + PAGE_SIZE);
  const waiting = reservations.filter((item) => item.status === "new").length;
  const selected = detail ? reservations.find((item) => item.id === detail.id) : undefined;
  const close = () => setDetail((open) => (open ? { ...open, open: false } : null));

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.headText}>
          <p className="mono eyebrow">Studio</p>
          <h1 className={styles.title}>Requests</h1>
          <p className={styles.sub}>
            Booking requests from the website.{waiting > 0 ? ` ${waiting} waiting for an answer.` : " Every request has been answered."}
          </p>
        </div>
      </header>

      <div className={styles.toolbar}>
        <div className={styles.chips} role="group" aria-label="Show">
          {FILTERS.map((entry) => (
            <button key={entry.value} type="button" className={styles.chip} aria-pressed={filter === entry.value} onClick={() => {
                setFilter(entry.value);
                setPageNumber(1);
              }}
            >
              {entry.label}
              <span className={styles.chipCount}>{found.filter((item) => entry.matches(item.status)).length}</span>
            </button>
          ))}
        </div>
        <DashSearch
          value={query}
          onChange={(value) => {
            setQuery(value);
            setPageNumber(1);
          }}
          label="Search requests"
          placeholder="Search name, phone, date…"
          resultCount={shown.length}
        />
      </div>

      {shown.length === 0 ? (
        <div className={`${styles.card} ${styles.empty}`}>
          <p className={styles.emptyTitle}>Nothing here</p>
          <p className={styles.emptyText}>
            {query.trim()
              ? `No request matches “${query.trim()}”${filter === "all" ? "" : ` among the ${current.label.toLowerCase()} ones`}. Try another name, phone number or date.`
              : filter === "all"
                ? "Booking requests will appear here as they arrive."
                : `No ${current.label.toLowerCase()} requests yet.`}
          </p>
        </div>
      ) : (
        <ul className={`${styles.card} ${board.list}`}>
          {onPage.map((item) => (
            <RequestRow key={item.id} item={item} taken={taken} onOpen={() => setDetail({ id: item.id, open: true })} />
          ))}
        </ul>
      )}

      <Pager page={page} pageCount={pageCount} from={first} count={onPage.length} total={shown.length} label="Pages of requests" onPage={setPageNumber} />

      <DashDialog
        open={Boolean(detail?.open && selected)}
        onClose={close}
        title={selected?.name ?? "Request"}
        description={selected ? `Received ${timeAgo(selected.createdAt, now)}.` : undefined}
      >
        {selected && <RequestDetails item={selected} reservations={reservations} taken={taken} onAnswered={close} />}
      </DashDialog>
    </div>
  );
}

/* ------------------------------------------------------------------- List */

/**
 * One request: its name and what it is for. A request that still waits has the two answers on its row; one that
 * has been answered says how. The Details button opens everything about it.
 */
function RequestRow({ item, taken, onOpen }: { item: ReservationRecord; taken: Record<string, number>; onOpen: () => void }) {
  const summary = [
    item.sessionType && labelOf(SESSION_TYPES, item.sessionType),
    describeDays(reservationDates(item), formatShortDate),
    describeTime(item.timeSlot),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className={board.row}>
      <div className={board.text}>
        <span className={board.name}>{item.name}</span>
        <span className={board.summary}>{summary}</span>
      </div>
      <div className={`${styles.btnRow} ${board.actions}`}>
        {item.status === "new" ? (
          <Answers item={item} fullDays={fullDaysOf(item, taken)} small />
        ) : (
          <span className={styles.pill} data-tone={TONE[item.status]}>
            {STATUS_LABEL[item.status]}
          </span>
        )}
        <button type="button" className={`${styles.btn} ${styles.btnSmall}`} onClick={onOpen} aria-haspopup="dialog" aria-label={`Details of ${item.name}'s request`}>
          Details
        </button>
      </div>
    </li>
  );
}

/**
 * The two answers, and no others. Once one is given it is the one that is greyed out; the other still changes it.
 * Accepting is also greyed out when a day of the request is already full.
 */
function Answers({ item, fullDays, small, onAnswered }: { item: ReservationRecord; fullDays: string[]; small?: boolean; onAnswered?: () => void }) {
  const accepted = item.status === "confirmed";
  const rejected = item.status === "declined";

  return (
    <>
      <AnswerButton
        id={item.id}
        status="confirmed"
        tone="primary"
        small={small}
        disabled={accepted || fullDays.length > 0}
        title={fullDays.length > 0 ? `${fullDays.map(formatShortDate).join(", ")} already full` : undefined}
        onAnswered={onAnswered}
      >
        Accept
      </AnswerButton>
      <AnswerButton id={item.id} status="declined" tone="danger" small={small} disabled={rejected} onAnswered={onAnswered}>
        Reject
      </AnswerButton>
    </>
  );
}

function AnswerButton({
  id,
  status,
  children,
  tone,
  small,
  disabled,
  title,
  onAnswered,
}: {
  id: string;
  status: "confirmed" | "declined";
  children: string;
  tone: "primary" | "danger";
  small?: boolean;
  disabled?: boolean;
  title?: string;
  onAnswered?: () => void;
}) {
  return (
    <form
      action={async (formData) => {
        await setReservationStatus(formData);
        onAnswered?.();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button
        type="submit"
        disabled={disabled}
        title={title}
        className={`${styles.btn} ${small ? styles.btnSmall : ""} ${tone === "primary" ? styles.btnPrimary : styles.btnDanger}`}
      >
        {children}
      </button>
    </form>
  );
}

/* ----------------------------------------------------------------- Details */

function Detail({ term, children, wide }: { term: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`${board.detail} ${wide ? board.detailWide : ""}`}>
      <dt>{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Everything the client sent, in the dialog. Answering from here closes it. */
function RequestDetails({
  item,
  reservations,
  taken,
  onAnswered,
}: {
  item: ReservationRecord;
  reservations: ReservationRecord[];
  taken: Record<string, number>;
  onAnswered: () => void;
}) {
  // A visitor can ask for several days at once (an interval).
  const days = reservationDates(item);
  // While a request waits, show which of its days others hold or are also waiting for.
  const waiting = item.status === "new";
  const contested = waiting ? contestedDays(reservations, item) : [];
  const fullDays = fullDaysOf(item, taken);
  // The poses the client liked, in the order they picked them (none for requests made before that step).
  const poses = posesOf(item.poses);

  return (
    <div className={board.modal}>
      <dl className={board.details}>
        {!waiting && (
          <Detail term="Status">
            <span className={styles.pill} data-tone={TONE[item.status]}>
              {STATUS_LABEL[item.status]}
            </span>
          </Detail>
        )}
        {item.phone && (
          <Detail term="Phone">
            <a href={telHref(item.phone)} className={board.link}>
              {item.phone}
            </a>
          </Detail>
        )}
        {/* Reservations made before the form asked for a phone number and an address have an email instead. */}
        {item.email && (
          <Detail term="Email">
            <a href={`mailto:${item.email}`} className={board.link}>
              {item.email}
            </a>
          </Detail>
        )}
        {item.sessionType && <Detail term="Session">{labelOf(SESSION_TYPES, item.sessionType)}</Detail>}
        <Detail term={days.length === 1 ? "Date" : "Dates"}>{describeDays(days, formatLongDate)}</Detail>
        <Detail term="Time">{describeTime(item.timeSlot)}</Detail>
        {item.address && <Detail term="Address">{item.address}</Detail>}
        {waiting && (
          <Detail term="Same days" wide>
            {contested.length === 0
              ? "No one else has these days"
              : contested.map(({ day, accepted, waiting: names }) => (
                  <span key={day} style={{ display: "block" }}>
                    {formatShortDate(day)}: {accepted}/{DAY_CAPACITY} accepted
                    {names.length > 0 ? ` · ${names.length} other waiting (${names.join(", ")})` : ""}
                  </span>
                ))}
          </Detail>
        )}
        {poses.length > 0 && (
          <Detail term={`Poses (${poses.length})`} wide>
            <ul className={board.poses}>
              {poses.map((pose) => (
                <li key={pose.id} className={board.pose}>
                  <span className={board.poseArt}>
                    <Image src={poseSrc(pose.id)} alt="" fill sizes="72px" className={board.poseImage} />
                  </span>
                  <span className={board.poseName}>{pose.title}</span>
                </li>
              ))}
            </ul>
          </Detail>
        )}
        {item.notes && (
          <Detail term="Notes" wide>
            <p className={board.message}>{item.notes}</p>
          </Detail>
        )}
      </dl>

      {fullDays.length > 0 && (
        <p role="status" className={board.warning}>
          {fullDays.map(formatShortDate).join(", ")} {fullDays.length === 1 ? "is" : "are"} already full ({DAY_CAPACITY}/{DAY_CAPACITY} accepted), so this request cannot be
          accepted.{waiting && " Reach out to the client to choose other days, or reject it."}
        </p>
      )}

      <div className={`${styles.btnRow} ${board.modalActions}`}>
        <Answers item={item} fullDays={fullDays} onAnswered={onAnswered} />
      </div>
    </div>
  );
}

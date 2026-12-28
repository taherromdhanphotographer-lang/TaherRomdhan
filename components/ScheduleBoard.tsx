"use client";

import { useActionState, useEffect, useEffectEvent, useMemo, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";
import { addBookingAction, setReservationDone, setReservationStatus } from "@/app/(site)/admin/actions";
import {
  addDays,
  addMonths,
  daysInMonth,
  describeDays,
  describeTime,
  formatLongDate,
  formatMonth,
  formatShortDate,
  localISO,
  parseISO,
  weekdayOf,
} from "@/lib/availability";
import { bookingsByDate } from "@/lib/agenda";
import { SESSION_TYPES } from "@/lib/content";
import type { ScheduleBooking, ScheduleData } from "@/lib/dal";
import { POSES, posesOf, poseSrc } from "@/lib/poses";
import { fold, matchesTerms, searchTerms } from "@/lib/search";
import DashDialog from "./DashDialog";
import DashSearch from "./DashSearch";
import Pager from "./Pager";
import styles from "./Dash.module.css";
import board from "./RequestsBoard.module.css";
import local from "./ScheduleBoard.module.css";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const STATE_LABEL = { booked: "Booked", done: "Done", canceled: "Canceled" } as const;

type View = "agenda" | "list";
/** Which bookings the list shows: all of them, or only the canceled or the done ones. */
type Filter = "all" | "canceled" | "done";

/** How many bookings a page of the list holds. */
const PAGE_SIZE = 8;

/** The colour of a booking's status word in the list (the same words the Requests list uses). */
const TONE = { booked: "new", done: "good", canceled: "bad" } as const;

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "canceled", label: "Canceled" },
  { value: "done", label: "Done" },
];

/** How many bookings a day shows, one above the other. More are counted ("+1 more"); the day's window has them all. */
const LANES_SHOWN = 2;

/** A booking with its first and last day, which the list sorts by, and the text the search looks through. */
type Entry = { booking: ScheduleBooking; first: string; last: string; search: string };

const sessionLabel = (value: string) => SESSION_TYPES.find((entry) => entry.value === value)?.label ?? value;

/**
 * Everything a search can find in a booking: who it is for and how to reach them, what it is for, its notes and its
 * days (as the list writes them, and as dates). The phone is there twice, as typed and as bare digits, so
 * "22345678" finds "+216 22 345 678".
 */
const searchText = (booking: ScheduleBooking) =>
  fold(
    [
      booking.name,
      booking.phone,
      booking.phone.replace(/\D/g, ""),
      booking.email,
      booking.address,
      booking.notes,
      booking.sessionType && sessionLabel(booking.sessionType),
      describeDays(booking.dates, formatShortDate),
      describeDays(booking.dates, formatLongDate),
      booking.dates.join(" "),
    ].join(" "),
  );

/**
 * The agenda: a month calendar of the bookings the studio has accepted. A day with a booking is sand (its bar ink), green once
 * the session is done, and red when the booking was canceled (it stays on the agenda, marked as canceled, until
 * another booking is accepted for its date and takes its place). Pressing a day opens its bookings, with the
 * details and the two things the studio can do about one that is still to do: mark it done, or cancel it. The
 * studio can also add a work date itself ("Add booking", or a press on an empty day), with the same details a
 * client's request has.
 *
 * A booking over several days is one bar across them with one name on it, not a name on every day.
 *
 * The same bookings can be read as a list instead, laid out like the Requests list: a row for each one, with
 * the same two buttons on a booking that is still to do and a Details button that opens everything about it.
 */
export default function ScheduleBoard({ today: serverToday, bookings }: ScheduleData) {
  // The server's date (UTC) while the page loads, then the date where the studio is.
  const today = useSyncExternalStore(
    () => () => {},
    () => localISO(new Date()),
    () => serverToday,
  );

  const [view, setView] = useState<View>("agenda");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  // The page of the list, counted from 1. It starts over when the filter or the search changes.
  const [pageNumber, setPageNumber] = useState(1);
  // The booking whose details are shown from the list. Closing keeps its id, so the dialog still has its content while it fades out.
  const [listDetail, setListDetail] = useState<{ id: string; open: boolean } | null>(null);
  const [month, setMonth] = useState(`${serverToday.slice(0, 7)}-01`);
  // The day whose bookings are shown. Closing keeps its date, so the dialog still has its content while it fades out.
  const [detail, setDetail] = useState<{ date: string; open: boolean } | null>(null);

  // The bookings of each day (see bookingsByDate: a canceled one gives its date up to a booking accepted after it).
  const byDate = useMemo(() => bookingsByDate(bookings), [bookings]);

  // The list: the bookings that are on the agenda (a canceled one that another booking has replaced is not), with
  // the days they span.
  const entries = useMemo(() => {
    const onAgenda = new Set<string>();
    for (const list of byDate.values()) for (const booking of list) onAgenda.add(booking.id);
    return bookings
      .filter((booking) => onAgenda.has(booking.id))
      .map((booking): Entry => {
        const days = [...booking.dates].sort();
        return { booking, first: days[0], last: days[days.length - 1], search: searchText(booking) };
      });
  }, [bookings, byDate]);
  // The search: every word typed has to be found (in any order), so "amel dec" narrows down as you type.
  const terms = searchTerms(query);
  const found = terms.length === 0 ? entries : entries.filter((entry) => matchesTerms(entry.search, terms));
  // The numbers on the filters count what the search found.
  const counts: Record<Filter, number> = {
    all: found.length,
    canceled: found.filter((entry) => entry.booking.state === "canceled").length,
    done: found.filter((entry) => entry.booking.state === "done").length,
  };
  const isPast = (entry: Entry) => entry.last < today;
  // "All" reads like an agenda: what is still ahead, soonest first, then what is behind, most recent first.
  // The canceled and the done ones are history: most recent first.
  const listed = found
    .filter((entry) => filter === "all" || entry.booking.state === filter)
    .sort((a, b) => {
      if (filter === "all" && isPast(a) !== isPast(b)) return isPast(a) ? 1 : -1;
      const newestFirst = filter !== "all" || isPast(a);
      return newestFirst ? b.first.localeCompare(a.first) : a.first.localeCompare(b.first);
    });
  // Answering a booking can leave fewer pages than the one being shown: stay on the last one.
  const pageCount = Math.max(1, Math.ceil(listed.length / PAGE_SIZE));
  const page = Math.min(pageNumber, pageCount);
  const firstShown = (page - 1) * PAGE_SIZE;
  const onPage = listed.slice(firstShown, firstShown + PAGE_SIZE);
  const listSelected = listDetail ? bookings.find((booking) => booking.id === listDetail.id) : undefined;
  const closeListDetail = () => setListDetail((open) => (open ? { ...open, open: false } : null));

  // The weeks of the month shown, Monday first, padded with the days of the months either side.
  const parsed = parseISO(month);
  const cells = useMemo(() => {
    if (!parsed) return [];
    const offset = (weekdayOf(month) + 6) % 7;
    const weeks = Math.ceil((offset + daysInMonth(parsed.y, parsed.m)) / 7);
    const first = addDays(month, -offset);
    return Array.from({ length: weeks * 7 }, (_, index) => addDays(first, index));
  }, [month, parsed]);

  // Each booking keeps one lane (a row in the day cells) for all its days, so that a booking over several days
  // lines up as one bar. Longer bookings starting the same day come first.
  const laneOf = useMemo(() => {
    const seen = new Map<string, ScheduleBooking>();
    for (const date of cells) for (const booking of byDate.get(date) ?? []) seen.set(booking.id, booking);
    const order = [...seen.values()].sort((a, b) => {
      const [firstA, firstB] = [[...a.dates].sort()[0], [...b.dates].sort()[0]];
      return firstA.localeCompare(firstB) || b.dates.length - a.dates.length || a.id.localeCompare(b.id);
    });
    const taken: Set<string>[] = [];
    const lanes = new Map<string, number>();
    for (const booking of order) {
      let lane = taken.findIndex((days) => !booking.dates.some((day) => days.has(day)));
      if (lane === -1) lane = taken.push(new Set()) - 1;
      for (const day of booking.dates) taken[lane].add(day);
      lanes.set(booking.id, lane);
    }
    return lanes;
  }, [cells, byDate]);
  const isOn = (booking: ScheduleBooking, day: string) => (byDate.get(day) ?? []).some((item) => item.id === booking.id);

  const dayBookings = detail ? (byDate.get(detail.date) ?? []) : [];
  const close = () => setDetail((open) => (open ? { ...open, open: false } : null));

  // The form to add a booking. Each opening has its own key, so the form starts empty every time.
  const [adding, setAdding] = useState<{ key: number; date: string; open: boolean } | null>(null);
  const openAdd = (date: string) => setAdding((current) => ({ key: (current?.key ?? 0) + 1, date, open: true }));
  const closeAdd = () => setAdding((current) => (current ? { ...current, open: false } : null));

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.headText}>
          <p className="mono eyebrow">Studio</p>
          <h1 className={styles.title}>Schedule</h1>
          <p className={styles.sub}>
            {view === "agenda"
              ? "The bookings you have accepted. Open a date to see the details, then mark it done or cancel it. A canceled one stays here, in red, until another booking takes its date."
              : "Every booking you have accepted, with its details. Mark one done or cancel it right here. A canceled one stays, in red, until another booking takes its date."}
          </p>
        </div>
        <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => openAdd(today)}>
          Add booking
        </button>
      </header>

      <div className={styles.toolbar}>
        <div className={styles.chips} role="group" aria-label="View">
          <button type="button" className={styles.chip} aria-pressed={view === "agenda"} onClick={() => setView("agenda")}>
            Agenda
          </button>
          <button type="button" className={styles.chip} aria-pressed={view === "list"} onClick={() => setView("list")}>
            List
          </button>
        </div>
        {view === "list" && (
          <DashSearch
            value={query}
            onChange={(value) => {
              setQuery(value);
              setPageNumber(1);
            }}
            label="Search bookings"
            placeholder="Search name, phone, date…"
            resultCount={listed.length}
          />
        )}
        {view === "list" && (
          <div className={styles.chips} role="group" aria-label="Show">
            {FILTERS.map((entry) => (
              <button
                key={entry.value}
                type="button"
                className={styles.chip}
                aria-pressed={filter === entry.value}
                onClick={() => {
                  setFilter(entry.value);
                  setPageNumber(1);
                }}
              >
                {entry.label}
                <span className={styles.chipCount}>{counts[entry.value]}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {view === "list" &&
        (listed.length === 0 ? (
          <div className={`${styles.card} ${styles.empty}`}>
            <p className={styles.emptyTitle}>Nothing here</p>
            <p className={styles.emptyText}>
              {query.trim()
                ? `No booking matches “${query.trim()}”${filter === "all" ? "" : ` among the ${filter} ones`}. Try another name, phone number or date.`
                : filter === "all"
                  ? "Accepted bookings will appear here. Press “Add booking” to put a work date on the agenda."
                  : `No ${filter} bookings${filter === "done" ? " yet" : ""}.`}
            </p>
          </div>
        ) : (
          <>
            <ul className={`${styles.card} ${board.list}`}>
              {onPage.map((entry) => (
                <BookingRow key={entry.booking.id} booking={entry.booking} onOpen={() => setListDetail({ id: entry.booking.id, open: true })} />
              ))}
            </ul>
            <Pager
              page={page}
              pageCount={pageCount}
              from={firstShown}
              count={onPage.length}
              total={listed.length}
              label="Pages of bookings"
              onPage={setPageNumber}
            />
          </>
        ))}

      {view === "agenda" && (
        <section className={`${styles.card} ${local.calendar}`} aria-label="Agenda">
          <div className={local.calendarHead}>
            <h2 className={local.month}>{formatMonth(month)}</h2>
            <div className={local.nav}>
              <button type="button" className={local.round} aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
                <Chevron direction="left" />
              </button>
              <button type="button" className={local.todayButton} onClick={() => setMonth(`${today.slice(0, 7)}-01`)}>
                Today
              </button>
              <button type="button" className={local.round} aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
                <Chevron direction="right" />
              </button>
            </div>
          </div>

          <div className={local.weekdays} aria-hidden="true">
            {WEEKDAYS.map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>

          <div className={local.grid}>
            {cells.map((date, index) => {
              const items = byDate.get(date) ?? [];
              const attributes = {
                className: local.cell,
                "data-today": date === today ? "" : undefined,
                "data-outside": date.slice(0, 7) !== month.slice(0, 7) ? "" : undefined,
              };
              const dayNumber = <span className={local.dayNumber}>{Number(date.slice(8))}</span>;

              // A day with nothing booked: pressing it adds a booking on that date.
              if (items.length === 0) {
                return (
                  <button key={date} type="button" {...attributes} aria-label={`Add a booking on ${formatLongDate(date)}`} onClick={() => openAdd(date)}>
                    {dayNumber}
                  </button>
                );
              }

              // Sand and ink while something on the day is still to do; otherwise green if any of it was done; red when all of it was canceled.
              const state = items.some((item) => item.state === "booked") ? "booked" : items.some((item) => item.state === "done") ? "done" : "canceled";
              return (
                <button
                  key={date}
                  type="button"
                  {...attributes}
                  data-state={state}
                  aria-label={`${formatLongDate(date)}: ${items.map((item) => `${item.name}${item.state === "booked" ? "" : ` (${item.state})`}`).join(", ")}`}
                  onClick={() => setDetail({ date, open: true })}
                >
                  {dayNumber}
                  <span className={local.lanes}>
                    {Array.from({ length: Math.min(LANES_SHOWN, Math.max(...items.map((item) => laneOf.get(item.id) ?? 0)) + 1) }, (_, lane) => {
                      const booking = items.find((item) => laneOf.get(item.id) === lane);
                      if (!booking) return <span key={lane} className={local.slot} />;
                      // A booking over several days is one bar: each day draws its part, reaching into the days either side of it
                      // (but not past the end of the week), and the name is written once, where the bar starts in the week.
                      const column = index % 7;
                      const joinsBefore = column > 0 && isOn(booking, addDays(date, -1));
                      const joinsAfter = column < 6 && isOn(booking, addDays(date, 1));
                      let span = 1;
                      while (column + span <= 6 && isOn(booking, addDays(date, span))) span++;
                      return (
                        <span key={lane} className={local.slot}>
                          <span
                            className={local.bar}
                            data-state={booking.state}
                            data-before={joinsBefore ? "" : undefined}
                            data-after={joinsAfter ? "" : undefined}
                          />
                          {!joinsBefore && (
                            <span className={local.barName} data-state={booking.state} style={{ "--span": span } as CSSProperties}>
                              {booking.name}
                            </span>
                          )}
                        </span>
                      );
                    })}
                    {items.filter((item) => (laneOf.get(item.id) ?? 0) >= LANES_SHOWN).length > 0 && (
                      <span className={local.more}>+{items.filter((item) => (laneOf.get(item.id) ?? 0) >= LANES_SHOWN).length} more</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <ul className={local.legend} aria-label="Key">
            <li>
              <span className={local.dot} data-state="booked" aria-hidden="true" />
              Booked
            </li>
            <li>
              <span className={local.dot} data-state="done" aria-hidden="true" />
              Done
            </li>
            <li>
              <span className={local.dot} data-state="canceled" aria-hidden="true" />
              Canceled
            </li>
          </ul>
        </section>
      )}

      <DashDialog
        open={Boolean(detail?.open && dayBookings.length > 0)}
        onClose={close}
        title={detail ? formatLongDate(detail.date) : "Bookings"}
        description={dayBookings.length > 1 ? `${dayBookings.length} bookings on this day.` : undefined}
      >
        <ul className={local.bookings}>
          {dayBookings.map((booking) => (
            <li key={booking.id}>
              <BookingDetails booking={booking} />
            </li>
          ))}
        </ul>
      </DashDialog>

      <DashDialog
        open={Boolean(listDetail?.open && listSelected)}
        onClose={closeListDetail}
        title={listSelected?.name ?? "Booking"}
        description={listSelected ? describeDays(listSelected.dates, formatLongDate) : undefined}
      >
        {listSelected && <BookingDetails booking={listSelected} hideName />}
      </DashDialog>

      <DashDialog
        open={Boolean(adding?.open)}
        onClose={closeAdd}
        title="Add a booking"
        description="A work date the studio adds itself, with what a client's request form asks for. It goes straight on the agenda."
      >
        {adding && (
          <AddBookingForm
            key={adding.key}
            defaultDate={adding.date}
            onClose={closeAdd}
            onAdded={(date) => {
              closeAdd();
              // Show the month it landed in.
              setMonth(`${date.slice(0, 7)}-01`);
            }}
          />
        )}
      </DashDialog>
    </div>
  );
}

function Chevron({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={direction === "left" ? "m15 6-6 6 6 6" : "m9 6 6 6-6 6"} />
    </svg>
  );
}

/* ----------------------------------------------------------------- A booking */

function Detail({ term, children, wide }: { term: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`${board.detail} ${wide ? board.detailWide : ""}`}>
      <dt>{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/**
 * One row of the list, laid out like a row of the Requests list: the name and what it is for, then (while it is
 * still to do) Done and Cancel, or how it ended, then Details.
 */
function BookingRow({ booking, onOpen }: { booking: ScheduleBooking; onOpen: () => void }) {
  const summary = [booking.sessionType && sessionLabel(booking.sessionType), describeDays(booking.dates, formatShortDate), describeTime(booking.timeSlot)]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className={board.row}>
      <div className={board.text}>
        <span className={board.name}>{booking.name}</span>
        <span className={board.summary}>{summary}</span>
      </div>
      <div className={`${styles.btnRow} ${board.actions}`}>
        {booking.state === "booked" ? (
          <>
            <form action={setReservationStatus}>
              <input type="hidden" name="id" value={booking.id} />
              <input type="hidden" name="status" value="canceled" />
              <button type="submit" className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`}>
                Cancel
              </button>
            </form>
            <form action={setReservationDone}>
              <input type="hidden" name="id" value={booking.id} />
              <input type="hidden" name="done" value="1" />
              <button type="submit" className={`${styles.btn} ${styles.btnSmall} ${styles.btnPrimary}`}>
                Done
              </button>
            </form>
          </>
        ) : (
          <span className={styles.pill} data-tone={TONE[booking.state]}>
            {STATE_LABEL[booking.state]}
          </span>
        )}
        <button
          type="button"
          className={`${styles.btn} ${styles.btnSmall}`}
          onClick={onOpen}
          aria-haspopup="dialog"
          aria-label={`Details of ${booking.name}'s booking`}
        >
          Details
        </button>
      </div>
    </li>
  );
}

/** One booking: what it is, and, while it is still to do, the two things to do about it. `hideName` when the dialog's title already says it. */
function BookingDetails({ booking, hideName }: { booking: ScheduleBooking; hideName?: boolean }) {
  const poses = posesOf(booking.poses);
  const { state } = booking;
  const telHref = `tel:${booking.phone.replace(/[^\d+]/g, "")}`;

  return (
    <div className={local.booking}>
      <div className={local.bookingHead}>
        {!hideName && <h3 className={local.bookingName}>{booking.name}</h3>}
        <span className={local.tag} data-state={state}>
          {STATE_LABEL[state]}
        </span>
      </div>

      <dl className={board.details}>
        {booking.phone && (
          <Detail term="Phone">
            <a href={telHref} className={board.link}>
              {booking.phone}
            </a>
          </Detail>
        )}
        {/* Reservations made before the form asked for a phone number and an address have an email instead. */}
        {booking.email && (
          <Detail term="Email">
            <a href={`mailto:${booking.email}`} className={board.link}>
              {booking.email}
            </a>
          </Detail>
        )}
        {booking.sessionType && <Detail term="Session">{sessionLabel(booking.sessionType)}</Detail>}
        <Detail term={booking.dates.length === 1 ? "Date" : "Dates"}>{describeDays(booking.dates, formatLongDate)}</Detail>
        <Detail term="Time">{describeTime(booking.timeSlot)}</Detail>
        {booking.address && <Detail term="Address">{booking.address}</Detail>}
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
        {booking.notes && (
          <Detail term="Notes" wide>
            <p className={board.message}>{booking.notes}</p>
          </Detail>
        )}
      </dl>

      {state === "canceled" ? (
        <p className={local.canceledNote}>This booking was canceled. Its days are free again. It can be accepted again from Requests.</p>
      ) : (
        <div className={`${styles.btnRow} ${board.modalActions}`}>
          {state === "done" ? (
            // A session marked done by mistake can be taken back.
            <form action={setReservationDone}>
              <input type="hidden" name="id" value={booking.id} />
              <input type="hidden" name="done" value="0" />
              <button type="submit" className={styles.btn}>
                Not done yet
              </button>
            </form>
          ) : (
            <>
              <form action={setReservationStatus}>
                <input type="hidden" name="id" value={booking.id} />
                <input type="hidden" name="status" value="canceled" />
                <button type="submit" className={`${styles.btn} ${styles.btnDanger}`}>
                  Cancel booking
                </button>
              </form>
              <form action={setReservationDone}>
                <input type="hidden" name="id" value={booking.id} />
                <input type="hidden" name="done" value="1" />
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  Done
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ Add a booking */

/** What a client's request form asks for (the days, name, phone, address, notes, poses), filled in by the studio. Saved accepted, so it is on the agenda at once. */
function AddBookingForm({ defaultDate, onClose, onAdded }: { defaultDate: string; onClose: () => void; onAdded: (date: string) => void }) {
  const [result, action, pending] = useActionState(addBookingAction, null);
  // Kept in state, so the form can say which month to show once the booking is saved (the form is reset by then).
  const [from, setFrom] = useState(defaultDate);
  const added = useEffectEvent(() => onAdded(from));

  useEffect(() => {
    if (result?.ok) added();
  }, [result]);

  return (
    <form className={styles.form} action={action}>
      <div className={styles.row}>
        <div className={styles.field}>
          <label htmlFor="booking-from" className="mono eyebrow">
            Date
          </label>
          <input id="booking-from" name="from" type="date" className={styles.control} required value={from} onChange={(event) => setFrom(event.target.value)} />
        </div>
        <div className={styles.field}>
          <label htmlFor="booking-to" className="mono eyebrow">
            Last day (optional)
          </label>
          <input id="booking-to" name="to" type="date" className={styles.control} min={from} />
        </div>
      </div>

      <div className={styles.row}>
        <div className={styles.field}>
          <label htmlFor="booking-name" className="mono eyebrow">
            Name
          </label>
          <input id="booking-name" name="name" className={styles.control} maxLength={120} required autoComplete="off" autoFocus />
        </div>
        <div className={styles.field}>
          <label htmlFor="booking-phone" className="mono eyebrow">
            Phone
          </label>
          <input id="booking-phone" name="phone" type="tel" className={styles.control} maxLength={30} placeholder="22 345 678" required autoComplete="off" />
        </div>
      </div>

      <div className={styles.field}>
        <label htmlFor="booking-address" className="mono eyebrow">
          Address
        </label>
        <input id="booking-address" name="address" className={styles.control} maxLength={200} required autoComplete="off" />
      </div>

      <div className={styles.field}>
        <label htmlFor="booking-notes" className="mono eyebrow">
          Notes (optional)
        </label>
        <textarea id="booking-notes" name="notes" className={`${styles.control} ${styles.textarea}`} maxLength={2000} />
      </div>

      <fieldset className={`${styles.field} ${local.poseField}`}>
        <legend className="mono eyebrow">Poses (optional)</legend>
        <div className={local.poseGrid}>
          {POSES.map((pose) => (
            <label key={pose.id} className={local.poseOption}>
              <input type="checkbox" name="poses" value={pose.id} className={local.poseCheck} />
              <span className={local.poseArt}>
                <Image src={poseSrc(pose.id)} alt="" fill sizes="64px" className={local.poseImage} />
              </span>
              <span className={local.poseName}>{pose.title}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {result && !result.ok && (
        <p role="alert" className={styles.alert}>
          {result.error}
        </p>
      )}

      <div className={styles.formActions}>
        <button type="button" className={styles.btn} onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={pending}>
          {pending ? "Adding…" : "Add to the agenda"}
        </button>
      </div>
    </form>
  );
}

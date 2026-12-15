"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useEffectEvent, useMemo, useState, useSyncExternalStore } from "react";
import { deleteEventAction, saveEventAction, toggleEventDoneAction, type FormResult } from "@/app/admin/actions";
import { addDays, addMonths, daysInMonth, formatLongDate, formatMonth, formatShortDate, localISO, parseISO, weekdayOf } from "@/lib/availability";
import type { ScheduleData } from "@/lib/dal";
import { EVENT_KINDS, STAGES, type Client, type EventKind, type ScheduleEvent } from "@/lib/dashboard";
import DashDialog from "./DashDialog";
import styles from "./Dash.module.css";
import local from "./ScheduleBoard.module.css";

type Kind = EventKind | "booking" | "session";

/** One line of the schedule: an entry the studio made, or a booking or session that exists elsewhere. */
type Item = {
  key: string;
  date: string;
  /** "HH:MM", or "" for an all-day item. */
  start: string;
  end: string;
  kind: Kind;
  title: string;
  /** The client, the place, or what it is. */
  meta: string;
  notes: string;
  done: boolean;
  /** Set for the studio's own entries, which can be edited. */
  event?: ScheduleEvent;
  /** Set for the others: where to manage them. */
  href?: string;
};

const KIND_LABEL: Record<Kind, string> = {
  ...(Object.fromEntries(EVENT_KINDS.map((kind) => [kind.id, kind.label])) as Record<EventKind, string>),
  booking: "Booking",
  session: "Session",
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// A booking without a time is one the visitor only gave a day for: the time is agreed with them afterwards.
const timeLabel = (item: Pick<Item, "kind" | "start" | "end">) =>
  !item.start ? (item.kind === "booking" ? "Time to agree" : "All day") : item.end ? `${item.start} – ${item.end}` : item.start;
const byTime = (a: Item, b: Item) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title);

type Editing = { event: ScheduleEvent | null; date: string } | null;

export default function ScheduleBoard({ today: serverToday, events, bookings, sessions, clients }: ScheduleData) {
  // The server's date (UTC) while the page loads, then the date where the studio is.
  const today = useSyncExternalStore(
    () => () => {},
    () => localISO(new Date()),
    () => serverToday,
  );

  const [month, setMonth] = useState(`${serverToday.slice(0, 7)}-01`);
  const [selected, setSelected] = useState(serverToday);
  const [editing, setEditing] = useState<Editing>(null);
  const [removing, setRemoving] = useState<ScheduleEvent | null>(null);

  const clientName = useMemo(() => new Map(clients.map((client) => [client.id, client.name])), [clients]);

  // Every item, grouped by day.
  const byDate = useMemo(() => {
    const map = new Map<string, Item[]>();
    const add = (item: Item) => {
      const list = map.get(item.date);
      if (list) list.push(item);
      else map.set(item.date, [item]);
    };

    for (const event of events) {
      add({
        key: `event:${event.id}`,
        date: event.date,
        start: event.start,
        end: event.end,
        kind: event.kind,
        title: event.title,
        meta: [clientName.get(event.clientId), event.place].filter(Boolean).join(" · "),
        notes: event.notes,
        done: event.done,
        event,
      });
    }
    for (const booking of bookings) {
      add({
        // A reservation for several days appears once on each of them.
        key: `booking:${booking.id}:${booking.date}`,
        date: booking.date,
        start: booking.start,
        end: booking.end,
        kind: "booking",
        title: booking.name,
        meta: "Confirmed reservation",
        notes: "",
        done: false,
        href: "/admin/requests",
      });
    }
    for (const session of sessions) {
      add({
        key: `session:${session.id}`,
        date: session.date,
        start: "",
        end: "",
        kind: "session",
        title: session.title,
        meta: [session.client, STAGES.find((stage) => stage.id === session.stage)?.label].filter(Boolean).join(" · "),
        notes: "",
        done: false,
        href: "/admin/works",
      });
    }
    for (const list of map.values()) list.sort(byTime);
    return map;
  }, [events, bookings, sessions, clientName]);

  // The next things to do, from today on: what is not yet done.
  const upcoming = useMemo(
    () =>
      [...byDate.entries()]
        .filter(([date]) => date >= today)
        .sort(([a], [b]) => a.localeCompare(b))
        .flatMap(([, list]) => list.filter((item) => !item.done))
        .slice(0, 8),
    [byDate, today],
  );

  // The weeks of the month shown, Monday first, padded with the days of the months either side.
  const parsed = parseISO(month);
  const cells = useMemo(() => {
    if (!parsed) return [];
    const offset = (weekdayOf(month) + 6) % 7;
    const weeks = Math.ceil((offset + daysInMonth(parsed.y, parsed.m)) / 7);
    const first = addDays(month, -offset);
    return Array.from({ length: weeks * 7 }, (_, index) => addDays(first, index));
  }, [month, parsed]);

  const goTo = (date: string) => {
    setSelected(date);
    setMonth(`${date.slice(0, 7)}-01`);
  };

  const dayItems = byDate.get(selected) ?? [];

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.headText}>
          <p className="mono eyebrow">Studio</p>
          <h1 className={styles.title}>Schedule</h1>
          <p className={styles.sub}>
            Your shoots, edits, calls and deliveries in one calendar. Confirmed bookings and your clients’ sessions appear here too.
          </p>
        </div>
        <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => setEditing({ event: null, date: selected })}>
          Add to schedule
        </button>
      </header>

      <div className={local.layout}>
        <section className={`${styles.card} ${local.calendar}`} aria-label="Calendar">
          <div className={local.calendarHead}>
            <h2 className={local.month}>{formatMonth(month)}</h2>
            <div className={local.nav}>
              <button type="button" className={local.round} aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
                <Chevron direction="left" />
              </button>
              <button type="button" className={`mono ${local.todayButton}`} onClick={() => goTo(today)}>
                Today
              </button>
              <button type="button" className={local.round} aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
                <Chevron direction="right" />
              </button>
            </div>
          </div>

          <div className={`mono ${local.weekdays}`} aria-hidden="true">
            {WEEKDAYS.map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>

          <div className={local.grid}>
            {cells.map((date) => {
              const items = byDate.get(date) ?? [];
              const open = items.filter((item) => !item.done);
              return (
                <button
                  key={date}
                  type="button"
                  className={local.cell}
                  data-today={date === today ? "" : undefined}
                  data-selected={date === selected ? "" : undefined}
                  data-outside={date.slice(0, 7) !== month.slice(0, 7) ? "" : undefined}
                  aria-pressed={date === selected}
                  aria-label={`${formatLongDate(date)}, ${items.length === 0 ? "nothing planned" : `${items.length} ${items.length === 1 ? "entry" : "entries"}`}`}
                  onClick={() => setSelected(date)}
                >
                  <span className={local.dayNumber}>{Number(date.slice(8))}</span>
                  <span className={local.chips}>
                    {open.slice(0, 2).map((item) => (
                      <span key={item.key} className={local.chip} data-kind={item.kind}>
                        {item.title}
                      </span>
                    ))}
                    {open.length > 2 && <span className={`mono ${local.more}`}>+{open.length - 2} more</span>}
                  </span>
                  {/* On a phone the cell is too small for words: just a dot for each entry. */}
                  <span className={local.dots} aria-hidden="true">
                    {items.slice(0, 4).map((item) => (
                      <span key={item.key} className={local.dot} data-kind={item.kind} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>

          <ul className={`mono ${local.legend}`} aria-label="Key">
            {(Object.keys(KIND_LABEL) as Kind[]).map((kind) => (
              <li key={kind}>
                <span className={local.dot} data-kind={kind} aria-hidden="true" />
                {KIND_LABEL[kind]}
              </li>
            ))}
          </ul>
        </section>

        <aside className={`${styles.card} ${local.day}`} aria-label="Selected day">
          <div className={local.dayHead}>
            <div>
              <p className="mono eyebrow">{selected === today ? "Today" : "Selected day"}</p>
              <h2 className={local.dayTitle}>{formatLongDate(selected)}</h2>
            </div>
            <button type="button" className={`${styles.btn} ${styles.btnSmall}`} onClick={() => setEditing({ event: null, date: selected })}>
              Add
            </button>
          </div>

          {dayItems.length === 0 ? (
            <p className={local.nothing}>Nothing planned. Use “Add” to put something on this day.</p>
          ) : (
            <ul className={local.items}>
              {dayItems.map((item) => (
                <li key={item.key} className={local.item} data-kind={item.kind} data-done={item.done ? "" : undefined}>
                  <div className={local.itemHead}>
                    <span className={`mono ${local.time}`}>{timeLabel(item)}</span>
                    <span className={`mono ${local.kind}`} data-kind={item.kind}>
                      {KIND_LABEL[item.kind]}
                    </span>
                  </div>
                  <p className={local.itemTitle}>{item.title}</p>
                  {item.meta && <p className={local.itemMeta}>{item.meta}</p>}
                  {item.notes && <p className={local.itemNotes}>{item.notes}</p>}

                  <div className={`${styles.btnRow} ${local.itemActions}`}>
                    {item.event ? (
                      <>
                        <form action={toggleEventDoneAction}>
                          <input type="hidden" name="id" value={item.event.id} />
                          <button type="submit" className={`${styles.btn} ${styles.btnSmall}`}>
                            {item.done ? "Mark as not done" : "Mark as done"}
                          </button>
                        </form>
                        <button type="button" className={`${styles.btn} ${styles.btnSmall}`} onClick={() => setEditing({ event: item.event ?? null, date: item.date })}>
                          Edit
                        </button>
                        <button type="button" className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`} onClick={() => setRemoving(item.event ?? null)}>
                          Delete
                        </button>
                      </>
                    ) : (
                      item.href && (
                        <Link href={item.href} className={`${styles.btn} ${styles.btnSmall}`}>
                          {item.kind === "booking" ? "Open requests" : "Open works"}
                        </Link>
                      )
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>

      <section className={styles.section} aria-labelledby="coming-up">
        <div className={styles.sectionHead}>
          <h2 id="coming-up" className={styles.h2}>
            Coming up
          </h2>
        </div>
        {upcoming.length === 0 ? (
          <div className={`${styles.card} ${styles.empty}`}>
            <p className={styles.emptyTitle}>All clear</p>
            <p className={styles.emptyText}>Nothing is waiting from today on. Add a shoot, an edit or a delivery to plan ahead.</p>
          </div>
        ) : (
          <ul className={`${styles.card} ${local.upcoming}`}>
            {upcoming.map((item) => (
              <li key={item.key}>
                <button type="button" className={local.upcomingRow} onClick={() => goTo(item.date)}>
                  <span className={`mono ${local.upcomingDate}`}>{item.date === today ? "Today" : formatShortDate(item.date)}</span>
                  <span className={local.dot} data-kind={item.kind} aria-hidden="true" />
                  <span className={local.upcomingText}>
                    <span className={local.upcomingTitle}>{item.title}</span>
                    <span className={local.upcomingMeta}>
                      {[KIND_LABEL[item.kind], item.meta].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className={`mono ${local.upcomingTime}`}>{timeLabel(item)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <DashDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.event ? "Edit entry" : "Add to the schedule"}
        description="A shoot, an edit, a call or a deadline. Add a time, or leave it all day."
      >
        {editing && (
          <EventForm
            key={editing.event?.id ?? `new-${editing.date}`}
            event={editing.event}
            defaultDate={editing.date}
            clients={clients}
            onClose={() => setEditing(null)}
            onSaved={(date) => goTo(date)}
          />
        )}
      </DashDialog>

      <DashDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title="Delete this entry?"
        description={removing ? `“${removing.title}” on ${formatLongDate(removing.date)} is removed from your schedule.` : undefined}
      >
        {removing && (
          <form
            className={styles.form}
            action={async (formData) => {
              await deleteEventAction(formData);
              setRemoving(null);
            }}
          >
            <input type="hidden" name="id" value={removing.id} />
            <div className={styles.formActions}>
              <button type="button" className={styles.btn} onClick={() => setRemoving(null)}>
                Keep it
              </button>
              <button type="submit" className={`${styles.btn} ${styles.btnDark}`}>
                Delete entry
              </button>
            </div>
          </form>
        )}
      </DashDialog>
    </div>
  );
}

function Chevron({ direction }: { direction: "left" | "right" }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={direction === "left" ? "m15 6-6 6 6 6" : "m9 6 6 6-6 6"} />
    </svg>
  );
}

/* ------------------------------------------------------------------ Form */

function EventForm({
  event,
  defaultDate,
  clients,
  onClose,
  onSaved,
}: {
  event: ScheduleEvent | null;
  defaultDate: string;
  clients: Client[];
  onClose: () => void;
  onSaved: (date: string) => void;
}) {
  const [result, action, pending] = useActionState<FormResult, FormData>(saveEventAction, null);
  const [allDay, setAllDay] = useState(event ? event.start === "" : false);
  const [date, setDate] = useState(event?.date ?? defaultDate);

  const finish = useEffectEvent(() => {
    onSaved(date);
    onClose();
  });
  useEffect(() => {
    if (result?.ok) finish();
  }, [result]);

  return (
    // Sent through a transition rather than `action={…}`: React empties a form after its action runs, which
    // would wipe the fields whenever the server turns the entry down.
    <form
      className={styles.form}
      onSubmit={(submitEvent) => {
        submitEvent.preventDefault();
        const data = new FormData(submitEvent.currentTarget);
        startTransition(() => action(data));
      }}
    >
      {event && <input type="hidden" name="id" value={event.id} />}

      <div className={styles.field}>
        <label htmlFor="event-title" className="mono eyebrow">
          Title
        </label>
        <input id="event-title" name="title" className={styles.control} maxLength={120} defaultValue={event?.title ?? ""} required autoComplete="off" placeholder="Wedding shoot, Hammamet" />
      </div>

      <div className={styles.row}>
        <div className={styles.field}>
          <label htmlFor="event-kind" className="mono eyebrow">
            Type
          </label>
          <select id="event-kind" name="kind" className={styles.control} defaultValue={event?.kind ?? "shoot"}>
            {EVENT_KINDS.map((kind) => (
              <option key={kind.id} value={kind.id}>
                {kind.label}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <label htmlFor="event-date" className="mono eyebrow">
            Date
          </label>
          <input id="event-date" name="date" type="date" className={styles.control} value={date} onChange={(changed) => setDate(changed.target.value)} required />
        </div>
      </div>

      <div className={local.timeRow}>
        <div className={styles.field}>
          <label htmlFor="event-start" className="mono eyebrow">
            Starts
          </label>
          <input id="event-start" name="start" type="time" className={styles.control} defaultValue={event?.start || "09:00"} disabled={allDay} required={!allDay} />
        </div>
        <div className={styles.field}>
          <label htmlFor="event-end" className="mono eyebrow">
            Ends <span style={{ textTransform: "none", opacity: 0.7 }}>(optional)</span>
          </label>
          <input id="event-end" name="end" type="time" className={styles.control} defaultValue={event?.end ?? ""} disabled={allDay} />
        </div>
        <label className={local.check}>
          <input type="checkbox" name="allDay" checked={allDay} onChange={(changed) => setAllDay(changed.target.checked)} />
          <span>All day</span>
        </label>
      </div>

      <div className={styles.row}>
        <div className={styles.field}>
          <label htmlFor="event-client" className="mono eyebrow">
            Client <span style={{ textTransform: "none", opacity: 0.7 }}>(optional)</span>
          </label>
          <select id="event-client" name="clientId" className={styles.control} defaultValue={event?.clientId ?? ""}>
            <option value="">No client</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
                {client.company ? ` · ${client.company}` : ""}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <label htmlFor="event-place" className="mono eyebrow">
            Place <span style={{ textTransform: "none", opacity: 0.7 }}>(optional)</span>
          </label>
          <input id="event-place" name="place" className={styles.control} maxLength={120} defaultValue={event?.place ?? ""} autoComplete="off" />
        </div>
      </div>

      <div className={styles.field}>
        <label htmlFor="event-notes" className="mono eyebrow">
          Notes <span style={{ textTransform: "none", opacity: 0.7 }}>(optional)</span>
        </label>
        <textarea id="event-notes" name="notes" className={`${styles.control} ${styles.textarea}`} maxLength={1000} defaultValue={event?.notes ?? ""} />
      </div>

      {event && (
        <label className={local.check}>
          <input type="checkbox" name="done" defaultChecked={event.done} />
          <span>Done</span>
        </label>
      )}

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
          {pending ? "Saving…" : event ? "Save changes" : "Add to schedule"}
        </button>
      </div>
    </form>
  );
}

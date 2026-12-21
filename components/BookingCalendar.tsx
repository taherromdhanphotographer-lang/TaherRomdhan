"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  DAY_CAPACITY,
  addDays,
  addMonths,
  dateFormats,
  daysInMonth,
  earliestBookable,
  getDayStatus,
  latestBookable,
  weekdayOf,
  type DayRange,
  type DayStatus,
} from "@/lib/availability";
import { fill } from "@/lib/i18n/format";
import { useI18n } from "./I18nProvider";
import styles from "./BookingCalendar.module.css";

type BookingCalendarProps = {
  /** Today (ISO), according to the visitor's clock. */
  today: string;
  /** The days chosen so far: an interval, or a single day (the same day twice). */
  range: DayRange | null;
  /** The first day is chosen and the last is awaited: the days after it preview the interval. */
  picking: boolean;
  /** How many reservations hold each day. Each day takes `DAY_CAPACITY`, so a day with one reads "1/2". */
  booked: Readonly<Record<string, number>>;
  /** A click on a day that can be booked (the parent decides what it means for the interval). */
  onPick: (iso: string) => void;
};

/** Mondays-first month grid. Each day shows whether it can be booked. */
export default function BookingCalendar({ today, range, picking, booked, onPick }: BookingCalendarProps) {
  const { locale, dir, t } = useI18n();
  const text = t.booking.calendar;
  const rtl = dir === "rtl";
  const format = useMemo(() => dateFormats(locale), [locale]);

  /** What a screen reader hears after the date. */
  const describe = (status: DayStatus, held: number): string => {
    switch (status) {
      case "open":
        return held > 0 ? fill(text.dayHalf, { held, n: DAY_CAPACITY }) : text.dayAvailable;
      case "full":
        return text.dayFull;
      case "closed":
        return text.dayClosed;
      default:
        return text.dayUnavailable;
    }
  };

  const min = earliestBookable(today);
  const max = latestBookable(today);

  const [month, setMonth] = useState((range?.from ?? min).slice(0, 7));
  // The one day in the grid that is in the tab order (arrow keys move it).
  const [cursor, setCursor] = useState(range?.from ?? min);
  // The day under the pointer (or focus) while the last day is awaited: it previews the interval.
  const [hover, setHover] = useState<string | null>(null);
  const moveFocus = useRef(false);
  const gridRef = useRef<HTMLDivElement>(null);

  const focusDay = cursor.startsWith(month) ? cursor : `${month}-01`;
  const [year, monthNumber] = month.split("-").map(Number);
  const leading = (weekdayOf(`${month}-01`) + 6) % 7;
  const count = daysInMonth(year, monthNumber);
  const atFirstMonth = month <= min.slice(0, 7);
  const atLastMonth = month >= max.slice(0, 7);

  // After an arrow key changed the cursor, move real focus to that day once it is rendered.
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    gridRef.current?.querySelector<HTMLElement>(`[data-date="${focusDay}"]`)?.focus();
  }, [focusDay, month]);

  const goToMonth = (delta: number) => {
    const next = addMonths(`${month}-01`, delta).slice(0, 7);
    if (next < min.slice(0, 7) || next > max.slice(0, 7)) return;
    setMonth(next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const column = (weekdayOf(focusDay) + 6) % 7;
    let target: string | null = null;
    // The arrow keys follow what is on screen: when the week runs right to left, the left arrow is the next day.
    const step = rtl ? -1 : 1;
    if (event.key === "ArrowLeft") target = addDays(focusDay, -step);
    else if (event.key === "ArrowRight") target = addDays(focusDay, step);
    else if (event.key === "ArrowUp") target = addDays(focusDay, -7);
    else if (event.key === "ArrowDown") target = addDays(focusDay, 7);
    else if (event.key === "Home") target = addDays(focusDay, -column);
    else if (event.key === "End") target = addDays(focusDay, 6 - column);
    else if (event.key === "PageUp") target = addMonths(focusDay, -1);
    else if (event.key === "PageDown") target = addMonths(focusDay, 1);
    if (!target) return;

    event.preventDefault();
    // Stay inside the months the calendar can show.
    if (target.slice(0, 7) < min.slice(0, 7) || target.slice(0, 7) > max.slice(0, 7)) return;
    moveFocus.current = true;
    setMonth(target.slice(0, 7));
    setCursor(target);
  };

  return (
    <div className={styles.calendar}>
      <div className={styles.head}>
        <h3 className={styles.month} aria-live="polite">
          {format.month(month)}
        </h3>
        <div className={styles.nav}>
          <button
            type="button"
            className={styles.navButton}
            aria-label={text.previousMonth}
            disabled={atFirstMonth}
            onClick={() => goToMonth(-1)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={rtl ? "m9 6 6 6-6 6" : "m15 6-6 6 6 6"} />
            </svg>
          </button>
          <button
            type="button"
            className={styles.navButton}
            aria-label={text.nextMonth}
            disabled={atLastMonth}
            onClick={() => goToMonth(1)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={rtl ? "m15 6-6 6 6 6" : "m9 6 6 6-6 6"} />
            </svg>
          </button>
        </div>
      </div>

      <div className={`mono ${styles.weekdays}`} aria-hidden="true">
        {text.weekdays.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>

      {/* Keyed by month, so the grid fades in again each time the month changes. */}
      <div
        key={month}
        ref={gridRef}
        className={styles.grid}
        role="group"
        aria-label={format.month(month)}
        onKeyDown={onKeyDown}
        onMouseLeave={() => setHover(null)}
      >
        {Array.from({ length: leading }, (_, index) => (
          <span key={`lead-${index}`} aria-hidden="true" />
        ))}

        {Array.from({ length: count }, (_, index) => {
          const iso = `${month}-${String(index + 1).padStart(2, "0")}`;
          const held = booked[iso] ?? 0;
          const status = getDayStatus(iso, today, held);
          const selectable = status === "open";
          const inRange = range !== null && iso >= range.from && iso <= range.to;
          const isEdge = range !== null && (iso === range.from || iso === range.to);
          // While the last day is awaited, the days between the first one and the pointer show the interval.
          const previewing = picking && range !== null && hover !== null && iso > range.from && iso <= hover;
          // Only days that can be booked show how many places are taken.
          const counted = held > 0 && (status === "open" || status === "full");
          return (
            <button
              key={iso}
              type="button"
              className={styles.day}
              data-date={iso}
              data-status={status}
              data-held={counted ? Math.min(held, DAY_CAPACITY) : undefined}
              data-selected={isEdge ? "" : undefined}
              data-between={inRange && !isEdge ? "" : undefined}
              data-preview={previewing && !inRange ? "" : undefined}
              aria-pressed={inRange}
              // Unavailable days stay focusable, so a screen reader can say why they are unavailable.
              aria-disabled={!selectable}
              tabIndex={iso === focusDay ? 0 : -1}
              aria-label={fill(inRange ? text.daySelectedLabel : text.dayLabel, { date: format.long(iso), state: describe(status, held) })}
              onClick={() => {
                setCursor(iso);
                if (selectable) onPick(iso);
              }}
              onMouseEnter={() => picking && selectable && setHover(iso)}
              onFocus={() => picking && selectable && setHover(iso)}
            >
              <span className={styles.number}>{index + 1}</span>
              {counted ? (
                <span className={`mono ${styles.count}`} aria-hidden="true">
                  {Math.min(held, DAY_CAPACITY)}/{DAY_CAPACITY}
                </span>
              ) : (
                <span className={styles.dot} aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      <ul className={`mono ${styles.legend}`} aria-label={text.key}>
        <li data-status="open">
          <span className={styles.swatch} aria-hidden="true" /> {text.available}
        </li>
        <li data-status="half">
          <span className={styles.swatch} aria-hidden="true" /> {fill(text.half, { n: DAY_CAPACITY })}
        </li>
        <li data-status="full">
          <span className={styles.swatch} aria-hidden="true" /> {text.full}
        </li>
      </ul>
    </div>
  );
}

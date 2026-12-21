"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import {
  MAX_BOOKING_DAYS,
  NOTHING_PICKED,
  dateFormats,
  describeDays,
  localISO,
  pickDay,
  runsOf,
  type PickMode,
  type Picked,
  type PickProblem,
} from "@/lib/availability";
import { isValidAddress, isValidPhone } from "@/lib/booking";
import { fill, plural } from "@/lib/i18n/format";
import type { Dictionary } from "@/lib/i18n/types";
import { posesOf, poseSrc, type Pose, type PoseGroup } from "@/lib/poses";
import BookingCalendar from "./BookingCalendar";
import { useI18n } from "./I18nProvider";
import PoseSwiper, { type Swipe } from "./PoseSwiper";
import styles from "./BookingDialog.module.css";

/** The dialog's id, so the button that opens it can point at it (aria-controls). */
export const BOOKING_DIALOG_ID = "booking-dialog";

type Step = 1 | 2 | 3 | 4;

/** The step where the request is sent: the last one before the confirmation. */
const LAST_INPUT_STEP: Step = 3;

/** The steps of the progress bar, with the key of each one's name in the dictionary. */
const STEPS = [
  { step: 1, key: "date" },
  { step: 2, key: "details" },
  { step: 3, key: "poses" },
  { step: 4, key: "done" },
] as const;

/** How many pictures the confirmation shows before it says "+ n more". */
const DONE_THUMBS = 8;

type Fields = { name: string; address: string; phone: string; notes: string };
type Errors = Partial<Record<keyof Fields, string>>;

const EMPTY_FIELDS: Fields = { name: "", address: "", phone: "", notes: "" };

function validate(fields: Fields, messages: Dictionary["booking"]["validation"]): Errors {
  const errors: Errors = {};
  if (!fields.name.trim()) errors.name = messages.name;
  if (!isValidPhone(fields.phone.trim())) errors.phone = messages.phone;
  if (!isValidAddress(fields.address)) errors.address = messages.address;
  return errors;
}

/** How many confirmed reservations each day has, from the server; null when it cannot be read. */
async function fetchBooked(): Promise<Record<string, number> | null> {
  try {
    const response = await fetch("/api/availability", { cache: "no-store" });
    if (!response.ok) return null;
    const data: { booked?: Record<string, number> } = await response.json();
    return data.booked ?? {};
  } catch {
    return null;
  }
}

function Icon({ path, size = 20 }: { path: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} />
    </svg>
  );
}

/* ------------------------------------------------------------ The flow */

function BookingFlow({ onClose }: { onClose: () => void }) {
  const { locale, dir, t } = useI18n();
  const text = t.booking;
  const format = useMemo(() => dateFormats(locale), [locale]);
  /** "3 days", in the page's language. */
  const daysLabel = useCallback((count: number) => plural(text.days, count, locale), [text.days, locale]);
  /** A pose's title in the page's language (English uses the one in lib/poses.ts). */
  const titleOf = (pose: Pose) => text.swiper.titles[pose.id] ?? pose.title;
  const uid = useId();
  // Only ever rendered in the browser (after the button is pressed), so reading the clock is safe.
  const [today] = useState(() => localISO(new Date()));
  const [step, setStep] = useState<Step>(1);
  const [direction, setDirection] = useState<1 | -1>(1);
  // The days picked on the calendar (one, several apart, intervals, or a mix), and how a click is read.
  const [picked, setPicked] = useState<Picked>(NOTHING_PICKED);
  const [mode, setMode] = useState<PickMode>("days");
  // Why the last click was refused, or why the days had to be chosen again.
  const [notice, setNotice] = useState<string | null>(null);
  // How many reservations hold each day (each day takes two), as the server counts them now.
  const [booked, setBooked] = useState<Record<string, number>>({});
  const [availability, setAvailability] = useState<"loading" | "ready" | "error">("loading");
  // False until the visitor moves between steps: the very first step appears with the dialog itself.
  const [navigated, setNavigated] = useState(false);
  const [fields, setFields] = useState<Fields>(EMPTY_FIELDS);
  const [errors, setErrors] = useState<Errors>({});
  // Step 3 is a deck of cards: everything swiped so far (right = like, left = skip), oldest first, and
  // which group of poses is in the deck. The liked poses are what is sent, in the order they were liked.
  const [swipes, setSwipes] = useState<Swipe[]>([]);
  const [poseGroup, setPoseGroup] = useState<PoseGroup | "all">("all");
  const [sending, setSending] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const timesRef = useRef<HTMLDivElement>(null);
  const previousStep = useRef<Step>(step);

  // When the step changes, start at the top and move focus to the new heading, so a screen reader
  // announces the step. (Not on the very first render: the dialog places focus itself.)
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    bodyRef.current?.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  const { days, anchor } = picked;
  const runs = useMemo(() => runsOf(days), [days]);

  const showCounts = useCallback((counts: Record<string, number> | null) => {
    // Without the counts the calendar still works: the server checks every day again when sending.
    setBooked(counts ?? {});
    setAvailability(counts ? "ready" : "error");
  }, []);

  // The counts as the server has them when the dialog opens.
  useEffect(() => {
    let current = true;
    void fetchBooked().then((counts) => {
      if (current) showCounts(counts);
    });
    return () => {
      current = false;
    };
  }, [showCounts]);

  const goTo = (next: Step) => {
    setNavigated(true);
    setDirection(next > step ? 1 : -1);
    setServerError(null);
    setStep(next);
  };

  const poses = useMemo(() => swipes.filter((swipe) => swipe.like).map((swipe) => swipe.id), [swipes]);
  const chosenPoses = useMemo(() => posesOf(poses), [poses]);

  /** Why a click on the calendar was refused, in words. */
  const describeProblem = (problem: PickProblem): string => {
    if (problem.kind === "tooMany") {
      return problem.reach
        ? fill(text.problems.tooFar, { max: problem.max, date: format.short(problem.reach) })
        : fill(text.problems.tooMany, { max: problem.max });
    }
    const why = (day: string, status: "full" | "closed" | "unavailable") => fill(text.problems[status], { date: format.short(day) });
    return fill(problem.kind === "day" ? text.problems.day : text.problems.blocked, { why: why(problem.day, problem.status) });
  };

  const pick = (iso: string) => {
    const { problem, ...next } = pickDay(picked, iso, mode, today, booked);
    setNotice(problem ? describeProblem(problem) : null);
    if (problem) return;
    setPicked(next);
    // On a phone the chosen days sit below the calendar: bring them into view (no-op when already visible).
    requestAnimationFrame(() => {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      timesRef.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
    });
  };

  const startOver = () => {
    setPicked(NOTHING_PICKED);
    setNotice(null);
  };

  /** Another way to read clicks. The days chosen so far stay; an interval that awaited its last day stops waiting. */
  const changeMode = (next: PickMode) => {
    setMode(next);
    setPicked((current) => ({ ...current, anchor: null }));
    setNotice(null);
  };

  const update = <K extends keyof Fields>(key: K, value: Fields[K]) => {
    setFields((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  };

  /** Step 2 only checks the details: the request is sent from the last step, once the poses are chosen. */
  function continueToPoses(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problems = validate(fields, text.validation);
    setErrors(problems);
    const firstProblem = (["name", "phone", "address"] as const).find((key) => problems[key]);
    if (firstProblem) {
      document.getElementById(`${uid}-${firstProblem}`)?.focus();
      return;
    }
    goTo(3);
  }

  /** The words for a refused request: which of the chosen days went, in the page's language. */
  function conflictMessage(data: { reason?: string; dates?: string[] } | null): string {
    const taken = (data?.dates ?? []).map((day) => format.short(day)).join(" · ");
    if (!taken) return text.errors.taken;
    if (data?.reason === "duplicate") return fill(text.errors.duplicate, { dates: taken });
    return fill((data?.dates?.length ?? 0) > 1 ? text.errors.takenMany : text.errors.takenOne, { dates: taken });
  }

  /** The words for any other answer of the reservation API, by the `code` it gives. */
  function failureMessage(code: string | undefined): string {
    switch (code) {
      case "name":
        return text.validation.name;
      case "phone":
        return text.validation.phone;
      case "address":
        return text.validation.address;
      case "days":
        return fill(text.errors.days, { max: MAX_BOOKING_DAYS });
      case "poses":
        return text.errors.poses;
      case "date-invalid":
        return text.errors.invalidDate;
      case "date-unavailable":
        return text.errors.unavailable;
      case "save-failed":
        return text.errors.save;
      default:
        return text.errors.generic;
    }
  }

  async function submit() {
    if (sending || days.length === 0) return;

    setSending(true);
    setServerError(null);
    try {
      const response = await fetch("/api/reservation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fields.name.trim(),
          phone: fields.phone.trim(),
          address: fields.address.trim(),
          preferredDates: days,
          poses,
          notes: fields.notes.trim(),
        }),
      });
      if (response.ok) {
        goTo(4);
      } else if (response.status === 409) {
        // Someone took a day first (or this phone number already asked for it): nothing was saved.
        // Show the real counts again and let the visitor choose again.
        const data: { reason?: string; dates?: string[] } | null = await response.json().catch(() => null);
        showCounts(await fetchBooked());
        setPicked(NOTHING_PICKED);
        setNotice(conflictMessage(data));
        goTo(1);
      } else {
        const data: { code?: string } | null = await response.json().catch(() => null);
        setServerError(failureMessage(data?.code));
      }
    } catch {
      setServerError(text.errors.network);
    } finally {
      setSending(false);
    }
  }

  const heading = text.headings[step];
  // The arrows of the foot point the way the steps go: forward is to the right in English and to the left in Arabic.
  const forward = dir === "rtl" ? "M19 12H5m6-6-6 6 6 6" : "M5 12h14m-6-6 6 6-6 6";
  const backward = dir === "rtl" ? "M5 12h14m-6-6 6 6-6 6" : "M19 12H5m6-6-6 6 6 6";
  const firstName = fields.name.trim().split(/\s+/)[0];

  return (
    <div className={styles.frame}>
      {/* First in the DOM so it is the first thing keyboard focus lands on. */}
      <button type="button" className={styles.close} aria-label={text.close} onClick={onClose}>
        <Icon path="M6 6l12 12M18 6 6 18" />
      </button>

      <header className={styles.head}>
        <p className="mono eyebrow">{text.eyebrow}</p>
        <h2 id={`${uid}-title`} ref={headingRef} tabIndex={-1} className={styles.title}>
          {heading.title}
        </h2>
        <p className={styles.hint}>{heading.hint}</p>

        <ol className={styles.steps} aria-label={text.progress}>
          {STEPS.map((item) => {
            const state = item.step < step ? "done" : item.step === step ? "current" : "next";
            return (
              <li key={item.step} className={styles.stepItem} data-state={state} aria-current={state === "current" ? "step" : undefined}>
                <span className={styles.stepDot}>
                  {state === "done" ? <Icon path="m5 12.5 4.5 4.5L19 7.5" size={14} /> : item.step}
                </span>
                <span className={`mono ${styles.stepLabel}`}>{text.steps[item.key]}</span>
              </li>
            );
          })}
        </ol>
      </header>

      <div ref={bodyRef} className={styles.body}>
        {/* Keyed by step, so each step slides in from the side it was reached from. */}
        <div key={step} className={styles.pane} data-direction={direction} data-initial={navigated ? undefined : ""}>
          {step === 1 && (
            <div className={styles.dateStep}>
              <BookingCalendar today={today} days={days} mode={mode} onMode={changeMode} anchor={anchor} booked={booked} onPick={pick} />

              <div ref={timesRef} className={styles.times}>
                {notice && (
                  <p role="alert" className={styles.alert}>
                    {notice}
                  </p>
                )}

                {days.length > 0 ? (
                  <>
                    <p className="mono eyebrow">{days.length > 1 ? text.yourDays : text.selectedDay}</p>
                    <div className={styles.chosenList} data-many={runs.length > 1 ? "" : undefined}>
                      {runs.map((run) => (
                        <p key={run.from} className={styles.chosenDate}>
                          {format.long(run.from)}
                          {run.to !== run.from && <span className={styles.chosenTo}>{fill(text.intervalTo, { date: format.long(run.to) })}</span>}
                        </p>
                      ))}
                    </div>
                    <p className={`mono ${styles.chosenMeta}`} aria-live="polite">
                      {daysLabel(days.length)}
                      {anchor ? text.pickLast : ""}
                    </p>
                    <p className={styles.removeHint}>{text.removeHint}</p>
                    <button type="button" className={`${styles.link} ${styles.startOver}`} onClick={startOver}>
                      {text.startOver}
                    </button>

                    <div className={styles.agree}>
                      <span className={styles.agreeIcon}>
                        <Icon path="M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" size={22} />
                      </span>
                      <p className={styles.agreeTitle}>{text.noTimeTitle}</p>
                      <p className={styles.agreeText}>{text.noTimeText}</p>
                    </div>
                  </>
                ) : (
                  <div className={styles.empty}>
                    <span className={styles.emptyIcon}>
                      <Icon path="M7 3v3m10-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" size={26} />
                    </span>
                    <p className={styles.emptyTitle}>{text.pickFirstTitle}</p>
                    <p className={styles.emptyText}>{text.pickFirstText}</p>
                  </div>
                )}

                {availability === "error" && (
                  <p className={styles.softNote}>{text.availabilityError}</p>
                )}
              </div>
            </div>
          )}

          {step === 2 && days.length > 0 && (
            <form id={`${uid}-form`} className={styles.detailsStep} onSubmit={continueToPoses} noValidate>
              <div className={styles.summary}>
                <span className={styles.summaryIcon}>
                  <Icon path="M7 3v3m10-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" size={22} />
                </span>
                <span className={styles.summaryText}>
                  <strong>{describeDays(days, format.short, daysLabel)}</strong>
                  <span className="mono">{text.timeAgreed}</span>
                </span>
                <button type="button" className={styles.link} onClick={() => goTo(1)}>
                  {text.change}
                </button>
              </div>

              <div className={styles.row}>
                <div className={styles.field}>
                  <label htmlFor={`${uid}-name`} className="mono eyebrow">
                    {text.fullName}
                  </label>
                  <input
                    id={`${uid}-name`}
                    className={styles.control}
                    type="text"
                    autoComplete="name"
                    maxLength={120}
                    placeholder={text.fullNamePlaceholder}
                    value={fields.name}
                    onChange={(event) => update("name", event.target.value)}
                    aria-invalid={errors.name ? true : undefined}
                    aria-describedby={errors.name ? `${uid}-name-error` : undefined}
                  />
                  {errors.name && (
                    <p id={`${uid}-name-error`} className={styles.error}>
                      {errors.name}
                    </p>
                  )}
                </div>

                <div className={styles.field}>
                  <label htmlFor={`${uid}-phone`} className="mono eyebrow">
                    {text.phone}
                  </label>
                  <input
                    id={`${uid}-phone`}
                    className={styles.control}
                    type="tel"
                    // A phone number is read left to right in every language.
                    dir="ltr"
                    autoComplete="tel"
                    maxLength={30}
                    placeholder={text.phonePlaceholder}
                    value={fields.phone}
                    onChange={(event) => update("phone", event.target.value)}
                    aria-required="true"
                    aria-invalid={errors.phone ? true : undefined}
                    aria-describedby={errors.phone ? `${uid}-phone-error` : undefined}
                  />
                  {errors.phone && (
                    <p id={`${uid}-phone-error`} className={styles.error}>
                      {errors.phone}
                    </p>
                  )}
                </div>
              </div>

              <div className={styles.field}>
                <label htmlFor={`${uid}-address`} className="mono eyebrow">
                  {text.address}
                </label>
                <input
                  id={`${uid}-address`}
                  className={styles.control}
                  type="text"
                  autoComplete="street-address"
                  maxLength={200}
                  placeholder={text.addressPlaceholder}
                  value={fields.address}
                  onChange={(event) => update("address", event.target.value)}
                  aria-required="true"
                  aria-invalid={errors.address ? true : undefined}
                  aria-describedby={errors.address ? `${uid}-address-error` : undefined}
                />
                {errors.address && (
                  <p id={`${uid}-address-error`} className={styles.error}>
                    {errors.address}
                  </p>
                )}
              </div>

              <div className={styles.field}>
                <label htmlFor={`${uid}-notes`} className="mono eyebrow">
                  {text.notes} <span className={styles.optional}>{text.optional}</span>
                </label>
                <textarea
                  id={`${uid}-notes`}
                  className={`${styles.control} ${styles.textarea}`}
                  maxLength={2000}
                  placeholder={text.notesPlaceholder}
                  value={fields.notes}
                  onChange={(event) => update("notes", event.target.value)}
                />
              </div>
            </form>
          )}

          {step === 3 && (
            <PoseSwiper
              swipes={swipes}
              group={poseGroup}
              onGroup={setPoseGroup}
              onSwipe={(id, like) => setSwipes((current) => [...current, { id, like }])}
              onUndo={() => setSwipes((current) => current.slice(0, -1))}
              onForget={(id) => setSwipes((current) => current.filter((swipe) => swipe.id !== id))}
              onReset={() => setSwipes([])}
            />
          )}

          {step === 4 && days.length > 0 && (
            <div className={styles.doneStep}>
              <span className={styles.doneMark} aria-hidden="true">
                <svg viewBox="0 0 52 52" width="64" height="64" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <circle className={styles.doneCircle} cx="26" cy="26" r="23" />
                  <path className={styles.doneTick} d="m15 27 8 8 15-17" />
                </svg>
              </span>

              <p className={styles.doneLead}>
                {firstName ? fill(text.thankYouNamed, { name: firstName }) : text.thankYou} {text.received}
              </p>

              <dl className={styles.receipt}>
                <div>
                  <dt className="mono eyebrow">{days.length === 1 ? text.receipt.date : text.receipt.dates}</dt>
                  <dd>{describeDays(days, format.long, daysLabel)}</dd>
                </div>
                <div>
                  <dt className="mono eyebrow">{text.receipt.time}</dt>
                  <dd>{text.receipt.toBeAgreed}</dd>
                </div>
                <div>
                  <dt className="mono eyebrow">{text.receipt.weWillCall}</dt>
                  <dd className={styles.breakable} dir="ltr">
                    {fields.phone.trim()}
                  </dd>
                </div>
                <div>
                  <dt className="mono eyebrow">{text.receipt.address}</dt>
                  <dd className={styles.breakable} dir="auto">
                    {fields.address.trim()}
                  </dd>
                </div>
                <div className={styles.receiptWide}>
                  <dt className="mono eyebrow">{text.receipt.poses}</dt>
                  <dd>
                    {chosenPoses.length === 0 ? (
                      text.receipt.noPoses
                    ) : (
                      <>
                        {plural(text.receipt.posesChosen, chosenPoses.length, locale)}
                        <ul className={styles.doneThumbs} aria-label={text.receipt.posesLabel}>
                          {chosenPoses.slice(0, DONE_THUMBS).map((pose) => (
                            <li key={pose.id} className={styles.doneThumb} title={titleOf(pose)}>
                              <Image src={poseSrc(pose.id)} alt={titleOf(pose)} fill sizes="56px" className={styles.poseImage} />
                            </li>
                          ))}
                          {chosenPoses.length > DONE_THUMBS && (
                            <li className={`mono ${styles.doneMore}`}>+{chosenPoses.length - DONE_THUMBS}</li>
                          )}
                        </ul>
                      </>
                    )}
                  </dd>
                </div>
              </dl>

              <p className={styles.doneNote}>{text.doneNote}</p>
            </div>
          )}
        </div>
      </div>

      <footer className={styles.foot} data-step={step}>
        {step === 1 && (
          <>
            <p className={styles.footNote} aria-live="polite">
              {/* Several stretches are listed in full above the foot: here only how many days, so the line stays short. */}
              {days.length > 0 ? <strong>{runs.length > 1 ? daysLabel(days.length) : describeDays(days, format.short, daysLabel)}</strong> : text.selectDays}
            </p>
            <button
              type="button"
              className={styles.primary}
              disabled={days.length === 0}
              onClick={() => {
                // A first day on its own is a single day: nothing more is awaited.
                setPicked((current) => ({ ...current, anchor: null }));
                goTo(2);
              }}
            >
              {text.continue}
              <Icon path={forward} size={18} />
            </button>
          </>
        )}

        {step === 2 && (
          <>
            <button type="button" className={styles.secondary} onClick={() => goTo(1)}>
              <Icon path={backward} size={18} />
              {text.back}
            </button>
            <button type="submit" form={`${uid}-form`} className={styles.primary}>
              {text.continue}
              <Icon path={forward} size={18} />
            </button>
          </>
        )}

        {step === LAST_INPUT_STEP && (
          <>
            <button type="button" className={styles.secondary} onClick={() => goTo(2)} disabled={sending}>
              <Icon path={backward} size={18} />
              {text.back}
            </button>
            {serverError ? (
              <p role="alert" className={`${styles.footNote} ${styles.footMiddle} ${styles.footError}`}>
                {serverError}
              </p>
            ) : (
              <p className={`${styles.footNote} ${styles.footMiddle}`} aria-live="polite">
                {poses.length === 0 ? (
                  text.noPoseLiked
                ) : (
                  // "2 poses liked": the count is in bold, the rest of the sentence is not.
                  text.posesLiked.split("{count}").flatMap((part, index) =>
                    index === 0 ? [part] : [<strong key="count">{plural(text.poses, poses.length, locale)}</strong>, part],
                  )
                )}
              </p>
            )}
            <button type="button" className={styles.primary} disabled={sending} onClick={submit}>
              {sending ? text.sending : text.confirm}
              {!sending && <Icon path="m5 12.5 4.5 4.5L19 7.5" size={18} />}
            </button>
          </>
        )}

        {step === 4 && (
          <button type="button" className={`${styles.primary} ${styles.footEnd}`} onClick={onClose}>
            {text.closeButton}
          </button>
        )}
      </footer>
    </div>
  );
}

/* ----------------------------------------------------------- The dialog */

type BookingDialogProps = {
  open: boolean;
  /** Changes every time the dialog is opened, so each opening starts a fresh booking. */
  session: number;
  onClose: () => void;
};

/**
 * The reservation modal, on the native <dialog> element: the browser provides the focus trap, the
 * Esc key and the inert page behind it. A click on the backdrop deliberately does not close it,
 * so a stray click cannot throw away a half-filled form.
 */
export default function BookingDialog({ open, session, onClose }: BookingDialogProps) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={dialogRef} id={BOOKING_DIALOG_ID} className={styles.dialog} aria-label={t.booking.dialogLabel} onClose={onClose}>
      {session > 0 && <BookingFlow key={session} onClose={onClose} />}
    </dialog>
  );
}

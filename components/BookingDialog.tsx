"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { describeDays, formatLongDate, localISO, pickDay, rangeDays, type Picked } from "@/lib/availability";
import { isValidAddress, isValidPhone } from "@/lib/booking";
import { posesOf, poseSrc, type PoseGroup } from "@/lib/poses";
import BookingCalendar from "./BookingCalendar";
import PoseSwiper, { type Swipe } from "./PoseSwiper";
import styles from "./BookingDialog.module.css";

/** The dialog's id, so the button that opens it can point at it (aria-controls). */
export const BOOKING_DIALOG_ID = "booking-dialog";

type Step = 1 | 2 | 3 | 4;

/** The step where the request is sent: the last one before the confirmation. */
const LAST_INPUT_STEP: Step = 3;

const STEPS: { step: Step; label: string }[] = [
  { step: 1, label: "Date" },
  { step: 2, label: "Details" },
  { step: 3, label: "Poses" },
  { step: 4, label: "Done" },
];

const HEADINGS: Record<Step, { title: string; hint: string }> = {
  1: {
    title: "Choose your days",
    hint: "Click the first day, then the last day of your interval, or just one day. We will agree the exact time together.",
  },
  2: { title: "Your details", hint: "Where are you, and how can we reach you?" },
  3: {
    title: "Choose your poses",
    hint: "Swipe right on the poses you love, left on the ones you don't. This step is optional: we will plan the shoot together.",
  },
  4: { title: "Request received", hint: "Thank you. Here is what happens next." },
};

/** How many pictures the confirmation shows before it says "+ n more". */
const DONE_THUMBS = 8;

type Fields = { name: string; address: string; phone: string; notes: string };
type Errors = Partial<Record<keyof Fields, string>>;

const EMPTY_FIELDS: Fields = { name: "", address: "", phone: "", notes: "" };

function validate(fields: Fields): Errors {
  const errors: Errors = {};
  if (!fields.name.trim()) errors.name = "Please enter your name.";
  if (!isValidPhone(fields.phone.trim())) errors.phone = "Enter a valid phone number.";
  if (!isValidAddress(fields.address)) errors.address = "Please enter your address.";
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
  const uid = useId();
  // Only ever rendered in the browser (after the button is pressed), so reading the clock is safe.
  const [today] = useState(() => localISO(new Date()));
  const [step, setStep] = useState<Step>(1);
  const [direction, setDirection] = useState<1 | -1>(1);
  // The days picked on the calendar: an interval, and whether its last day is still awaited.
  const [picked, setPicked] = useState<Picked>({ range: null, picking: false });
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

  const { range, picking } = picked;
  const days = useMemo(() => (range ? rangeDays(range) : []), [range]);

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

  const pick = (iso: string) => {
    const { problem, ...next } = pickDay(picked, iso, today, booked);
    setNotice(problem ?? null);
    if (problem) return;
    setPicked(next);
    // On a phone the chosen days sit below the calendar: bring them into view (no-op when already visible).
    requestAnimationFrame(() => {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      timesRef.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
    });
  };

  const startOver = () => {
    setPicked({ range: null, picking: false });
    setNotice(null);
  };

  const update = <K extends keyof Fields>(key: K, value: Fields[K]) => {
    setFields((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  };

  /** Step 2 only checks the details: the request is sent from the last step, once the poses are chosen. */
  function continueToPoses(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problems = validate(fields);
    setErrors(problems);
    const firstProblem = (["name", "phone", "address"] as const).find((key) => problems[key]);
    if (firstProblem) {
      document.getElementById(`${uid}-${firstProblem}`)?.focus();
      return;
    }
    goTo(3);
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
        const data: { error?: string } | null = await response.json().catch(() => null);
        showCounts(await fetchBooked());
        setPicked({ range: null, picking: false });
        setNotice(data?.error ?? "Some of those days have just been taken. Please choose again.");
        goTo(1);
      } else {
        const data: { error?: string } | null = await response.json().catch(() => null);
        setServerError(data?.error ?? "Something went wrong. Please try again.");
      }
    } catch {
      setServerError("We could not reach the server. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  const heading = HEADINGS[step];
  const firstName = fields.name.trim().split(/\s+/)[0];

  return (
    <div className={styles.frame}>
      {/* First in the DOM so it is the first thing keyboard focus lands on. */}
      <button type="button" className={styles.close} aria-label="Close reservation" onClick={onClose}>
        <Icon path="M6 6l12 12M18 6 6 18" />
      </button>

      <header className={styles.head}>
        <p className="mono eyebrow">Reserve a session</p>
        <h2 id={`${uid}-title`} ref={headingRef} tabIndex={-1} className={styles.title}>
          {heading.title}
        </h2>
        <p className={styles.hint}>{heading.hint}</p>

        <ol className={styles.steps} aria-label="Progress">
          {STEPS.map((item) => {
            const state = item.step < step ? "done" : item.step === step ? "current" : "next";
            return (
              <li key={item.step} className={styles.stepItem} data-state={state} aria-current={state === "current" ? "step" : undefined}>
                <span className={styles.stepDot}>
                  {state === "done" ? <Icon path="m5 12.5 4.5 4.5L19 7.5" size={14} /> : item.step}
                </span>
                <span className={`mono ${styles.stepLabel}`}>{item.label}</span>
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
              <BookingCalendar today={today} range={range} picking={picking} booked={booked} onPick={pick} />

              <div ref={timesRef} className={styles.times}>
                {notice && (
                  <p role="alert" className={styles.alert}>
                    {notice}
                  </p>
                )}

                {range ? (
                  <>
                    <p className="mono eyebrow">{days.length > 1 ? "Your interval" : "Selected day"}</p>
                    <p className={styles.chosenDate}>
                      {formatLongDate(range.from)}
                      {days.length > 1 && <span className={styles.chosenTo}>to {formatLongDate(range.to)}</span>}
                    </p>
                    <p className={`mono ${styles.chosenMeta}`} aria-live="polite">
                      {days.length === 1 ? "1 day" : `${days.length} days`}
                      {picking ? " · now pick the last day, or continue with this day" : ""}
                    </p>
                    <button type="button" className={`${styles.link} ${styles.startOver}`} onClick={startOver}>
                      Start over
                    </button>

                    <div className={styles.agree}>
                      <span className={styles.agreeIcon}>
                        <Icon path="M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" size={22} />
                      </span>
                      <p className={styles.agreeTitle}>No need to choose a time</p>
                      <p className={styles.agreeText}>Just pick the day. We will get in touch to agree the exact time with you.</p>
                    </div>
                  </>
                ) : (
                  <div className={styles.empty}>
                    <span className={styles.emptyIcon}>
                      <Icon path="M7 3v3m10-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" size={26} />
                    </span>
                    <p className={styles.emptyTitle}>Pick your first day</p>
                    <p className={styles.emptyText}>
                      Then pick the last day to book an interval, or continue with just one day. Each day takes two reservations: a day
                      marked 1/2 can still be booked.
                    </p>
                  </div>
                )}

                {availability === "error" && (
                  <p className={styles.softNote}>
                    We could not check which days are taken. You can still choose: we will tell you if a day has gone.
                  </p>
                )}
              </div>
            </div>
          )}

          {step === 2 && range && (
            <form id={`${uid}-form`} className={styles.detailsStep} onSubmit={continueToPoses} noValidate>
              <div className={styles.summary}>
                <span className={styles.summaryIcon}>
                  <Icon path="M7 3v3m10-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" size={22} />
                </span>
                <span className={styles.summaryText}>
                  <strong>{describeDays(days)}</strong>
                  <span className="mono">Time agreed with you afterwards</span>
                </span>
                <button type="button" className={styles.link} onClick={() => goTo(1)}>
                  Change
                </button>
              </div>

              <div className={styles.row}>
                <div className={styles.field}>
                  <label htmlFor={`${uid}-name`} className="mono eyebrow">
                    Full name
                  </label>
                  <input
                    id={`${uid}-name`}
                    className={styles.control}
                    type="text"
                    autoComplete="name"
                    maxLength={120}
                    placeholder="Camille Laurent"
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
                    Phone
                  </label>
                  <input
                    id={`${uid}-phone`}
                    className={styles.control}
                    type="tel"
                    autoComplete="tel"
                    maxLength={30}
                    placeholder="+216 22 345 678"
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
                  Address
                </label>
                <input
                  id={`${uid}-address`}
                  className={styles.control}
                  type="text"
                  autoComplete="street-address"
                  maxLength={200}
                  placeholder="Street, city"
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
                  Anything we should know? <span className={styles.optional}>(optional)</span>
                </label>
                <textarea
                  id={`${uid}-notes`}
                  className={`${styles.control} ${styles.textarea}`}
                  maxLength={2000}
                  placeholder="Location, mood, number of people…"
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

          {step === 4 && range && (
            <div className={styles.doneStep}>
              <span className={styles.doneMark} aria-hidden="true">
                <svg viewBox="0 0 52 52" width="64" height="64" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <circle className={styles.doneCircle} cx="26" cy="26" r="23" />
                  <path className={styles.doneTick} d="m15 27 8 8 15-17" />
                </svg>
              </span>

              <p className={styles.doneLead}>
                {firstName ? `Thank you, ${firstName}.` : "Thank you."} Your reservation request has been received.
              </p>

              <dl className={styles.receipt}>
                <div>
                  <dt className="mono eyebrow">{days.length === 1 ? "Date" : "Dates"}</dt>
                  <dd>{describeDays(days, formatLongDate)}</dd>
                </div>
                <div>
                  <dt className="mono eyebrow">Time</dt>
                  <dd>To be agreed with you</dd>
                </div>
                <div>
                  <dt className="mono eyebrow">We will call</dt>
                  <dd className={styles.breakable}>{fields.phone.trim()}</dd>
                </div>
                <div>
                  <dt className="mono eyebrow">Address</dt>
                  <dd className={styles.breakable}>{fields.address.trim()}</dd>
                </div>
                <div className={styles.receiptWide}>
                  <dt className="mono eyebrow">Poses</dt>
                  <dd>
                    {chosenPoses.length === 0 ? (
                      "None chosen: we will plan them together"
                    ) : (
                      <>
                        {chosenPoses.length === 1 ? "1 pose" : `${chosenPoses.length} poses`} chosen
                        <ul className={styles.doneThumbs} aria-label="Your poses">
                          {chosenPoses.slice(0, DONE_THUMBS).map((pose) => (
                            <li key={pose.id} className={styles.doneThumb} title={pose.title}>
                              <Image src={poseSrc(pose.id)} alt={pose.title} fill sizes="56px" className={styles.poseImage} />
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

              <p className={styles.doneNote}>We will call you to confirm your session.</p>
            </div>
          )}
        </div>
      </div>

      <footer className={styles.foot} data-step={step}>
        {step === 1 && (
          <>
            <p className={styles.footNote} aria-live="polite">
              {range ? <strong>{describeDays(days)}</strong> : "Select your days"}
            </p>
            <button
              type="button"
              className={styles.primary}
              disabled={!range}
              onClick={() => {
                // A first day on its own is a single day: nothing more is awaited.
                setPicked((current) => ({ ...current, picking: false }));
                goTo(2);
              }}
            >
              Continue
              <Icon path="M5 12h14m-6-6 6 6-6 6" size={18} />
            </button>
          </>
        )}

        {step === 2 && (
          <>
            <button type="button" className={styles.secondary} onClick={() => goTo(1)}>
              <Icon path="M19 12H5m6-6-6 6 6 6" size={18} />
              Back
            </button>
            <button type="submit" form={`${uid}-form`} className={styles.primary}>
              Continue
              <Icon path="M5 12h14m-6-6 6 6-6 6" size={18} />
            </button>
          </>
        )}

        {step === LAST_INPUT_STEP && (
          <>
            <button type="button" className={styles.secondary} onClick={() => goTo(2)} disabled={sending}>
              <Icon path="M19 12H5m6-6-6 6 6 6" size={18} />
              Back
            </button>
            {serverError ? (
              <p role="alert" className={`${styles.footNote} ${styles.footMiddle} ${styles.footError}`}>
                {serverError}
              </p>
            ) : (
              <p className={`${styles.footNote} ${styles.footMiddle}`} aria-live="polite">
                {poses.length === 0 ? (
                  "No pose liked yet (optional)"
                ) : (
                  <>
                    <strong>{poses.length === 1 ? "1 pose" : `${poses.length} poses`}</strong> liked
                  </>
                )}
              </p>
            )}
            <button type="button" className={styles.primary} disabled={sending} onClick={submit}>
              {sending ? "Sending…" : "Confirm reservation"}
              {!sending && <Icon path="m5 12.5 4.5 4.5L19 7.5" size={18} />}
            </button>
          </>
        )}

        {step === 4 && (
          <button type="button" className={`${styles.primary} ${styles.footEnd}`} onClick={onClose}>
            Close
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
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={dialogRef} id={BOOKING_DIALOG_ID} className={styles.dialog} aria-label="Reserve a session" onClose={onClose}>
      {session > 0 && <BookingFlow key={session} onClose={onClose} />}
    </dialog>
  );
}

import { STAGES, stageIndex, type StageId } from "@/lib/dashboard";
import styles from "./StageTracker.module.css";

/** The four steps of a job (Booked, Shot, Editing, Delivered) as a line, with the finished ones filled in. */
export default function StageTracker({ stage }: { stage: StageId }) {
  const current = stageIndex(stage);

  return (
    <ol className={styles.tracker} aria-label="Progress of this work">
      {STAGES.map((step, index) => {
        const state = index < current ? "done" : index === current ? "current" : "todo";
        return (
          <li key={step.id} className={styles.step} data-state={state} aria-current={state === "current" ? "step" : undefined}>
            <span className={styles.dot} aria-hidden="true">
              {state === "done" && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
              )}
            </span>
            <span className={`mono ${styles.label}`}>{step.label}</span>
            <span className="sr-only">{state === "done" ? " (done)" : state === "current" ? " (current step)" : " (not yet)"}</span>
          </li>
        );
      })}
    </ol>
  );
}

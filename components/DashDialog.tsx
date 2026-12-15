"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import styles from "./Dash.module.css";

type DashDialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  /** A line under the title. */
  description?: string;
  wide?: boolean;
  children: ReactNode;
};

/**
 * A native <dialog>, so focus is trapped, Escape closes it and the page behind is inert for free.
 * The children stay mounted while it is closed; give the dialog a `key` to start its form afresh.
 */
export default function DashDialog({ open, onClose, title, description, wide, children }: DashDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const uid = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`${styles.dialog} ${wide ? styles.dialogWide : ""}`}
      aria-labelledby={`${uid}-title`}
      aria-describedby={description ? `${uid}-text` : undefined}
      onClose={onClose}
      // A click on the backdrop lands on the <dialog> itself, never on the body inside it.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.dialogBody}>
        <div className={styles.dialogHead}>
          <h2 id={`${uid}-title`} className={styles.dialogTitle}>
            {title}
          </h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        {description && (
          <p id={`${uid}-text`} className={styles.dialogText}>
            {description}
          </p>
        )}
        <div className={styles.dialogContent}>{children}</div>
      </div>
    </dialog>
  );
}

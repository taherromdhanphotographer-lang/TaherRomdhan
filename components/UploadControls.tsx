"use client";

import { useState } from "react";
import { ACCEPT, type UploadKind } from "@/lib/upload-types";
import styles from "./Dash.module.css";
import local from "./UploadControls.module.css";

/**
 * The controls for uploading from the studio's computer (or phone), shared by the Collaborations and Gallery forms: a button
 * that opens the file picker and is also a place to drop files, the files on their way, and the note when one cannot be added.
 */

/** A file on its way to the server (or one that did not make it). */
export type Transfer = { key: string; kind: UploadKind; name: string; progress: number; error?: string };

function UploadIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
    </svg>
  );
}

/**
 * A button that opens the computer's (or the phone's) file picker, and a place to drop files onto. The files go to
 * `onFiles` as a plain list, because the input is emptied straight afterwards so the same file can be chosen again.
 */
export function UploadZone({ kind, label, hint, onFiles }: { kind: UploadKind; label: string; hint: string; onFiles: (files: File[]) => void }) {
  const [over, setOver] = useState(false);

  return (
    <div
      className={local.drop}
      data-over={over ? "" : undefined}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        onFiles(Array.from(event.dataTransfer.files));
      }}
    >
      <label className={`${styles.btn} ${local.pick}`}>
        <UploadIcon />
        {label}
        <input
          type="file"
          className={local.fileInput}
          accept={ACCEPT[kind]}
          multiple
          onChange={(event) => {
            onFiles(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
      </label>
      <p className={local.hint}>{hint}</p>
    </div>
  );
}

/** The files of one kind that are being sent, with how far each has got, and the ones that failed, with why. */
export function Transfers({ transfers, onDismiss }: { transfers: Transfer[]; onDismiss: (key: string) => void }) {
  if (transfers.length === 0) return null;
  return (
    <ul className={local.transfers} aria-live="polite">
      {transfers.map((transfer) => (
        <li key={transfer.key} className={local.transfer} data-error={transfer.error ? "" : undefined}>
          <span className={local.transferName}>{transfer.name}</span>
          {transfer.error ? (
            <>
              <span className={local.transferError}>{transfer.error}</span>
              <button type="button" className={`${styles.btn} ${styles.btnSmall}`} onClick={() => onDismiss(transfer.key)}>
                Dismiss
              </button>
            </>
          ) : (
            <>
              <progress className={local.progress} value={transfer.progress} max={1} aria-label={`Uploading ${transfer.name}`} />
              <span className={`mono ${local.percent}`}>{Math.round(transfer.progress * 100)}%</span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Says why a file was not added (the project is full), or nothing at all while `text` is empty. */
export function UploadNote({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p role="status" className={local.note}>
      {text}
    </p>
  );
}

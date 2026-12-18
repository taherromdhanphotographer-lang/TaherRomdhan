"use client";

import styles from "./DashSearch.module.css";

type DashSearchProps = {
  value: string;
  onChange: (value: string) => void;
  /** What the box searches, for screen readers ("Search bookings"). */
  label: string;
  placeholder?: string;
  /** How many records the search found. Read out to screen readers while something is typed. */
  resultCount?: number;
};

/**
 * The search box of a studio list: a pill with a lens, and a round button to clear it once something is
 * typed. It only holds the text; the page decides what it finds (see lib/search.ts). Put it in a toolbar
 * (Dash.module.css's .toolbar) next to the filters: it takes the room they leave.
 */
export default function DashSearch({ value, onChange, label, placeholder = "Search…", resultCount }: DashSearchProps) {
  return (
    <div className={styles.search} role="search">
      <svg className={styles.icon} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="6.5" />
        <path d="m20 20-4.2-4.2" />
      </svg>
      <input
        type="search"
        className={styles.input}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        spellCheck={false}
      />
      {value && (
        <button type="button" className={styles.clear} aria-label="Clear the search" onClick={() => onChange("")}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      )}
      {value.trim() && resultCount !== undefined && (
        <p className="sr-only" role="status">
          {resultCount === 0 ? "Nothing found." : `${resultCount} found.`}
        </p>
      )}
    </div>
  );
}

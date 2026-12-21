"use client";

import { useMemo, useRef, useState, type CSSProperties } from "react";
import { announceInterest } from "@/lib/collab";
import type { CollabCategory, Collaboration } from "@/lib/content";
import { fill, plural } from "@/lib/i18n/format";
import CollabDialog from "./CollabDialog";
import { useI18n } from "./I18nProvider";
import Photo from "./Photo";
import FlowBackdrop from "./FlowBackdrop";
import styles from "./CollabShowcase.module.css";

/** The filter that shows everything. It is not a category: the studio's own categories (their dashboard) come after it. */
const ALL = "All";

/** The arrow of a row, and of the preview's button: it points on to the work, so to the left when the page reads right to left. */
function Arrow() {
  const { dir } = useI18n();
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={dir === "rtl" ? "M19 12H5m6-6-6 6 6 6" : "M5 12h14m-6-6 6 6-6 6"} />
    </svg>
  );
}

/**
 * The collaborations as an index, like the contents page of a magazine: one big typographic row per
 * collaboration, and a large photograph beside them that follows whichever row the visitor points at
 * or tabs to. Phones have no pointer to hover with, so there the rows carry their own thumbnail.
 */
export default function CollabShowcase({ collaborations, categories }: { collaborations: Collaboration[]; categories: string[] }) {
  const { locale, t } = useI18n();
  const text = t.collab.showcase;
  const FIRST_NAME = t.brand.firstName;
  /** The name of a filter: "All" is ours to translate, a category is the studio's own word. */
  const labelOf = (name: string) => (name === ALL ? text.all : name);
  const [category, setCategory] = useState<CollabCategory>(ALL);
  // The row being pointed at or focused; the preview follows it (the first row until then).
  const [previewSlug, setPreviewSlug] = useState<string | null>(null);
  // The collaboration whose dialog is open.
  const [open, setOpen] = useState<Collaboration | null>(null);
  // What to do once the dialog has finished closing (scrolling to the form needs the page unlocked).
  const afterClose = useRef<(() => void) | null>(null);

  // How many collaborations each filter holds, for the little counts on the pills.
  const counts = useMemo(
    () =>
      Object.fromEntries(
        [ALL, ...categories].map((name) => [name, name === ALL ? collaborations.length : collaborations.filter((item) => item.category === name).length]),
      ) as Record<CollabCategory, number>,
    [categories, collaborations],
  );
  const items = useMemo(
    () => (category === ALL ? collaborations : collaborations.filter((item) => item.category === category)),
    [category, collaborations],
  );
  const active = items.find((item) => item.slug === previewSlug) ?? items[0];

  const closeDialog = () => {
    setOpen(null);
    const next = afterClose.current;
    afterClose.current = null;
    next?.();
  };

  /** "I'd like to make something like this": close the dialog, then take the visitor to the call and email cards. */
  const collaborate = (item: Collaboration) => {
    afterClose.current = () => {
      announceInterest(item.slug);
      document.getElementById("request")?.scrollIntoView({ block: "start" });
    };
    setOpen(null);
  };

  // Nothing has been added yet (or everything was removed): say so instead of showing an empty index.
  if (collaborations.length === 0) {
    return (
      <section id="work" className={styles.section}>
        <div className={`container nav-width ${styles.header}`}>
          <div className={styles.heading}>
            <h2 className={styles.title}>
              {text.emptyLead} <em className={styles.accent}>{text.emptyAccent}</em>
            </h2>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="work" className={styles.section}>
      {/* The moving background: drifting dots, wandering lights and slow flowing lines. */}
      <FlowBackdrop />

      <div className={`container nav-width ${styles.header}`}>
        <div className={styles.heading}>
          <h2 className={styles.title}>
            {text.titleLead} <em className={styles.accent}>{text.titleAccent}</em>
          </h2>
        </div>

        <div className={styles.filters} role="group" aria-label={text.filterLabel}>
          {[ALL, ...categories].filter((name) => name === ALL || counts[name] > 0).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={category === name}
              className={`mono ${styles.filter} ${category === name ? styles.filterActive : ""}`}
              onClick={() => setCategory(name)}
            >
              {labelOf(name)}
              <span className={styles.count}>{counts[name]}</span>
            </button>
          ))}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {plural(text.showing, items.length, locale)}
        {category === ALL ? "" : `: ${category}`}
      </p>

      <div className={`container nav-width ${styles.layout}`}>
        {/* Keyed by the filter, so every new filter plays the rows' entrance again. */}
        <ul key={category} className={styles.list}>
          {items.map((item, index) => (
            <li
              key={item.slug}
              className={styles.row}
              data-active={item.slug === active?.slug ? "" : undefined}
              style={{ "--i": index } as CSSProperties}
            >
              <button
                type="button"
                className={styles.rowButton}
                aria-haspopup="dialog"
                aria-label={fill(text.viewRow, { title: item.title, partner: item.partner })}
                onPointerEnter={() => setPreviewSlug(item.slug)}
                onFocus={() => setPreviewSlug(item.slug)}
                onClick={() => setOpen(item)}
              >
                <span className={`mono ${styles.number}`}>{item.number}</span>

                {/* Only shown on phones, where there is no preview beside the list. */}
                <span className={styles.thumb}>
                  <Photo src={item.src} alt="" sizes="96px" />
                </span>

                <span className={styles.text}>
                  <span className={styles.name}>{item.title}</span>
                  <span className={styles.meta}>
                    <span className={`mono ${styles.lockup}`}>
                      <span className={styles.by}>{FIRST_NAME}</span>
                      <span className={styles.times} aria-hidden="true">
                        ×
                      </span>
                      <span>{item.partner}</span>
                    </span>
                    <span className={`mono ${styles.tag}`}>
                      {item.category} · {item.year}
                    </span>
                  </span>
                </span>

                <span className={styles.go} aria-hidden="true">
                  <Arrow />
                </span>
              </button>
            </li>
          ))}
        </ul>

        {/* The preview: two photographs of the collaboration, as a pair of prints, with its names and
            summary underneath. Every collaboration has its own slide, all stacked in the same spot, and
            the active one fades in. It repeats what the rows offer, so it is hidden from screen
            readers; a click on it opens the same dialog as the row. */}
        <div className={styles.aside} aria-hidden="true">
          <div className={styles.stageWrap}>
            <div className={styles.stage} onClick={() => setOpen(active ?? null)}>
              {items.map((item) => {
                const [first, second = first] = item.images;
                return (
                  <div key={item.slug} className={styles.slide} data-active={item.slug === active?.slug ? "" : undefined}>
                    <div className={styles.pair}>
                      <div className={`${styles.card} ${styles.cardA}`}>
                        <div className={styles.photo}>
                          <Photo src={first.src} alt="" sizes="(max-width: 1100px) 22vw, 260px" />
                        </div>
                        <span className={`mono ${styles.chip} ${styles.category}`}>{item.category}</span>
                      </div>
                      <div className={`${styles.card} ${styles.cardB}`}>
                        <div className={styles.photo}>
                          <Photo src={second.src} alt="" sizes="(max-width: 1100px) 22vw, 260px" />
                        </div>
                        <span className={`mono ${styles.chip} ${styles.year}`}>{item.year}</span>
                      </div>
                    </div>

                    <div className={styles.caption}>
                      <p className={`mono ${styles.stageLockup}`}>
                        <span>{FIRST_NAME}</span>
                        <span className={styles.times}>×</span>
                        <span>{item.partner}</span>
                      </p>
                      <p className={styles.stageTitle}>{item.title}</p>
                      <p className={styles.summary}>{item.summary}</p>
                      <span className={`mono ${styles.view}`}>
                        {text.view}
                        <span className={styles.viewArrow}>
                          <Arrow />
                        </span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <CollabDialog collab={open} onClose={closeDialog} onCollaborate={collaborate} />
    </section>
  );
}

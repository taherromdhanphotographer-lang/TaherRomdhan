"use client";

import Image from "next/image";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useEffectEvent, useState } from "react";
import {
  deleteCollaborationAction,
  moveCollaborationAction,
  saveCollaborationAction,
  type FormResult,
} from "@/app/admin/actions";
import { COLLAB_CATEGORIES, PHOTO_LIBRARY, type Collaboration } from "@/lib/content";
import DashDialog from "./DashDialog";
import styles from "./Dash.module.css";
import local from "./CollabManager.module.css";
import picker from "./WorksManager.module.css";

type Editing = Collaboration | "new" | null;

const CATEGORIES = COLLAB_CATEGORIES.filter((name) => name !== "All");

function Arrow({ direction }: { direction: "up" | "down" }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={direction === "up" ? "M12 19V5m0 0-6 6m6-6 6 6" : "M12 5v14m0 0 6-6m-6 6-6-6"} />
    </svg>
  );
}

/** One of the two order buttons: a form of its own, so it needs no script to work. */
function Move({ id, title, direction, disabled }: { id: string; title: string; direction: "up" | "down"; disabled: boolean }) {
  return (
    <form action={moveCollaborationAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="direction" value={direction} />
      <button type="submit" className={local.move} disabled={disabled} aria-label={`Move ${title} ${direction === "up" ? "up" : "down"}`}>
        <Arrow direction={direction} />
      </button>
    </form>
  );
}

export default function CollabManager({ collaborations }: { collaborations: Collaboration[] }) {
  const [editing, setEditing] = useState<Editing>(null);
  const [removing, setRemoving] = useState<Collaboration | null>(null);

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.headText}>
          <p className="mono eyebrow">Studio</p>
          <h1 className={styles.title}>Collaborations</h1>
          <p className={styles.sub}>
            The work shown on your Collaborations page. The order here is the order visitors see, and every change appears on the site straight away.
          </p>
        </div>
        <div className={styles.btnRow}>
          <Link href="/collaborations" target="_blank" className={styles.btn}>
            View the page
          </Link>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => setEditing("new")}>
            Add collaboration
          </button>
        </div>
      </header>

      {collaborations.length === 0 ? (
        <div className={`${styles.card} ${styles.empty}`}>
          <p className={styles.emptyTitle}>No collaborations yet</p>
          <p className={styles.emptyText}>The page shows “coming soon” until you add one. Pick a title, who it was made with, and the photographs.</p>
        </div>
      ) : (
        <ol className={`${styles.card} ${local.list}`}>
          {collaborations.map((item, index) => (
            <li key={item.slug} className={local.row}>
              <span className={`mono ${local.number}`}>{item.number}</span>
              <span className={local.cover}>
                <Image src={item.src} alt="" fill sizes="88px" style={{ objectFit: "cover", objectPosition: "50% 35%" }} />
              </span>
              <div className={local.text}>
                <h2 className={local.name}>{item.title}</h2>
                <p className={local.meta}>
                  with {item.partner} · {item.category} · {item.year} · {item.images.length} {item.images.length === 1 ? "photo" : "photos"}
                </p>
                <p className={local.summary}>{item.summary}</p>
              </div>

              <div className={local.order} role="group" aria-label={`Order of ${item.title}`}>
                <Move id={item.slug} title={item.title} direction="up" disabled={index === 0} />
                <Move id={item.slug} title={item.title} direction="down" disabled={index === collaborations.length - 1} />
              </div>

              <div className={`${styles.btnRow} ${local.actions}`}>
                <button type="button" className={`${styles.btn} ${styles.btnSmall}`} onClick={() => setEditing(item)}>
                  Edit
                </button>
                <button type="button" className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`} onClick={() => setRemoving(item)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}

      <DashDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        wide
        title={editing === "new" ? "Add a collaboration" : "Edit collaboration"}
        description="This is what visitors see: the title, who it was made with, the year, a short description and the photographs."
      >
        {editing && (
          <CollabForm
            key={editing === "new" ? "new" : editing.slug}
            item={editing === "new" ? null : editing}
            onClose={() => setEditing(null)}
          />
        )}
      </DashDialog>

      <DashDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title="Delete this collaboration?"
        description={removing ? `“${removing.title}” disappears from your Collaborations page. The photo files themselves are not touched.` : undefined}
      >
        {removing && (
          <form
            className={styles.form}
            action={async (formData) => {
              await deleteCollaborationAction(formData);
              setRemoving(null);
            }}
          >
            <input type="hidden" name="id" value={removing.slug} />
            <div className={styles.formActions}>
              <button type="button" className={styles.btn} onClick={() => setRemoving(null)}>
                Keep it
              </button>
              <button type="submit" className={`${styles.btn} ${styles.btnDark}`}>
                Delete collaboration
              </button>
            </div>
          </form>
        )}
      </DashDialog>
    </div>
  );
}

/* ------------------------------------------------------------------ Form */

function CollabForm({ item, onClose }: { item: Collaboration | null; onClose: () => void }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(saveCollaborationAction, null);
  const [photos, setPhotos] = useState<string[]>(item?.images.map((image) => image.src) ?? []);
  const [summary, setSummary] = useState(item?.summary ?? "");
  // Filled in on the client so the server and browser markup cannot disagree about "this year".
  const [thisYear] = useState(() => String(new Date().getFullYear()));

  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (result?.ok) close();
  }, [result]);

  const toggle = (src: string) =>
    setPhotos((current) => (current.includes(src) ? current.filter((entry) => entry !== src) : [...current, src]));

  return (
    // Sent through a transition rather than `action={…}`: React empties a form after its action runs, which
    // would wipe the fields whenever the server turns the collaboration down.
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
    >
      {item && <input type="hidden" name="id" value={item.slug} />}
      {photos.map((src) => (
        <input key={src} type="hidden" name="photos" value={src} />
      ))}

      <div className={styles.row}>
        <div className={styles.field}>
          <label htmlFor="collab-title" className="mono eyebrow">
            Title
          </label>
          <input id="collab-title" name="title" className={styles.control} maxLength={80} defaultValue={item?.title ?? ""} required autoComplete="off" placeholder="The Turquoise Collection" />
        </div>
        <div className={styles.field}>
          <label htmlFor="collab-partner" className="mono eyebrow">
            Made with
          </label>
          <input id="collab-partner" name="partner" className={styles.control} maxLength={80} defaultValue={item?.partner ?? ""} required autoComplete="off" placeholder="Maison Firdaws" />
        </div>
      </div>

      <div className={styles.row}>
        <div className={styles.field}>
          <label htmlFor="collab-category" className="mono eyebrow">
            Category
          </label>
          <select id="collab-category" name="category" className={styles.control} defaultValue={item?.category ?? CATEGORIES[0]}>
            {CATEGORIES.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <label htmlFor="collab-year" className="mono eyebrow">
            Year
          </label>
          <input id="collab-year" name="year" className={styles.control} inputMode="numeric" pattern="\d{4}" maxLength={4} defaultValue={item?.year ?? thisYear} required autoComplete="off" />
        </div>
      </div>

      <div className={styles.field}>
        <label htmlFor="collab-summary" className="mono eyebrow">
          Short description <span style={{ textTransform: "none", opacity: 0.7 }}>· {summary.length} / 220</span>
        </label>
        <textarea
          id="collab-summary"
          name="summary"
          className={`${styles.control} ${styles.textarea}`}
          maxLength={220}
          value={summary}
          onChange={(event) => setSummary(event.target.value)}
          required
          placeholder="One or two lines about the project."
        />
      </div>

      <fieldset className={picker.picker}>
        <legend className="mono eyebrow">
          Photographs <span style={{ textTransform: "none", opacity: 0.7 }}>· {photos.length} selected, in the order you tap them; the first is the cover</span>
        </legend>
        <ul className={picker.thumbs}>
          {PHOTO_LIBRARY.map((photo) => {
            const position = photos.indexOf(photo.src);
            return (
              <li key={photo.src}>
                <button type="button" className={picker.thumb} aria-pressed={position !== -1} aria-label={photo.alt} onClick={() => toggle(photo.src)}>
                  <Image src={photo.src} alt="" fill sizes="110px" style={{ objectFit: "cover", objectPosition: "50% 35%" }} />
                  {position !== -1 && (
                    <span className={`mono ${picker.order}`} aria-hidden="true">
                      {position === 0 ? "Cover" : position + 1}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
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
          {pending ? "Saving…" : item ? "Save changes" : "Add collaboration"}
        </button>
      </div>
    </form>
  );
}

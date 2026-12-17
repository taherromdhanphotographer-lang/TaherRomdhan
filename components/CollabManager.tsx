"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useEffectEvent, useMemo, useRef, useState, type FormEvent } from "react";
import {
  deleteCollaborationAction,
  manageCollabCategoryAction,
  moveCollaborationAction,
  saveCollaborationAction,
  type FormResult,
} from "@/app/admin/actions";
import { PHOTO_LIBRARY, type Collaboration } from "@/lib/content";
import type { UploadRecord } from "@/lib/dashboard";
import { ACCEPT, formatBytes, type UploadKind } from "@/lib/upload-types";
import DashDialog from "./DashDialog";
import styles from "./Dash.module.css";
import local from "./CollabManager.module.css";
import picker from "./WorksManager.module.css";
import { checkFile, uploadFile } from "./uploadFile";

type Editing = Collaboration | "new" | null;

type Props = {
  collaborations: Collaboration[];
  /** The categories the studio has made, in order. */
  categories: string[];
  /** Everything uploaded from the studio's computer so far, newest first. */
  uploads: UploadRecord[];
};

/** The most a collaboration can show (the server holds the same limits). */
const MAX_PHOTOS = 12;
const MAX_FILMS = 4;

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

export default function CollabManager({ collaborations, categories, uploads }: Props) {
  const [editing, setEditing] = useState<Editing>(null);
  const [removing, setRemoving] = useState<Collaboration | null>(null);
  const [managing, setManaging] = useState(false);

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
          <button type="button" className={styles.btn} onClick={() => setManaging(true)}>
            Categories
          </button>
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
                  {item.videos && item.videos.length > 0 ? ` · ${item.videos.length} ${item.videos.length === 1 ? "film" : "films"}` : ""}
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
        description="This is what visitors see: the title, who it was made with, the year, a short description, the photographs and the films."
      >
        {editing && (
          <CollabForm
            key={editing === "new" ? "new" : editing.slug}
            item={editing === "new" ? null : editing}
            categories={categories}
            uploads={uploads}
            onClose={() => setEditing(null)}
          />
        )}
      </DashDialog>

      <DashDialog
        open={managing}
        onClose={() => setManaging(false)}
        title="Categories"
        description="The filters on your Collaborations page. Rename one and the collaborations in it follow. A category can be deleted once no collaboration is in it."
      >
        <CategoriesEditor categories={categories} collaborations={collaborations} onClose={() => setManaging(false)} />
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

/** A file on its way to the server (or one that did not make it). */
type Transfer = { key: string; kind: UploadKind; name: string; progress: number; error?: string };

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
function UploadZone({ kind, label, hint, onFiles }: { kind: UploadKind; label: string; hint: string; onFiles: (files: File[]) => void }) {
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
function Transfers({ transfers, onDismiss }: { transfers: Transfer[]; onDismiss: (key: string) => void }) {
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

function CollabForm({ item, categories, uploads, onClose }: { item: Collaboration | null; categories: string[]; uploads: UploadRecord[]; onClose: () => void }) {
  const router = useRouter();
  const [result, action, pending] = useActionState<FormResult, FormData>(saveCollaborationAction, null);
  const [photos, setPhotos] = useState<string[]>(item?.images.map((image) => image.src) ?? []);
  const [films, setFilms] = useState<string[]>(item?.videos?.map((video) => video.src) ?? []);
  const [summary, setSummary] = useState(item?.summary ?? "");
  // Filled in on the client so the server and browser markup cannot disagree about "this year".
  const [thisYear] = useState(() => String(new Date().getFullYear()));

  // Files uploaded from this form. They are also in the page's own list once it has refreshed, a moment later.
  const [uploadedHere, setUploadedHere] = useState<UploadRecord[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [note, setNote] = useState("");

  const library = useMemo(() => {
    const seen = new Set<string>();
    return [...uploadedHere, ...uploads].filter((upload) => !seen.has(upload.src) && seen.add(upload.src));
  }, [uploadedHere, uploads]);
  const uploadedPhotos = library.filter((upload) => upload.kind === "image");
  const uploadedFilms = library.filter((upload) => upload.kind === "video");
  const sending = transfers.some((transfer) => !transfer.error);

  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (result?.ok) close();
  }, [result]);

  const toggle = (src: string) => {
    setNote("");
    if (!photos.includes(src) && photos.length >= MAX_PHOTOS) return setNote(`A collaboration can show ${MAX_PHOTOS} photographs at most.`);
    setPhotos((current) => (current.includes(src) ? current.filter((entry) => entry !== src) : [...current, src]));
  };
  const toggleFilm = (src: string) => {
    setNote("");
    if (!films.includes(src) && films.length >= MAX_FILMS) return setNote(`A collaboration can show ${MAX_FILMS} films at most.`);
    setFilms((current) => (current.includes(src) ? current.filter((entry) => entry !== src) : [...current, src]));
  };

  const change = (key: string, update: Partial<Transfer> | null) =>
    setTransfers((current) => (update ? current.map((transfer) => (transfer.key === key ? { ...transfer, ...update } : transfer)) : current.filter((transfer) => transfer.key !== key)));

  /** Sends the files one after the other. Each one that arrives is chosen for this collaboration. */
  const send = async (files: File[], kind: UploadKind) => {
    for (const file of files) {
      const key = crypto.randomUUID();
      const problem = checkFile(file, kind);
      if (problem) {
        setTransfers((current) => [...current, { key, kind, name: file.name, progress: 0, error: problem }]);
        continue;
      }
      setTransfers((current) => [...current, { key, kind, name: file.name, progress: 0 }]);
      try {
        const upload = await uploadFile(file, (progress) => change(key, { progress }));
        setUploadedHere((current) => [upload, ...current]);
        if (kind === "image") setPhotos((current) => (current.length >= MAX_PHOTOS ? current : [...current, upload.src]));
        else setFilms((current) => (current.length >= MAX_FILMS ? current : [...current, upload.src]));
        change(key, null);
        // Brings the page's own list up to date, so the file is still there next time this form is opened.
        router.refresh();
      } catch (error) {
        change(key, { error: error instanceof Error ? error.message : "The upload failed. Please try again." });
      }
    }
  };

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
      {films.map((src) => (
        <input key={src} type="hidden" name="videos" value={src} />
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
          <select id="collab-category" name="category" className={styles.control} defaultValue={item?.category ?? categories[0]} required>
            {categories.map((name) => (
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
          Photographs{" "}
          <span style={{ textTransform: "none", opacity: 0.7 }}>
            · {photos.length} of {MAX_PHOTOS} selected, in the order you tap them; the first is the cover
          </span>
        </legend>
        <UploadZone kind="image" label="Upload photographs" hint="From this device. JPEG, PNG, WebP or AVIF, up to 25 MB each. You can also drop them here." onFiles={(files) => send(files, "image")} />
        <Transfers transfers={transfers.filter((transfer) => transfer.kind === "image")} onDismiss={(key) => change(key, null)} />
        <ul className={picker.thumbs}>
          {[...uploadedPhotos.map((upload) => ({ src: upload.src, alt: upload.name })), ...PHOTO_LIBRARY].map((photo) => {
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

      <fieldset className={picker.picker}>
        <legend className="mono eyebrow">
          Films <span style={{ textTransform: "none", opacity: 0.7 }}>· optional, {films.length} of {MAX_FILMS} shown after the photographs</span>
        </legend>
        <UploadZone kind="video" label="Upload films" hint="From this device. MP4, WebM or MOV, up to 500 MB each. You can also drop them here." onFiles={(files) => send(files, "video")} />
        <Transfers transfers={transfers.filter((transfer) => transfer.kind === "video")} onDismiss={(key) => change(key, null)} />
        {uploadedFilms.length > 0 && (
          <ul className={local.films}>
            {uploadedFilms.map((film) => {
              const chosen = films.includes(film.src);
              return (
                <li key={film.src}>
                  <button type="button" className={local.film} aria-pressed={chosen} onClick={() => toggleFilm(film.src)}>
                    <span className={local.filmThumb}>
                      <video src={`${film.src}#t=0.1`} preload="metadata" muted playsInline tabIndex={-1} aria-hidden="true" />
                    </span>
                    <span className={local.filmText}>
                      <span className={local.filmName}>{film.name}</span>
                      <span className={local.filmMeta}>{formatBytes(film.size)}</span>
                    </span>
                    <span className={local.filmState}>{chosen ? "Shown" : "Add"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>

      {note && (
        <p role="status" className={local.note}>
          {note}
        </p>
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
        <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={pending || sending}>
          {pending ? "Saving…" : sending ? "Uploading…" : item ? "Save changes" : "Add collaboration"}
        </button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------- Categories */

/**
 * The categories as a list to edit: each one can be renamed or deleted, and a new one added. One message says what the last
 * button did. (The buttons are sent through a transition, like the collaboration form, so a refusal does not empty the fields.)
 */
function CategoriesEditor({ categories, collaborations, onClose }: { categories: string[]; collaborations: Collaboration[]; onClose: () => void }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(manageCollabCategoryAction, null);
  const addForm = useRef<HTMLFormElement>(null);
  const lastIntent = useRef("");

  useEffect(() => {
    // A category that was just added: empty the field, ready for the next one.
    if (result?.ok && lastIntent.current === "add") addForm.current?.reset();
  }, [result]);

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const data = new FormData(event.currentTarget, submitter);
    lastIntent.current = String(data.get("intent") ?? "");
    startTransition(() => action(data));
  };

  const inside = (name: string) => collaborations.filter((item) => item.category === name).length;

  return (
    <div className={local.categories}>
      <ul className={local.categoryList}>
        {categories.map((name) => (
          <CategoryRow key={name} name={name} count={inside(name)} pending={pending} onSubmit={send} />
        ))}
      </ul>

      <form ref={addForm} className={local.categoryAdd} onSubmit={send}>
        <label htmlFor="category-new" className="sr-only">
          New category
        </label>
        <input id="category-new" name="to" className={styles.control} maxLength={24} required autoComplete="off" placeholder="New category, for example Weddings" />
        <button type="submit" name="intent" value="add" className={`${styles.btn} ${styles.btnPrimary}`} disabled={pending}>
          Add
        </button>
      </form>

      {result && (
        <p role={result.ok ? "status" : "alert"} className={result.ok ? local.categoryDone : styles.alert}>
          {result.ok ? result.message : result.error}
        </p>
      )}

      <div className={styles.formActions}>
        <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}

function CategoryRow({ name, count, pending, onSubmit }: { name: string; count: number; pending: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const [value, setValue] = useState(name);
  const changed = value.trim() !== name;

  return (
    <li>
      <form className={local.categoryRow} onSubmit={onSubmit}>
        <input type="hidden" name="from" value={name} />
        <label htmlFor={`category-${name}`} className="sr-only">
          Name of the category “{name}”
        </label>
        <input id={`category-${name}`} name="to" className={styles.control} maxLength={24} required autoComplete="off" value={value} onChange={(event) => setValue(event.target.value)} />
        <span className={local.categoryCount}>
          {count} {count === 1 ? "collaboration" : "collaborations"}
        </span>
        {/* First, so Enter in the field renames. */}
        <button type="submit" name="intent" value="rename" className={`${styles.btn} ${styles.btnSmall}`} disabled={pending || !changed}>
          Rename
        </button>
        <button type="submit" name="intent" value="delete" formNoValidate className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`} disabled={pending}>
          Delete
        </button>
      </form>
    </li>
  );
}

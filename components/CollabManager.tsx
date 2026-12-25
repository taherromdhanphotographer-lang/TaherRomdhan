"use client";

import Image from "./MediaImage";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useEffectEvent, useMemo, useRef, useState, type FormEvent } from "react";
import {
  deleteCollaborationAction,
  manageCollabCategoryAction,
  moveCollaborationAction,
  saveCollaborationAction,
  type FormResult,
} from "@/app/(site)/admin/actions";
import { PHOTO_LIBRARY, type Collaboration } from "@/lib/content";
import type { UploadRecord } from "@/lib/dashboard";
import { moveWithin } from "@/lib/gallery-model";
import { COLLAB_LIMITS, formatBytes, type UploadKind } from "@/lib/upload-types";
import DashDialog from "./DashDialog";
import Pager from "./Pager";
import styles from "./Dash.module.css";
import local from "./CollabManager.module.css";
import chosen from "./GalleryManager.module.css";
import picker from "./WorksManager.module.css";
import { Transfers, UploadNote, UploadZone, type Transfer } from "./UploadControls";
import { checkFile, coverFilm, inOrder, uploadFile } from "./uploadFile";

type Editing = Collaboration | "new" | null;

type Props = {
  collaborations: Collaboration[];
  /** The categories the studio has made, in order. */
  categories: string[];
  /** Everything uploaded from the studio's computer so far, newest first. The form only reads the name and size of a collaboration's own films from it. */
  uploads: UploadRecord[];
};

/** The most a collaboration can show (the server holds the same limits). */
const { photos: MAX_PHOTOS, films: MAX_FILMS } = COLLAB_LIMITS;

/** How many collaborations a page of the list holds. */
const PAGE_SIZE = 6;

/** The description of each photograph that comes from the site's own library (an uploaded one has none to show here). */
const ALT_BY_SRC = new Map(PHOTO_LIBRARY.map((photo) => [photo.src, photo.alt]));

function Arrow({ direction }: { direction: "up" | "down" | "left" | "right" }) {
  const path = {
    up: "M12 19V5m0 0-6 6m6-6 6 6",
    down: "M12 5v14m0 0 6-6m-6 6-6-6",
    left: "M19 12H5m0 0 6-6m-6 6 6 6",
    right: "M5 12h14m0 0-6-6m6 6-6 6",
  }[direction];
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

/**
 * One of the two order buttons: a form of its own, so it needs no script to work. `onMove` lets the list follow the
 * collaboration to the page it lands on, when the move takes it over the edge of the page.
 */
function Move({ id, title, direction, disabled, onMove }: { id: string; title: string; direction: "up" | "down"; disabled: boolean; onMove: () => void }) {
  return (
    <form action={moveCollaborationAction} onSubmit={onMove}>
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
  // The page of the list, counted from 1. Deleting can leave fewer pages than the one being shown: stay on the last one.
  const [pageNumber, setPageNumber] = useState(1);
  const pageCount = Math.max(1, Math.ceil(collaborations.length / PAGE_SIZE));
  const page = Math.min(pageNumber, pageCount);
  const first = (page - 1) * PAGE_SIZE;
  const onPage = collaborations.slice(first, first + PAGE_SIZE);
  const pageOf = (position: number) => Math.floor(position / PAGE_SIZE) + 1;

  // A film uploaded before covers existed has none: make one for each such film that a collaboration shows, one after the other and
  // once each, then refresh so the public page picks them up. A film the browser cannot read is skipped, and not tried again until the next visit.
  const router = useRouter();
  const covering = useRef(false);
  const tried = useRef(new Set<string>());
  useEffect(() => {
    if (covering.current) return;
    const files = new Map(uploads.map((upload) => [upload.src, upload]));
    const todo = new Map<string, UploadRecord>();
    for (const item of collaborations) {
      for (const film of item.videos ?? []) {
        const upload = files.get(film.src);
        if (upload && upload.kind === "video" && !upload.poster && !tried.current.has(upload.id)) todo.set(upload.id, upload);
      }
    }
    if (todo.size === 0) return;
    covering.current = true;
    (async () => {
      let made = false;
      for (const upload of todo.values()) {
        tried.current.add(upload.id);
        if (await coverFilm(upload.src, upload.id)) made = true;
      }
      covering.current = false;
      if (made) router.refresh();
    })();
  }, [collaborations, uploads, router]);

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
          {onPage.map((item, index) => {
            // Where it is in the whole list (the numbers and the order buttons count from the first collaboration, not the first on the page).
            const position = first + index;
            return (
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
                  <Move id={item.slug} title={item.title} direction="up" disabled={position === 0} onMove={() => setPageNumber(pageOf(position - 1))} />
                  <Move
                    id={item.slug}
                    title={item.title}
                    direction="down"
                    disabled={position === collaborations.length - 1}
                    onMove={() => setPageNumber(pageOf(position + 1))}
                  />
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
            );
          })}
        </ol>
      )}

      <Pager
        page={page}
        pageCount={pageCount}
        from={first}
        count={onPage.length}
        total={collaborations.length}
        label="Pages of collaborations"
        onPage={setPageNumber}
      />

      <DashDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        wide
        title={editing === "new" ? "Add a collaboration" : "Edit collaboration"}
        description="This is what visitors see: the title, who it was made with, the year, a short description, and this collaboration's own photographs and films."
      >
        {editing && (
          <CollabForm
            key={editing === "new" ? "new" : editing.slug}
            item={editing === "new" ? null : editing}
            categories={categories}
            uploads={uploads}
            // A new one goes to the top of the list: show the first page, where it is.
            onSaved={() => editing === "new" && setPageNumber(1)}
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

/**
 * The collaboration's own page of the studio: what it is, and the photographs and films it shows. Each collaboration is its
 * own: the form lists only what this one already shows (nothing from the other collaborations or from a shared library),
 * and what is uploaded here is added to it. A photograph or film that is taken out is only taken out of this collaboration.
 */
function CollabForm({
  item,
  categories,
  uploads,
  onSaved,
  onClose,
}: {
  item: Collaboration | null;
  categories: string[];
  uploads: UploadRecord[];
  onSaved: () => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const [result, action, pending] = useActionState<FormResult, FormData>(saveCollaborationAction, null);
  // What this collaboration shows, in order: the first photograph is the cover, and the films come after the photographs.
  const [photos, setPhotos] = useState<string[]>(item?.images.map((image) => image.src) ?? []);
  const [films, setFilms] = useState<string[]>(item?.videos?.map((video) => video.src) ?? []);
  const [summary, setSummary] = useState(item?.summary ?? "");
  // Filled in on the client so the server and browser markup cannot disagree about "this year".
  const [thisYear] = useState(() => String(new Date().getFullYear()));

  // Files uploaded from this form. They are also in the page's own list once it has refreshed, a moment later.
  const [uploadedHere, setUploadedHere] = useState<UploadRecord[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [note, setNote] = useState("");

  // The name and size of a file the studio uploaded, to say which film is which.
  const fileOf = useMemo(() => new Map([...uploads, ...uploadedHere].map((upload) => [upload.src, upload])), [uploads, uploadedHere]);
  const sending = transfers.some((transfer) => !transfer.error);

  const saved = useEffectEvent(onSaved);
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (result?.ok) {
      saved();
      close();
    }
  }, [result]);

  const shiftPhoto = (index: number, by: -1 | 1) =>
    setPhotos((current) => {
      const next = [...current];
      moveWithin(next, index, by);
      return next;
    });
  const shiftFilm = (index: number, by: -1 | 1) =>
    setFilms((current) => {
      const next = [...current];
      moveWithin(next, index, by);
      return next;
    });
  const removePhoto = (src: string) => {
    setNote("");
    setPhotos((current) => current.filter((entry) => entry !== src));
  };
  const removeFilm = (src: string) => {
    setNote("");
    setFilms((current) => current.filter((entry) => entry !== src));
  };

  const change = (key: string, update: Partial<Transfer> | null) =>
    setTransfers((current) => (update ? current.map((transfer) => (transfer.key === key ? { ...transfer, ...update } : transfer)) : current.filter((transfer) => transfer.key !== key)));

  /** Sends the files, a few photographs at a time. Each one that arrives is added to this collaboration, until it is full. */
  const send = async (files: File[], kind: UploadKind) => {
    const limit = kind === "image" ? MAX_PHOTOS : MAX_FILMS;
    const room = limit - (kind === "image" ? photos.length : films.length);
    setNote("");
    const accepted: File[] = [];
    for (const file of files) {
      const problem = checkFile(file, kind, "site");
      if (problem) {
        setTransfers((current) => [...current, { key: crypto.randomUUID(), kind, name: file.name, progress: 0, error: problem }]);
        continue;
      }
      // Stop before sending a file there is no room for, rather than upload it and leave it unused.
      if (accepted.length >= room) {
        setNote(`A collaboration can show ${limit} ${kind === "image" ? "photographs" : "films"} at most. Take one out to add another.`);
        break;
      }
      accepted.push(file);
    }

    await inOrder(
      accepted,
      kind === "image" ? 3 : 1,
      async (file) => {
        const key = crypto.randomUUID();
        setTransfers((current) => [...current, { key, kind, name: file.name, progress: 0 }]);
        try {
          let upload = await uploadFile(file, (progress) => change(key, { progress }), "site");
          // A film also gets its cover: a still taken from it, kept with it. Without one (the browser cannot read this film), visitors see its first moments instead.
          if (kind === "video") {
            const poster = await coverFilm(file, upload.id);
            if (poster) upload = { ...upload, poster };
          }
          change(key, null);
          return upload;
        } catch (error) {
          change(key, { error: error instanceof Error ? error.message : "The upload failed. Please try again." });
          return null;
        }
      },
      (upload) => {
        setUploadedHere((current) => [upload, ...current]);
        const add = (current: string[]) => (current.includes(upload.src) || current.length >= limit ? current : [...current, upload.src]);
        if (kind === "image") setPhotos(add);
        else setFilms(add);
      },
    );
    // Brings the page's own list up to date, so the files' names are still known next time this form is opened.
    router.refresh();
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
            · {photos.length} of {MAX_PHOTOS}, in the order visitors see them; the first is the cover
          </span>
        </legend>
        {photos.length > 0 ? (
          <ol className={chosen.chosen}>
            {photos.map((src, index) => (
              <li key={src} className={chosen.chosenItem}>
                <span className={chosen.chosenThumb}>
                  <Image src={src} alt={ALT_BY_SRC.get(src) ?? ""} fill sizes="84px" style={{ objectFit: "cover", objectPosition: "50% 35%" }} />
                  <span className={`mono ${chosen.chosenTag}`} aria-hidden="true">
                    {index === 0 ? "Cover" : index + 1}
                  </span>
                </span>
                <span className={chosen.chosenButtons}>
                  <button type="button" className={chosen.mini} disabled={index === 0} onClick={() => shiftPhoto(index, -1)} aria-label={`Move photograph ${index + 1} earlier`}>
                    <Arrow direction="left" />
                  </button>
                  <button type="button" className={chosen.mini} onClick={() => removePhoto(src)} aria-label={`Remove photograph ${index + 1} from this collaboration`}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                      <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className={chosen.mini}
                    disabled={index === photos.length - 1}
                    onClick={() => shiftPhoto(index, 1)}
                    aria-label={`Move photograph ${index + 1} later`}
                  >
                    <Arrow direction="right" />
                  </button>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className={picker.fieldHint}>No photographs yet. Upload the first one: it becomes the cover.</p>
        )}
        <UploadZone kind="image" label="Upload photographs" hint="From this device. JPEG, PNG, WebP or AVIF, up to 25 MB each. You can also drop them here." onFiles={(files) => send(files, "image")} />
        <Transfers transfers={transfers.filter((transfer) => transfer.kind === "image")} onDismiss={(key) => change(key, null)} />
      </fieldset>

      <fieldset className={picker.picker}>
        <legend className="mono eyebrow">
          Films <span style={{ textTransform: "none", opacity: 0.7 }}>· optional, {films.length} of {MAX_FILMS}, shown after the photographs</span>
        </legend>
        {films.length > 0 && (
          <ol className={local.films}>
            {films.map((src, index) => {
              const file = fileOf.get(src);
              const name = file?.name ?? item?.videos?.find((video) => video.src === src)?.title ?? `Film ${index + 1}`;
              return (
                <li key={src} className={local.filmRow}>
                  <span className={local.filmThumb}>
                    {file?.poster ? (
                      <Image src={file.poster} alt="" fill sizes="72px" style={{ objectFit: "cover" }} />
                    ) : (
                      <video src={`${src}#t=0.1`} preload="metadata" muted playsInline tabIndex={-1} aria-hidden="true" />
                    )}
                  </span>
                  <span className={local.filmText}>
                    <span className={local.filmName}>{name}</span>
                    <span className={local.filmMeta}>
                      Film {index + 1}
                      {file ? ` · ${formatBytes(file.size)}` : ""}
                    </span>
                  </span>
                  <span className={local.filmButtons}>
                    <button type="button" className={chosen.mini} disabled={index === 0} onClick={() => shiftFilm(index, -1)} aria-label={`Move film ${index + 1} earlier`}>
                      <Arrow direction="up" />
                    </button>
                    <button type="button" className={chosen.mini} onClick={() => removeFilm(src)} aria-label={`Remove film ${index + 1} from this collaboration`}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                        <path d="M6 6l12 12M18 6 6 18" />
                      </svg>
                    </button>
                    <button type="button" className={chosen.mini} disabled={index === films.length - 1} onClick={() => shiftFilm(index, 1)} aria-label={`Move film ${index + 1} later`}>
                      <Arrow direction="down" />
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        <UploadZone kind="video" label="Upload films" hint="From this device. MP4, WebM or MOV, up to 30 GB each. You can also drop them here." onFiles={(files) => send(files, "video")} />
        <Transfers transfers={transfers.filter((transfer) => transfer.kind === "video")} onDismiss={(key) => change(key, null)} />
      </fieldset>

      <UploadNote text={note} />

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

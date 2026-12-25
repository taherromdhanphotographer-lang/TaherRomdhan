"use client";

import Image from "./MediaImage";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { deleteWorkAction, saveWorkAction, type FormResult } from "@/app/(site)/admin/actions";
import { localISO } from "@/lib/availability";
import { PHOTO_LIBRARY, VIDEO_LIBRARY } from "@/lib/content";
import type { ClientWithWorks } from "@/lib/dal";
import { STAGES, WORK_CATEGORIES, formatDate, initials, mediaCount, type StageId, type UploadRecord, type WorkRecord } from "@/lib/dashboard";
import { moveWithin } from "@/lib/gallery-model";
import { fold, matchesTerms, searchTerms } from "@/lib/search";
import { WORK_LIMITS, formatBytes, type UploadKind } from "@/lib/upload-types";
import DashDialog from "./DashDialog";
import DashSearch from "./DashSearch";
import Pager from "./Pager";
import styles from "./Dash.module.css";
import local from "./WorksManager.module.css";
import chosen from "./GalleryManager.module.css";
import films from "./CollabManager.module.css";
import { Transfers, UploadNote, UploadZone, type Transfer } from "./UploadControls";
import { checkFile, coverFilm, inOrder, uploadFile } from "./uploadFile";

/** The same limits as the server (see saveWorkAction), so the form stops where the server would refuse. */
const { photos: MAX_PHOTOS, films: MAX_FILMS, filmBytes: MAX_FILM_BYTES } = WORK_LIMITS;
/** Clients shown on one page of the list. */
const PAGE_SIZE = 8;

const ALT_BY_SRC = new Map<string, string>(PHOTO_LIBRARY.map((photo) => [photo.src, photo.alt]));
const FILM_TITLE_BY_SRC = new Map<string, string>(VIDEO_LIBRARY.map((film) => [film.src, film.title]));

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/* ------------------------------------------------------------- A client's standing */

/** Where a client's work stands: nothing made for them yet, a work still being made, or every work of theirs delivered. */
type Standing = "none" | "open" | "done";

const standingOf = (client: ClientWithWorks): Standing =>
  client.works.length === 0 ? "none" : client.works.every((work) => work.stage === "delivered") ? "done" : "open";

const STANDING_LABEL: Record<Standing, string> = { none: "Not started", open: "In progress", done: "Done" };

type Filter = "all" | "todo" | "done";
const FILTERS: { value: Filter; label: string; matches: (standing: Standing) => boolean }[] = [
  { value: "all", label: "All", matches: () => true },
  { value: "todo", label: "To do", matches: (standing) => standing !== "done" },
  { value: "done", label: "Done", matches: (standing) => standing === "done" },
];

/** What a client has in their works, in words: "6 photos · 1 film", or that there is nothing yet. */
function filesOf(client: ClientWithWorks) {
  const photos = client.works.reduce((total, work) => total + work.photos.length, 0);
  const videos = client.works.reduce((total, work) => total + (work.videos?.length ?? 0), 0);
  if (photos + videos === 0) return "No files yet";
  return [photos > 0 && plural(photos, "photo"), videos > 0 && plural(videos, "film")].filter(Boolean).join(" · ");
}

/** The photograph that stands for a client in the list: the first one of their newest work that has any. */
const coverOf = (client: ClientWithWorks) => client.works.find((work) => work.photos.length > 0)?.photos[0];

/**
 * Everything a search can find in a client: their name and username, the collaboration (and the word "collaborator"), the
 * titles and categories of their works, and where they stand ("done", "in progress", "not started").
 */
const searchText = (client: ClientWithWorks) =>
  fold(
    [
      client.name,
      client.username && `@${client.username}`,
      client.collab && `collaborator ${client.collab}`,
      client.email,
      client.company,
      STANDING_LABEL[standingOf(client)],
      ...client.works.flatMap((work) => [work.title, work.category]),
    ].join(" "),
  );

/* ------------------------------------------------------------------- The page */

type Props = {
  /** Every client, the newest first, each with their own works. */
  clients: ClientWithWorks[];
  /** The files uploaded so far: their names and sizes, and the covers of the films. */
  uploads: UploadRecord[];
};

export default function WorksManager({ clients, uploads }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  // The page of the list, counted from 1. It starts over when the filter or the search changes.
  const [pageNumber, setPageNumber] = useState(1);
  // The client whose work is open. Closing keeps the id, so the dialog still has its content while it fades out; `n` counts the
  // openings, so each one starts the form afresh.
  const [detail, setDetail] = useState<{ id: string; open: boolean; n: number } | null>(null);

  const current = FILTERS.find((entry) => entry.value === filter) ?? FILTERS[0];
  // The search: every word typed has to be found (in any order). Its text is built once per client, not per keystroke.
  const texts = useMemo(() => new Map(clients.map((client) => [client.id, searchText(client)])), [clients]);
  const terms = searchTerms(query);
  const found = terms.length === 0 ? clients : clients.filter((client) => matchesTerms(texts.get(client.id) ?? "", terms));
  const shown = found.filter((client) => current.matches(standingOf(client)));
  // Deleting clients can leave fewer pages than the one being shown: stay on the last one.
  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const page = Math.min(pageNumber, pageCount);
  const first = (page - 1) * PAGE_SIZE;
  const onPage = shown.slice(first, first + PAGE_SIZE);

  const toDo = clients.filter((client) => standingOf(client) !== "done").length;
  const selected = detail ? clients.find((client) => client.id === detail.id) : undefined;
  const close = () => setDetail((open) => (open ? { ...open, open: false } : null));

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.headText}>
          <p className="mono eyebrow">Studio</p>
          <h1 className={styles.title}>Works</h1>
          <p className={styles.sub}>
            Each client has their own work. Open a client, upload their films and photographs, then mark the work as done.
            {clients.length > 0 && ` ${toDo === 0 ? "Every client's work is done." : `${toDo} still to do.`}`}
          </p>
        </div>
      </header>

      {clients.length === 0 ? (
        <div className={`${styles.card} ${styles.empty}`}>
          <p className={styles.emptyTitle}>Add a client first</p>
          <p className={styles.emptyText}>A work always belongs to a client: it is what they see in their own area.</p>
          <div className={local.emptyAction}>
            <Link href="/admin/clients" className={`${styles.btn} ${styles.btnPrimary}`}>
              Go to clients
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className={styles.toolbar}>
            <div className={styles.chips} role="group" aria-label="Show clients whose work is">
              {FILTERS.map((entry) => (
                <button
                  key={entry.value}
                  type="button"
                  className={styles.chip}
                  aria-pressed={filter === entry.value}
                  onClick={() => {
                    setFilter(entry.value);
                    setPageNumber(1);
                  }}
                >
                  {entry.label}
                  <span className={styles.chipCount}>{found.filter((client) => entry.matches(standingOf(client))).length}</span>
                </button>
              ))}
            </div>
            <DashSearch
              value={query}
              onChange={(value) => {
                setQuery(value);
                setPageNumber(1);
              }}
              label="Search clients"
              placeholder="Search client, work, collaboration…"
              resultCount={shown.length}
            />
          </div>

          {shown.length === 0 ? (
            <div className={`${styles.card} ${styles.empty}`}>
              <p className={styles.emptyTitle}>Nothing here</p>
              <p className={styles.emptyText}>
                {query.trim()
                  ? `No client matches “${query.trim()}”${filter === "all" ? "" : ` among those whose work is ${current.label.toLowerCase()}`}. Try a name, username, collaboration or the title of a work.`
                  : filter === "done"
                    ? "No client has a finished work yet."
                    : "Every client's work is done."}
              </p>
            </div>
          ) : (
            <ul className={`${styles.card} ${local.clients}`}>
              {onPage.map((client) => {
                const standing = standingOf(client);
                const cover = coverOf(client);
                const line = [client.collab && `Collaborator · ${client.collab}`, client.username && `@${client.username}`].filter(Boolean).join(" · ");
                return (
                  <li key={client.id}>
                    <button
                      type="button"
                      className={local.client}
                      onClick={() => setDetail((open) => ({ id: client.id, open: true, n: (open?.n ?? 0) + 1 }))}
                      aria-label={`Open the work of ${client.name}. ${STANDING_LABEL[standing]}. ${filesOf(client)}.`}
                    >
                      <span className={local.cover} aria-hidden="true">
                        {cover ? (
                          <Image src={cover} alt="" fill sizes="64px" style={{ objectFit: "cover", objectPosition: "50% 35%" }} />
                        ) : (
                          <span className={local.initials}>{initials(client.name)}</span>
                        )}
                      </span>
                      <span className={local.clientText}>
                        <span className={local.clientName}>{client.name}</span>
                        {line && <span className={local.clientLine}>{line}</span>}
                        <span className={local.clientFiles}>
                          {filesOf(client)}
                          {client.works.length > 1 && ` · ${client.works.length} works`}
                        </span>
                      </span>
                      <span className={local.status} data-standing={standing} aria-hidden="true">
                        {STANDING_LABEL[standing]}
                      </span>
                      <svg className={local.chevron} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m9 6 6 6-6 6" />
                      </svg>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <Pager page={page} pageCount={pageCount} from={first} count={onPage.length} total={shown.length} label="Pages of clients" onPage={setPageNumber} />
        </>
      )}

      <DashDialog
        open={Boolean(detail?.open && selected)}
        onClose={close}
        wide
        title={selected ? `Work for ${selected.name}` : "Work"}
        description="Upload this client's films and photographs, then mark the work as done. The client sees what you save in their own area."
      >
        {selected && detail && <ClientWork key={`${selected.id}-${detail.n}`} client={selected} uploads={uploads} onClose={close} />}
      </DashDialog>
    </div>
  );
}

/* ------------------------------------------------------- One client's work */

const NEW = "new";

/**
 * What the dialog shows for a client: the work being made (a client with a single work sees just that), and, if they have
 * several, a tab for each, plus a tab to start another.
 */
function ClientWork({ client, uploads, onClose }: { client: ClientWithWorks; uploads: UploadRecord[]; onClose: () => void }) {
  const works = client.works;
  // Opens on the work still being made, else the newest; a client with none starts one.
  const [activeId, setActiveId] = useState<string>(() => (works.find((work) => work.stage !== "delivered") ?? works[0])?.id ?? NEW);
  const active = works.find((work) => work.id === activeId) ?? null;

  return (
    <div className={local.panel}>
      {works.length > 0 && (
        <div className={local.tabs} role="group" aria-label={`Works of ${client.name}`}>
          {works.map((work) => (
            <button key={work.id} type="button" className={local.tab} aria-pressed={active?.id === work.id} onClick={() => setActiveId(work.id)}>
              {work.title}
              {work.stage === "delivered" && <span className={`mono ${local.tabDone}`}>Done</span>}
            </button>
          ))}
          <button type="button" className={local.tab} data-new="" aria-pressed={active === null} onClick={() => setActiveId(NEW)}>
            + New work
          </button>
        </div>
      )}
      <WorkEditor key={active?.id ?? NEW} client={client} work={active} uploads={uploads} onClose={onClose} />
    </div>
  );
}

/* ------------------------------------------------------------------- Editor */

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

const Cross = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

type Intent = "save" | "done" | "reopen";

/**
 * One work of a client. It lists only this work's own films and photographs, and what is uploaded here goes into it (nothing is
 * picked from a shared pool). "Save" keeps the work as it stands; "Mark as done" saves it and delivers it, so the client's tracker
 * shows it as delivered; "Reopen" takes a delivered work back to editing.
 */
function WorkEditor({ client, work, uploads, onClose }: { client: ClientWithWorks; work: WorkRecord | null; uploads: UploadRecord[]; onClose: () => void }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(saveWorkAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  const done = work?.stage === "delivered";

  // This work's own films and photographs, in order: the first photograph is the cover.
  const [photos, setPhotos] = useState<string[]>(work?.photos ?? []);
  const [reels, setReels] = useState<string[]>(work?.videos ?? []);
  const [note, setNote] = useState(work?.note ?? "");
  // How far the job has got while it is not delivered. (Delivering is the "Mark as done" button.)
  const [stage, setStage] = useState<StageId>(work && work.stage !== "delivered" ? work.stage : "editing");
  // Filled in on the client so the server and browser markup cannot disagree about "today".
  const [today] = useState(() => localISO(new Date()));

  // Files uploaded from this form. They are also in the page's own list once the work has been saved.
  const [uploadedHere, setUploadedHere] = useState<UploadRecord[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [notice, setNotice] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fileOf = useMemo(() => new Map([...uploads, ...uploadedHere].map((upload) => [upload.src, upload])), [uploads, uploadedHere]);
  const sending = transfers.some((transfer) => !transfer.error);
  const busy = pending || sending || deleting;
  const empty = photos.length + reels.length === 0;

  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (result?.ok) close();
  }, [result]);

  const shift = (setList: typeof setPhotos, index: number, by: -1 | 1) =>
    setList((current) => {
      const next = [...current];
      moveWithin(next, index, by);
      return next;
    });
  const take = (setList: typeof setPhotos, src: string) => {
    setNotice("");
    setList((current) => current.filter((entry) => entry !== src));
  };

  const change = (key: string, update: Partial<Transfer> | null) =>
    setTransfers((current) => (update ? current.map((transfer) => (transfer.key === key ? { ...transfer, ...update } : transfer)) : current.filter((transfer) => transfer.key !== key)));

  /** Sends the files, a few photographs at a time. Each one that arrives is added to this work, until it is full. */
  const send = async (files: File[], kind: UploadKind) => {
    const limit = kind === "image" ? MAX_PHOTOS : MAX_FILMS;
    let room = limit - (kind === "image" ? photos.length : reels.length);
    // All the films of a work share one allowance.
    let bytes = reels.reduce((total, src) => total + (fileOf.get(src)?.size ?? 0), 0);
    setNotice("");
    const accepted: File[] = [];
    for (const file of files) {
      let problem = checkFile(file, kind, { client: client.id });
      if (!problem && kind === "video" && bytes + file.size > MAX_FILM_BYTES) problem = `The films of a work can take ${formatBytes(MAX_FILM_BYTES)} in all. There is not room for this one.`;
      if (problem) {
        const error = problem;
        setTransfers((current) => [...current, { key: crypto.randomUUID(), kind, name: file.name, progress: 0, error }]);
        continue;
      }
      // Stop before sending a file there is no room for, rather than upload it and leave it unused.
      if (accepted.length >= room) {
        setNotice(`A work can hold ${limit} ${kind === "image" ? "photographs" : "films"} at most. Take one out to add another.`);
        break;
      }
      accepted.push(file);
      if (kind === "video") bytes += file.size;
    }

    await inOrder(
      accepted,
      kind === "image" ? 3 : 1,
      async (file) => {
        const key = crypto.randomUUID();
        setTransfers((current) => [...current, { key, kind, name: file.name, progress: 0 }]);
        try {
          let upload = await uploadFile(file, (progress) => change(key, { progress }), { client: client.id });
          // A film also gets its cover: a still taken from it, kept with it. Without one (the browser cannot read this film), it shows its first moments instead.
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
        else setReels(add);
      },
    );
  };

  // Leaving while files are going would stop them: the browser asks first.
  useEffect(() => {
    if (!sending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [sending]);

  // Sent through a transition rather than `action={…}`: React empties a form after its action runs, which would wipe the
  // fields whenever the server turns the work down. The button that was pressed says what to do (`intent`).
  const submit = (intent: Intent) => {
    const form = formRef.current;
    if (!form || !form.reportValidity()) return;
    const data = new FormData(form);
    data.set("intent", intent);
    startTransition(() => action(data));
  };

  const remove = () => {
    if (!work) return;
    setDeleting(true);
    startTransition(async () => {
      const data = new FormData();
      data.set("id", work.id);
      await deleteWorkAction(data);
      onClose();
    });
  };

  const firstName = client.name.split(" ")[0];

  return (
    <form
      ref={formRef}
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        submit("save");
      }}
    >
      {work && <input type="hidden" name="id" value={work.id} />}
      <input type="hidden" name="clientId" value={client.id} />
      {done && <input type="hidden" name="stage" value="delivered" />}
      {photos.map((src) => (
        <input key={src} type="hidden" name="photos" value={src} />
      ))}
      {reels.map((src) => (
        <input key={src} type="hidden" name="videos" value={src} />
      ))}

      <div className={local.state} data-standing={done ? "done" : work ? "open" : "none"}>
        <span className={local.status} data-standing={done ? "done" : work ? "open" : "none"}>
          {done ? `Done · ${work?.deliveredOn ? formatDate(work.deliveredOn) : "delivered"}` : work ? "In progress" : "New work"}
        </span>
        <p className={local.stateText}>
          {done
            ? `${firstName} can see everything below. Reopen the work to keep adding to it.`
            : work
              ? `${firstName} already sees what is saved. Mark the work as done when it is complete.`
              : `Upload ${firstName}'s films and photographs below, then save the work, or mark it as done.`}
        </p>
        {done && (
          <button type="button" className={`${styles.btn} ${styles.btnSmall}`} onClick={() => submit("reopen")} disabled={busy}>
            Reopen
          </button>
        )}
      </div>

      <div className={styles.field}>
        <label htmlFor="work-title" className="mono eyebrow">
          Title
        </label>
        <input
          id="work-title"
          name="title"
          className={styles.control}
          maxLength={120}
          defaultValue={work?.title ?? (client.collab || `Work for ${client.name}`)}
          required
          autoComplete="off"
          placeholder="Spring campaign, Maison Firdaws"
        />
      </div>

      <fieldset className={local.files}>
        <legend className="mono eyebrow">
          Films <span style={{ textTransform: "none", opacity: 0.7 }}>· {reels.length} of {MAX_FILMS}</span>
        </legend>
        {reels.length > 0 && (
          <ol className={films.films}>
            {reels.map((src, index) => {
              const file = fileOf.get(src);
              const name = file?.name ?? FILM_TITLE_BY_SRC.get(src) ?? `Film ${index + 1}`;
              return (
                <li key={src} className={films.filmRow}>
                  <span className={films.filmThumb}>
                    {file?.poster ? (
                      <Image src={file.poster} alt="" fill sizes="72px" style={{ objectFit: "cover" }} />
                    ) : (
                      <video src={`${src}#t=0.1`} preload="metadata" muted playsInline tabIndex={-1} aria-hidden="true" />
                    )}
                  </span>
                  <span className={films.filmText}>
                    <span className={films.filmName}>{name}</span>
                    <span className={films.filmMeta}>
                      Film {index + 1}
                      {file ? ` · ${formatBytes(file.size)}` : ""}
                    </span>
                  </span>
                  <span className={films.filmButtons}>
                    <button type="button" className={chosen.mini} disabled={index === 0} onClick={() => shift(setReels, index, -1)} aria-label={`Move film ${index + 1} earlier`}>
                      <Arrow direction="up" />
                    </button>
                    <button type="button" className={chosen.mini} onClick={() => take(setReels, src)} aria-label={`Remove film ${index + 1} from this work`}>
                      <Cross />
                    </button>
                    <button type="button" className={chosen.mini} disabled={index === reels.length - 1} onClick={() => shift(setReels, index, 1)} aria-label={`Move film ${index + 1} later`}>
                      <Arrow direction="down" />
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        <UploadZone kind="video" label="Upload films" hint={`From this device. MP4, WebM or MOV, up to ${formatBytes(MAX_FILM_BYTES)} in all. You can also drop them here.`} onFiles={(files) => send(files, "video")} />
        <Transfers transfers={transfers.filter((transfer) => transfer.kind === "video")} onDismiss={(key) => change(key, null)} />
      </fieldset>

      <fieldset className={local.files}>
        <legend className="mono eyebrow">
          Photographs <span style={{ textTransform: "none", opacity: 0.7 }}>· {photos.length} of {MAX_PHOTOS}; the first is the cover</span>
        </legend>
        {photos.length > 0 && (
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
                  <button type="button" className={chosen.mini} disabled={index === 0} onClick={() => shift(setPhotos, index, -1)} aria-label={`Move photograph ${index + 1} earlier`}>
                    <Arrow direction="left" />
                  </button>
                  <button type="button" className={chosen.mini} onClick={() => take(setPhotos, src)} aria-label={`Remove photograph ${index + 1} from this work`}>
                    <Cross />
                  </button>
                  <button type="button" className={chosen.mini} disabled={index === photos.length - 1} onClick={() => shift(setPhotos, index, 1)} aria-label={`Move photograph ${index + 1} later`}>
                    <Arrow direction="right" />
                  </button>
                </span>
              </li>
            ))}
          </ol>
        )}
        <UploadZone kind="image" label="Upload photographs" hint="From this device. JPEG, PNG, WebP or AVIF, up to 25 MB each. You can also drop them here." onFiles={(files) => send(files, "image")} />
        <Transfers transfers={transfers.filter((transfer) => transfer.kind === "image")} onDismiss={(key) => change(key, null)} />
      </fieldset>

      <UploadNote text={notice} />

      <div className={styles.field}>
        <label htmlFor="work-note" className="mono eyebrow">
          Note to the client <span style={{ textTransform: "none", opacity: 0.7 }}>· optional · {note.length} / 1500</span>
        </label>
        <textarea
          id="work-note"
          name="note"
          className={`${styles.control} ${styles.textarea}`}
          maxLength={1500}
          value={note}
          onChange={(changed) => setNote(changed.target.value)}
          placeholder="A few words about the session, what you kept, how to use the images."
        />
      </div>

      <details className={local.details}>
        <summary className={local.summary}>
          <span className="mono eyebrow">Details</span>
          <span className={local.summaryHint}>Category, session date{done ? "" : " and progress"}</span>
        </summary>
        <div className={local.detailsBody}>
          <div className={styles.row}>
            <div className={styles.field}>
              <label htmlFor="work-category" className="mono eyebrow">
                Category
              </label>
              <select id="work-category" name="category" className={styles.control} defaultValue={work?.category ?? WORK_CATEGORIES[0]}>
                {WORK_CATEGORIES.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="work-date" className="mono eyebrow">
                Session date
              </label>
              <input id="work-date" name="shotOn" type="date" className={styles.control} defaultValue={work?.shotOn ?? today} required />
            </div>
          </div>
          {!done && (
            <div className={styles.field}>
              <label htmlFor="work-stage" className="mono eyebrow">
                Progress shown to the client
              </label>
              <select id="work-stage" name="stage" className={styles.control} value={stage} onChange={(changed) => setStage(changed.target.value as StageId)} aria-describedby="work-stage-hint">
                {STAGES.filter((entry) => entry.id !== "delivered").map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </select>
              <p id="work-stage-hint" className={local.fieldHint}>
                {STAGES.find((entry) => entry.id === stage)?.hint}
              </p>
            </div>
          )}
        </div>
      </details>

      {result && !result.ok && (
        <p role="alert" className={styles.alert}>
          {result.error}
        </p>
      )}

      {confirming && work ? (
        <div className={local.confirm} role="group" aria-label="Delete this work">
          <p className={local.confirmText}>
            Delete “{work.title}”? It disappears from {firstName}&apos;s area, with its note and its {mediaCount(work) === 1 ? "file" : `${mediaCount(work)} files`}. Files you uploaded for it are deleted too.
          </p>
          <div className={styles.btnRow}>
            <button type="button" className={styles.btn} onClick={() => setConfirming(false)} disabled={deleting}>
              Keep it
            </button>
            <button type="button" className={`${styles.btn} ${styles.btnDark}`} onClick={remove} disabled={deleting}>
              {deleting ? "Deleting…" : "Delete work"}
            </button>
          </div>
        </div>
      ) : (
        <div className={local.footer}>
          {work && (
            <button type="button" className={`${styles.btn} ${styles.btnDanger} ${local.delete}`} onClick={() => setConfirming(true)} disabled={busy}>
              Delete work
            </button>
          )}
          <div className={`${styles.formActions} ${local.footerActions}`}>
            <button type="button" className={styles.btn} onClick={onClose}>
              Close
            </button>
            <button type="submit" className={`${styles.btn} ${done ? styles.btnPrimary : ""}`} disabled={busy}>
              {pending ? "Saving…" : sending ? "Uploading…" : work ? "Save changes" : "Save work"}
            </button>
            {!done && (
              <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => submit("done")} disabled={busy || empty} aria-describedby={empty ? "work-done-hint" : undefined}>
                Mark as done
              </button>
            )}
          </div>
          {!done && empty && (
            <p id="work-done-hint" className={`${local.fieldHint} ${local.doneHint}`}>
              Upload at least one film or photograph to mark the work as done.
            </p>
          )}
        </div>
      )}
    </form>
  );
}

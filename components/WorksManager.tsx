"use client";

import Image from "next/image";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useEffectEvent, useState } from "react";
import { deleteWorkAction, saveWorkAction, setWorkStage, type FormResult } from "@/app/admin/actions";
import { localISO } from "@/lib/availability";
import { PHOTO_LIBRARY, VIDEO_LIBRARY } from "@/lib/content";
import type { WorkWithClient } from "@/lib/dal";
import { STAGES, WORK_CATEGORIES, formatDate, mediaCount, stageIndex, type Client, type StageId } from "@/lib/dashboard";
import DashDialog from "./DashDialog";
import styles from "./Dash.module.css";
import local from "./WorksManager.module.css";

/** The same limits as the server (see saveWorkAction), so the picker stops where the server would refuse. */
const MAX_PHOTOS = 40;
const MAX_VIDEOS = 20;

type Editing = WorkWithClient | "new" | null;
type Filter = "all" | StageId;

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** "3 photos · 1 video", or "Nothing in the gallery yet". */
function mediaSummary(work: WorkWithClient) {
  const photos = work.photos.length;
  const videos = work.videos?.length ?? 0;
  if (photos + videos === 0) return "Nothing in the gallery yet";
  return [photos > 0 && plural(photos, "photo"), videos > 0 && plural(videos, "video")].filter(Boolean).join(" · ");
}

export default function WorksManager({ works, clients }: { works: WorkWithClient[]; clients: Client[] }) {
  const [editing, setEditing] = useState<Editing>(null);
  const [removing, setRemoving] = useState<WorkWithClient | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  const groups = STAGES.map((stage) => ({ stage, items: works.filter((work) => work.stage === stage.id) })).filter(
    ({ stage }) => filter === "all" || filter === stage.id,
  );

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.headText}>
          <p className="mono eyebrow">Studio</p>
          <h1 className={styles.title}>Works</h1>
          <p className={styles.sub}>
            Every job, from the confirmed booking to the delivered gallery. Each client sees their own works, with the stage you set here, your note and the photographs.
          </p>
        </div>
        <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => setEditing("new")} disabled={clients.length === 0}>
          New work
        </button>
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
      ) : works.length === 0 ? (
        <div className={`${styles.card} ${styles.empty}`}>
          <p className={styles.emptyTitle}>No works yet</p>
          <p className={styles.emptyText}>Create one when a session is booked. Move it forward as the job goes on, and deliver it when the photographs are ready.</p>
        </div>
      ) : (
        <>
          <div className={styles.toolbar}>
            <div className={styles.chips} role="group" aria-label="Show works at stage">
              <button type="button" className={styles.chip} aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
                All <span className={styles.chipCount}>{works.length}</span>
              </button>
              {STAGES.map((stage) => (
                <button key={stage.id} type="button" className={styles.chip} aria-pressed={filter === stage.id} onClick={() => setFilter(stage.id)}>
                  {stage.label} <span className={styles.chipCount}>{works.filter((work) => work.stage === stage.id).length}</span>
                </button>
              ))}
            </div>
          </div>

          <div className={local.groups}>
            {groups.map(({ stage, items }) => (
              <section key={stage.id} id={`stage-${stage.id}`} className={styles.section} aria-labelledby={`stage-${stage.id}-title`}>
                <div className={styles.sectionHead}>
                  <h2 id={`stage-${stage.id}-title`} className={styles.h2}>
                    {stage.label} <span className={`mono ${local.count}`}>{items.length}</span>
                  </h2>
                  <span className={local.hint}>{stage.hint}</span>
                </div>

                {items.length === 0 ? (
                  <p className={local.nothing}>Nothing at this stage.</p>
                ) : (
                  <ul className={`${styles.card} ${local.list}`}>
                    {items.map((work) => {
                      const next = STAGES[stageIndex(work.stage) + 1];
                      // A gallery cannot be delivered with nothing in it (the server refuses too).
                      const empty = mediaCount(work) === 0;
                      const blocked = next?.id === "delivered" && empty;

                      return (
                        <li key={work.id} className={local.row}>
                          <span className={local.cover}>
                            {work.photos[0] ? (
                              <Image src={work.photos[0]} alt="" fill sizes="72px" style={{ objectFit: "cover", objectPosition: "50% 35%" }} />
                            ) : (
                              <span className={local.noCover} aria-hidden="true" />
                            )}
                          </span>

                          <div className={local.text}>
                            <h3 className={local.name}>{work.title}</h3>
                            <p className={local.meta}>
                              {work.clientName}
                              {work.clientCompany && ` · ${work.clientCompany}`} · {work.category} · {formatDate(work.shotOn)}
                            </p>
                            <p className={local.media}>
                              {mediaSummary(work)}
                              {work.deliveredOn && ` · delivered ${formatDate(work.deliveredOn)}`}
                            </p>
                            {blocked && <p className={local.warn}>Add a photo or a video to deliver this work.</p>}
                          </div>

                          <div className={`${styles.btnRow} ${local.actions}`}>
                            {next && (
                              <form action={setWorkStage}>
                                <input type="hidden" name="id" value={work.id} />
                                <input type="hidden" name="stage" value={next.id} />
                                <button
                                  type="submit"
                                  className={`${styles.btn} ${styles.btnSmall} ${styles.btnPrimary}`}
                                  disabled={blocked}
                                  aria-label={`Move ${work.title} to ${next.label}`}
                                >
                                  Move to {next.label}
                                </button>
                              </form>
                            )}
                            <button type="button" className={`${styles.btn} ${styles.btnSmall}`} onClick={() => setEditing(work)} aria-label={`Edit ${work.title}`}>
                              Edit
                            </button>
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`}
                              onClick={() => setRemoving(work)}
                              aria-label={`Delete ${work.title}`}
                            >
                              Delete
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </>
      )}

      <DashDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        wide
        title={editing === "new" ? "New work" : "Edit work"}
        description="Choose the client, describe the session and set where the job stands. The client sees the stage, your note and the photographs."
      >
        {editing && (
          <WorkForm key={editing === "new" ? "new" : editing.id} work={editing === "new" ? null : editing} clients={clients} onClose={() => setEditing(null)} />
        )}
      </DashDialog>

      <DashDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title="Delete this work?"
        description={removing ? `“${removing.title}” disappears from ${removing.clientName}'s area, with its note and gallery. The photo files themselves are not touched.` : undefined}
      >
        {removing && (
          <form
            className={styles.form}
            action={async (formData) => {
              await deleteWorkAction(formData);
              setRemoving(null);
            }}
          >
            <input type="hidden" name="id" value={removing.id} />
            <div className={styles.formActions}>
              <button type="button" className={styles.btn} onClick={() => setRemoving(null)}>
                Keep it
              </button>
              <button type="submit" className={`${styles.btn} ${styles.btnDark}`}>
                Delete work
              </button>
            </div>
          </form>
        )}
      </DashDialog>
    </div>
  );
}

/* ------------------------------------------------------------------ Form */

function WorkForm({ work, clients, onClose }: { work: WorkWithClient | null; clients: Client[]; onClose: () => void }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(saveWorkAction, null);
  const [stage, setStage] = useState<StageId>(work?.stage ?? "booked");
  const [photos, setPhotos] = useState<string[]>(work?.photos ?? []);
  const [videos, setVideos] = useState<string[]>(work?.videos ?? []);
  const [note, setNote] = useState(work?.note ?? "");
  // Filled in on the client so the server and browser markup cannot disagree about "today".
  const [today] = useState(() => localISO(new Date()));

  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (result?.ok) close();
  }, [result]);

  const togglePhoto = (src: string) =>
    setPhotos((current) => {
      if (current.includes(src)) return current.filter((entry) => entry !== src);
      return current.length >= MAX_PHOTOS ? current : [...current, src];
    });

  const toggleVideo = (src: string) =>
    setVideos((current) => {
      if (current.includes(src)) return current.filter((entry) => entry !== src);
      return current.length >= MAX_VIDEOS ? current : [...current, src];
    });

  const stageInfo = STAGES.find((entry) => entry.id === stage);
  const needsMedia = stage === "delivered" && photos.length + videos.length === 0;

  return (
    // Sent through a transition rather than `action={…}`: React empties a form after its action runs, which
    // would wipe the fields whenever the server turns the work down.
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
    >
      {work && <input type="hidden" name="id" value={work.id} />}
      {photos.map((src) => (
        <input key={src} type="hidden" name="photos" value={src} />
      ))}
      {videos.map((src) => (
        <input key={src} type="hidden" name="videos" value={src} />
      ))}

      <div className={styles.field}>
        <label htmlFor="work-title" className="mono eyebrow">
          Title
        </label>
        <input id="work-title" name="title" className={styles.control} maxLength={120} defaultValue={work?.title ?? ""} required autoComplete="off" placeholder="Spring campaign, Maison Firdaws" />
      </div>

      <div className={styles.row}>
        <div className={styles.field}>
          <label htmlFor="work-client" className="mono eyebrow">
            Client
          </label>
          <select id="work-client" name="clientId" className={styles.control} defaultValue={work?.clientId ?? ""} required>
            <option value="" disabled>
              Choose a client
            </option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
                {client.company ? ` · ${client.company}` : ""}
              </option>
            ))}
          </select>
        </div>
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
      </div>

      <div className={styles.row}>
        <div className={styles.field}>
          <label htmlFor="work-date" className="mono eyebrow">
            Session date
          </label>
          <input id="work-date" name="shotOn" type="date" className={styles.control} defaultValue={work?.shotOn ?? today} required />
        </div>
        <div className={styles.field}>
          <label htmlFor="work-stage" className="mono eyebrow">
            Stage
          </label>
          <select
            id="work-stage"
            name="stage"
            className={styles.control}
            value={stage}
            onChange={(changed) => setStage(changed.target.value as StageId)}
            aria-describedby="work-stage-hint"
          >
            {STAGES.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </select>
          <p id="work-stage-hint" className={local.fieldHint}>
            {stageInfo?.hint}
          </p>
        </div>
      </div>

      <div className={styles.field}>
        <label htmlFor="work-note" className="mono eyebrow">
          Note to the client <span style={{ textTransform: "none", opacity: 0.7 }}>· {note.length} / 1500</span>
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

      {VIDEO_LIBRARY.length > 0 && (
        <fieldset className={local.videos}>
          <legend className="mono eyebrow">
            Videos <span style={{ textTransform: "none", opacity: 0.7 }}>· {videos.length} selected</span>
          </legend>
          <ul className={local.videoList}>
            {VIDEO_LIBRARY.map((video) => (
              <li key={video.src}>
                <label className={local.check}>
                  <input type="checkbox" checked={videos.includes(video.src)} onChange={() => toggleVideo(video.src)} />
                  <span>{video.title}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      <fieldset className={local.picker}>
        <legend className="mono eyebrow">
          Photographs{" "}
          <span style={{ textTransform: "none", opacity: 0.7 }}>
            · {photos.length} of {MAX_PHOTOS} selected, in the order you tap them; the first is the cover
          </span>
        </legend>
        <ul className={local.thumbs}>
          {PHOTO_LIBRARY.map((photo) => {
            const position = photos.indexOf(photo.src);
            return (
              <li key={photo.src}>
                <button type="button" className={local.thumb} aria-pressed={position !== -1} aria-label={photo.alt} onClick={() => togglePhoto(photo.src)}>
                  <Image src={photo.src} alt="" fill sizes="110px" style={{ objectFit: "cover", objectPosition: "50% 35%" }} />
                  {position !== -1 && (
                    <span className={`mono ${local.order}`} aria-hidden="true">
                      {position === 0 ? "Cover" : position + 1}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </fieldset>

      {needsMedia && (
        <p className={local.fieldHint} role="status">
          A work can only be delivered with at least one photograph or video in it.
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
        <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={pending}>
          {pending ? "Saving…" : work ? "Save changes" : "Create work"}
        </button>
      </div>
    </form>
  );
}

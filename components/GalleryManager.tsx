"use client";

import Image from "./MediaImage";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useEffectEvent, useState } from "react";
import type { FormResult } from "@/app/(site)/admin/actions";
import {
  deleteGalleryCategoryAction,
  deleteGalleryProjectAction,
  moveGalleryCategoryAction,
  moveGalleryProjectAction,
  saveGalleryCategoryAction,
  saveGalleryProjectAction,
} from "@/app/(site)/admin/gallery-actions";
import { PHOTO_LIBRARY } from "@/lib/content";
import {
  CATEGORY_NAME_MAX,
  MAX_CATEGORIES,
  MAX_IMAGES,
  MAX_PROJECTS,
  PROJECT_TITLE_MAX,
  moveWithin,
  type NumberedCategory,
  type NumberedProject,
} from "@/lib/gallery-model";
import DashDialog from "./DashDialog";
import GalleryTabs from "./GalleryTabs";
import styles from "./Dash.module.css";
import local from "./GalleryManager.module.css";
import order from "./CollabManager.module.css";
import picker from "./WorksManager.module.css";
import { Transfers, UploadNote, UploadZone, type Transfer } from "./UploadControls";
import { checkFile, inOrder, uploadFile } from "./uploadFile";

/**
 * The "Selected Photographs" gallery, in three levels: categories (the tabs), the projects in each
 * category, and the photographs in each project. The order shown here is the order visitors see.
 */

const ALT_BY_SRC = new Map(PHOTO_LIBRARY.map((photo) => [photo.src, photo.alt]));

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

type ProjectEditing = { project: NumberedProject | null; categoryId: string };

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

/** One of the two order buttons: a form of its own, so it needs no script to work. */
function Move({
  action,
  id,
  label,
  direction,
  disabled,
}: {
  action: (formData: FormData) => Promise<void>;
  id: string;
  label: string;
  direction: "up" | "down";
  disabled: boolean;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="direction" value={direction} />
      <button type="submit" className={order.move} disabled={disabled} aria-label={`Move ${label} ${direction}`}>
        <Arrow direction={direction} />
      </button>
    </form>
  );
}

export default function GalleryManager({ categories }: { categories: NumberedCategory[] }) {
  const [editingCategory, setEditingCategory] = useState<NumberedCategory | "new" | null>(null);
  const [removingCategory, setRemovingCategory] = useState<NumberedCategory | null>(null);
  const [editingProject, setEditingProject] = useState<ProjectEditing | null>(null);
  const [removingProject, setRemovingProject] = useState<NumberedProject | null>(null);

  const projectTotal = categories.reduce((total, category) => total + category.projects.length, 0);

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.headText}>
          <p className="mono eyebrow">Studio</p>
          <h1 className={styles.title}>Gallery</h1>
          <p className={styles.sub}>
            The “Selected Photographs” on your home page. Add a category (a tab), put projects in it, and upload the photographs of each project: every project has its own.
            The order here is the order visitors see, and every change appears on the site straight away.
          </p>
          {categories.length > 0 && (
            <p className={`mono eyebrow ${local.totals}`}>
              {plural(categories.length, "category", "categories")} · {plural(projectTotal, "project")}
            </p>
          )}
        </div>
        <div className={styles.btnRow}>
          <Link href="/#gallery" target="_blank" className={styles.btn}>
            View the gallery
          </Link>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => setEditingCategory("new")}
            disabled={categories.length >= MAX_CATEGORIES}
          >
            Add category
          </button>
        </div>
      </header>

      <GalleryTabs current="/admin/gallery" />

      {categories.length === 0 ? (
        <div className={`${styles.card} ${styles.empty}`}>
          <p className={styles.emptyTitle}>No categories yet</p>
          <p className={styles.emptyText}>
            The gallery says “New projects are on their way” until you add one. Start with a category such as Portraits, then add its projects.
          </p>
        </div>
      ) : (
        <ol className={local.categories}>
          {categories.map((category, index) => (
            <li key={category.id} className={`${styles.card} ${local.category}`}>
              <div className={local.head}>
                <div className={local.headText}>
                  <h2 className={local.name}>{category.name}</h2>
                  <p className={local.meta}>
                    {category.projects.length === 0
                      ? "No projects yet, so this tab is hidden on the site"
                      : plural(category.projects.length, "project")}
                  </p>
                </div>

                <div className={local.tools}>
                  <div className={local.order} role="group" aria-label={`Order of ${category.name}`}>
                    <Move action={moveGalleryCategoryAction} id={category.id} label={category.name} direction="up" disabled={index === 0} />
                    <Move
                      action={moveGalleryCategoryAction}
                      id={category.id}
                      label={category.name}
                      direction="down"
                      disabled={index === categories.length - 1}
                    />
                  </div>
                  <button type="button" className={`${styles.btn} ${styles.btnSmall}`} onClick={() => setEditingCategory(category)}>
                    Rename
                  </button>
                  <button type="button" className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`} onClick={() => setRemovingCategory(category)}>
                    Delete
                  </button>
                </div>
              </div>

              {category.projects.length === 0 ? (
                <p className={local.noProjects}>Add the first project of this category: a title and its own photographs.</p>
              ) : (
                <ol className={local.projects}>
                  {category.projects.map((project, position) => (
                    <li key={project.id} className={local.project}>
                      <span className={`mono ${local.number}`}>{project.number}</span>
                      <span className={local.cover}>
                        {project.images[0] && (
                          <Image src={project.images[0].src} alt="" fill sizes="72px" style={{ objectFit: "cover", objectPosition: "50% 35%" }} />
                        )}
                      </span>
                      <div className={local.text}>
                        <h3 className={local.projectName}>{project.title}</h3>
                        <p className={local.projectMeta}>{plural(project.images.length, "photograph")}</p>
                      </div>

                      <div className={local.order} role="group" aria-label={`Order of ${project.title}`}>
                        <Move action={moveGalleryProjectAction} id={project.id} label={project.title} direction="up" disabled={position === 0} />
                        <Move
                          action={moveGalleryProjectAction}
                          id={project.id}
                          label={project.title}
                          direction="down"
                          disabled={position === category.projects.length - 1}
                        />
                      </div>

                      <div className={`${styles.btnRow} ${local.actions}`}>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnSmall}`}
                          onClick={() => setEditingProject({ project, categoryId: category.id })}
                        >
                          Edit
                        </button>
                        <button type="button" className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`} onClick={() => setRemovingProject(project)}>
                          Delete
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
              )}

              <div className={local.foot}>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnSmall}`}
                  onClick={() => setEditingProject({ project: null, categoryId: category.id })}
                  disabled={category.projects.length >= MAX_PROJECTS}
                  aria-label={`Add a project to ${category.name}`}
                >
                  Add project
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}

      {/* ---- Category: add or rename ---- */}
      <DashDialog
        open={editingCategory !== null}
        onClose={() => setEditingCategory(null)}
        title={editingCategory === "new" ? "Add a category" : "Rename category"}
        description="A category is a tab of the gallery. Visitors pick it to see only its projects."
      >
        {editingCategory && (
          <CategoryForm
            key={editingCategory === "new" ? "new" : editingCategory.id}
            category={editingCategory === "new" ? null : editingCategory}
            onClose={() => setEditingCategory(null)}
          />
        )}
      </DashDialog>

      {/* ---- Category: delete ---- */}
      <DashDialog
        open={removingCategory !== null}
        onClose={() => setRemovingCategory(null)}
        title="Delete this category?"
        description={
          removingCategory
            ? removingCategory.projects.length > 0
              ? `“${removingCategory.name}” and its ${plural(removingCategory.projects.length, "project")} disappear from the gallery. Photographs you uploaded that are used nowhere else are deleted.`
              : `“${removingCategory.name}” disappears from the gallery.`
            : undefined
        }
      >
        {removingCategory && (
          <form
            className={styles.form}
            action={async (formData) => {
              await deleteGalleryCategoryAction(formData);
              setRemovingCategory(null);
            }}
          >
            <input type="hidden" name="id" value={removingCategory.id} />
            <div className={styles.formActions}>
              <button type="button" className={styles.btn} onClick={() => setRemovingCategory(null)}>
                Keep it
              </button>
              <button type="submit" className={`${styles.btn} ${styles.btnDark}`}>
                Delete category
              </button>
            </div>
          </form>
        )}
      </DashDialog>

      {/* ---- Project: add or edit ---- */}
      <DashDialog
        open={editingProject !== null}
        onClose={() => setEditingProject(null)}
        wide
        title={editingProject?.project ? "Edit project" : "Add a project"}
        description="The title, the category it is in, and this project's own photographs. Upload them here; the first one is the cover on the gallery card."
      >
        {editingProject && (
          <ProjectForm
            key={editingProject.project?.id ?? `new-${editingProject.categoryId}`}
            project={editingProject.project}
            categoryId={editingProject.categoryId}
            categories={categories}
            onClose={() => setEditingProject(null)}
          />
        )}
      </DashDialog>

      {/* ---- Project: delete ---- */}
      <DashDialog
        open={removingProject !== null}
        onClose={() => setRemovingProject(null)}
        title="Delete this project?"
        description={removingProject ? `“${removingProject.title}” disappears from the gallery. Photographs you uploaded that are used nowhere else are deleted.` : undefined}
      >
        {removingProject && (
          <form
            className={styles.form}
            action={async (formData) => {
              await deleteGalleryProjectAction(formData);
              setRemovingProject(null);
            }}
          >
            <input type="hidden" name="id" value={removingProject.id} />
            <div className={styles.formActions}>
              <button type="button" className={styles.btn} onClick={() => setRemovingProject(null)}>
                Keep it
              </button>
              <button type="submit" className={`${styles.btn} ${styles.btnDark}`}>
                Delete project
              </button>
            </div>
          </form>
        )}
      </DashDialog>
    </div>
  );
}

/* ------------------------------------------------------------ Category form */

function CategoryForm({ category, onClose }: { category: NumberedCategory | null; onClose: () => void }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(saveGalleryCategoryAction, null);

  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (result?.ok) close();
  }, [result]);

  return (
    // Sent through a transition rather than `action={…}`: React empties a form after its action runs, which
    // would wipe the field whenever the server turns the name down.
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
    >
      {category && <input type="hidden" name="id" value={category.id} />}

      <div className={styles.field}>
        <label htmlFor="gallery-category-name" className="mono eyebrow">
          Name
        </label>
        <input
          id="gallery-category-name"
          name="name"
          className={styles.control}
          maxLength={CATEGORY_NAME_MAX}
          defaultValue={category?.name ?? ""}
          required
          autoComplete="off"
          autoFocus
          placeholder="Portraits"
        />
      </div>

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
          {pending ? "Saving…" : category ? "Save name" : "Add category"}
        </button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------- Project form */

function ProjectForm({
  project,
  categoryId,
  categories,
  onClose,
}: {
  project: NumberedProject | null;
  categoryId: string;
  categories: NumberedCategory[];
  onClose: () => void;
}) {
  const [result, action, pending] = useActionState<FormResult, FormData>(saveGalleryProjectAction, null);
  // This project's own photographs, in order: the first is the cover. Nothing from any other project is offered here: they
  // are uploaded from this form, or chosen from the site's library.
  const [photos, setPhotos] = useState<string[]>(project?.images.map((image) => image.src) ?? []);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [note, setNote] = useState("");
  const sending = transfers.some((transfer) => !transfer.error);

  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (result?.ok) close();
  }, [result]);

  const shift = (index: number, by: -1 | 1) =>
    setPhotos((current) => {
      const next = [...current];
      moveWithin(next, index, by);
      return next;
    });

  const toggle = (src: string) => {
    setNote("");
    setPhotos((current) => (current.includes(src) ? current.filter((entry) => entry !== src) : current.length >= MAX_IMAGES ? current : [...current, src]));
  };

  const change = (key: string, update: Partial<Transfer> | null) =>
    setTransfers((current) => (update ? current.map((transfer) => (transfer.key === key ? { ...transfer, ...update } : transfer)) : current.filter((transfer) => transfer.key !== key)));

  /** Sends the photographs, a few at a time. Each one that arrives is added to this project, until it is full. */
  const send = async (files: File[]) => {
    const room = MAX_IMAGES - photos.length;
    setNote("");
    const accepted: File[] = [];
    for (const file of files) {
      const problem = checkFile(file, "image", "site");
      if (problem) {
        setTransfers((current) => [...current, { key: crypto.randomUUID(), kind: "image", name: file.name, progress: 0, error: problem }]);
        continue;
      }
      // Stop before sending a photograph there is no room for, rather than upload it and leave it unused.
      if (accepted.length >= room) {
        setNote(`A project can show ${MAX_IMAGES} photographs at most. Take one out to add another.`);
        break;
      }
      accepted.push(file);
    }

    await inOrder(
      accepted,
      3,
      async (file) => {
        const key = crypto.randomUUID();
        setTransfers((current) => [...current, { key, kind: "image", name: file.name, progress: 0 }]);
        try {
          const upload = await uploadFile(file, (progress) => change(key, { progress }), "site");
          change(key, null);
          return upload;
        } catch (error) {
          change(key, { error: error instanceof Error ? error.message : "The upload failed. Please try again." });
          return null;
        }
      },
      (upload) => setPhotos((current) => (current.includes(upload.src) || current.length >= MAX_IMAGES ? current : [...current, upload.src])),
    );
  };

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
    >
      {project && <input type="hidden" name="id" value={project.id} />}
      {photos.map((src) => (
        <input key={src} type="hidden" name="photos" value={src} />
      ))}

      <div className={styles.row}>
        <div className={styles.field}>
          <label htmlFor="gallery-project-title" className="mono eyebrow">
            Title
          </label>
          <input
            id="gallery-project-title"
            name="title"
            className={styles.control}
            maxLength={PROJECT_TITLE_MAX}
            defaultValue={project?.title ?? ""}
            required
            autoComplete="off"
            placeholder="Lumière du Matin"
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="gallery-project-category" className="mono eyebrow">
            Category
          </label>
          <select id="gallery-project-category" name="categoryId" className={styles.control} defaultValue={categoryId}>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <fieldset className={picker.picker}>
        <legend className="mono eyebrow">
          Photographs{" "}
          <span style={{ textTransform: "none", opacity: 0.7 }}>
            · {photos.length} of {MAX_IMAGES}, in the order visitors see them; the first is the cover
          </span>
        </legend>
        {photos.length > 0 ? (
          <ol className={local.chosen}>
            {photos.map((src, index) => (
              <li key={src} className={local.chosenItem}>
                <span className={local.chosenThumb}>
                  <Image src={src} alt={ALT_BY_SRC.get(src) ?? ""} fill sizes="84px" style={{ objectFit: "cover", objectPosition: "50% 35%" }} />
                  <span className={`mono ${local.chosenTag}`} aria-hidden="true">
                    {index === 0 ? "Cover" : index + 1}
                  </span>
                </span>
                <span className={local.chosenButtons}>
                  <button type="button" className={local.mini} disabled={index === 0} onClick={() => shift(index, -1)} aria-label={`Move photograph ${index + 1} earlier`}>
                    <Arrow direction="left" />
                  </button>
                  <button type="button" className={local.mini} onClick={() => toggle(src)} aria-label={`Remove photograph ${index + 1} from this project`}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                      <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className={local.mini}
                    disabled={index === photos.length - 1}
                    onClick={() => shift(index, 1)}
                    aria-label={`Move photograph ${index + 1} later`}
                  >
                    <Arrow direction="right" />
                  </button>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className={picker.fieldHint}>No photographs yet. Upload or choose the first one: it becomes the cover.</p>
        )}
        <UploadZone kind="image" label="Upload photographs" hint="From this device. JPEG, PNG, WebP or AVIF, up to 50 MB each. You can also drop them here." onFiles={send} />
        <Transfers transfers={transfers} onDismiss={(key) => change(key, null)} />
        <p className={picker.fieldHint}>Or choose from the site&apos;s photographs:</p>
        <ul className={local.chosen}>
          {PHOTO_LIBRARY.map((photo) => {
            const on = photos.includes(photo.src);
            return (
              <li key={photo.src} className={local.chosenItem}>
                <button type="button" className={local.choice} aria-pressed={on} disabled={!on && photos.length >= MAX_IMAGES} onClick={() => toggle(photo.src)} aria-label={photo.alt}>
                  <Image src={photo.src} alt="" fill sizes="84px" style={{ objectFit: "cover", objectPosition: "50% 35%" }} />
                </button>
              </li>
            );
          })}
        </ul>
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
          {pending ? "Saving…" : sending ? "Uploading…" : project ? "Save changes" : "Add project"}
        </button>
      </div>
    </form>
  );
}

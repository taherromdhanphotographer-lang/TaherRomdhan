"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useEffectEvent, useState, type FormEvent } from "react";
import type { FormResult } from "@/app/(site)/admin/actions";
import { deletePackAction, movePackAction, savePackAction } from "@/app/(site)/admin/pack-actions";
import { PACK_LIMITS, type Pack } from "@/lib/packs-model";
import DashDialog from "./DashDialog";
import styles from "./Dash.module.css";
import local from "./CollabManager.module.css";

/** The home page's packs: add, edit, order and delete. `packs` is null until the database has their table. */
export default function PacksManager({ packs }: { packs: Pack[] | null }) {
  const [editing, setEditing] = useState<Pack | "new" | null>(null);
  const [removing, setRemoving] = useState<Pack | null>(null);
  // A new key for every opening, so the form starts from what is saved.
  const [opening, setOpening] = useState(0);
  const edit = (pack: Pack | "new") => {
    setOpening((n) => n + 1);
    setEditing(pack);
  };

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.headText}>
          <p className="mono eyebrow">Studio</p>
          <h1 className={styles.title}>Packs</h1>
          <p className={styles.sub}>The packs on your home page. The order here is the order visitors see, and every change appears on the site straight away.</p>
        </div>
        <div className={styles.btnRow}>
          <Link href="/#packs" target="_blank" className={styles.btn}>
            View on the site
          </Link>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => edit("new")}
            disabled={!packs || packs.length >= PACK_LIMITS.packs}
          >
            Add pack
          </button>
        </div>
      </header>

      {packs === null ? (
        <p role="alert" className={styles.alert}>
          The database has no table for packs yet. Run supabase/migrations/20261228100000_packs.sql on it (see supabase/README.md), then save a pack. Until then
          the site shows the sample packs.
        </p>
      ) : packs.length === 0 ? (
        <div className={`${styles.card} ${styles.empty}`}>
          <p className={styles.emptyTitle}>No packs yet</p>
          <p className={styles.emptyText}>The home page says new packs are on their way until you add one.</p>
        </div>
      ) : (
        <ol className={`${styles.card} ${local.list}`}>
          {packs.map((pack, index) => (
            <li key={pack.id} className={local.row} style={{ gridTemplateColumns: "minmax(0, 1fr) auto auto" }}>
              <div className={local.text}>
                <h2 className={local.name}>{pack.name}</h2>
                <p className={local.meta}>
                  {pack.price || "Price on request"} · {pack.features.length} {pack.features.length === 1 ? "item" : "items"}
                  {pack.featured ? " · Featured" : ""}
                  {pack.fr && !pack.fr.name ? " · No French yet" : ""}
                  {pack.ar.name ? "" : " · No Arabic yet"}
                </p>
                <p className={local.summary}>{pack.description}</p>
              </div>

              <div className={local.order} role="group" aria-label={`Order of ${pack.name}`}>
                {(["up", "down"] as const).map((direction) => (
                  <form key={direction} action={movePackAction}>
                    <input type="hidden" name="id" value={pack.id} />
                    <input type="hidden" name="direction" value={direction} />
                    <button
                      type="submit"
                      className={local.move}
                      disabled={direction === "up" ? index === 0 : index === packs.length - 1}
                      aria-label={`Move ${pack.name} ${direction}`}
                    >
                      {direction === "up" ? "↑" : "↓"}
                    </button>
                  </form>
                ))}
              </div>

              <div className={`${styles.btnRow} ${local.actions}`}>
                <button type="button" className={`${styles.btn} ${styles.btnSmall}`} onClick={() => edit(pack)}>
                  Edit
                </button>
                <button type="button" className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`} onClick={() => setRemoving(pack)}>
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
        title={editing === "new" ? "Add a pack" : "Edit pack"}
        description="The French and Arabic fields are optional: an empty one shows the English words on that page."
        wide
      >
        {editing !== null && <PackForm key={opening} pack={editing === "new" ? null : editing} french={!packs?.some((pack) => pack.fr === null)} onDone={() => setEditing(null)} />}
      </DashDialog>

      <DashDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title="Delete this pack?"
        description={removing ? `“${removing.name}” will leave the home page. This cannot be undone.` : undefined}
      >
        <form action={deletePackAction} onSubmit={() => setRemoving(null)} className={styles.formActions}>
          <input type="hidden" name="id" value={removing?.id ?? ""} />
          <button type="button" className={styles.btn} onClick={() => setRemoving(null)}>
            Cancel
          </button>
          <button type="submit" className={`${styles.btn} ${styles.btnDanger}`}>
            Delete
          </button>
        </form>
      </DashDialog>
    </div>
  );
}

function PackForm({ pack, french, onDone }: { pack: Pack | null; french: boolean; onDone: () => void }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(savePackAction, null);
  const done = useEffectEvent(onDone);

  useEffect(() => {
    if (result?.ok) done();
  }, [result]);

  // Sent by hand, so a refusal does not empty the fields.
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };

  return (
    <form className={styles.form} onSubmit={send}>
      <input type="hidden" name="id" value={pack?.id ?? ""} />

      <div className={styles.row}>
        <Field name="name" label="Name" value={pack?.name} max={PACK_LIMITS.name} required />
        {french && <Field name="nameFr" label="Name in French" value={pack?.fr?.name} max={PACK_LIMITS.name} />}
        <Field name="nameAr" label="Name in Arabic" value={pack?.ar.name} max={PACK_LIMITS.name} rtl />
      </div>
      <div className={styles.row}>
        <Field name="description" label="Short description" value={pack?.description} max={PACK_LIMITS.description} />
        {french && <Field name="descriptionFr" label="Description in French" value={pack?.fr?.description} max={PACK_LIMITS.description} />}
        <Field name="descriptionAr" label="Description in Arabic" value={pack?.ar.description} max={PACK_LIMITS.description} rtl />
      </div>
      <div className={styles.row}>
        <Field name="features" label="What is included (one per line)" value={pack?.features.join("\n")} lines required />
        {french && <Field name="featuresFr" label="Included, in French (one per line)" value={pack?.fr?.features.join("\n")} lines />}
        <Field name="featuresAr" label="Included, in Arabic (one per line)" value={pack?.ar.features.join("\n")} lines rtl />
      </div>
      <div className={styles.row}>
        <Field name="price" label="Price (empty: “Price on request”)" value={pack?.price} max={PACK_LIMITS.price} />
        {french && <Field name="priceFr" label="Price in French" value={pack?.fr?.price} max={PACK_LIMITS.price} />}
        <Field name="priceAr" label="Price in Arabic" value={pack?.ar.price} max={PACK_LIMITS.price} rtl />
      </div>

      <label>
        <input type="checkbox" name="featured" defaultChecked={pack?.featured ?? false} /> Set this pack apart (only one can be)
      </label>

      {result && !result.ok && (
        <p role="alert" className={styles.alert}>
          {result.error}
        </p>
      )}

      <div className={styles.formActions}>
        <button type="button" className={styles.btn} onClick={onDone}>
          Cancel
        </button>
        <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={pending}>
          {pending ? "Saving…" : pack ? "Save changes" : "Add pack"}
        </button>
      </div>
    </form>
  );
}

type FieldProps = { name: string; label: string; value?: string; max?: number; lines?: boolean; rtl?: boolean; required?: boolean };

function Field({ name, label, value = "", max, lines, rtl, required }: FieldProps) {
  const shared = { id: `pack-${name}`, name, defaultValue: value, required, dir: rtl ? "rtl" : undefined, autoComplete: "off" };
  return (
    <div className={styles.field}>
      <label htmlFor={shared.id}>{label}</label>
      {lines ? (
        <textarea {...shared} rows={6} className={`${styles.control} ${styles.textarea}`} />
      ) : (
        <input {...shared} maxLength={max} className={styles.control} />
      )}
    </div>
  );
}

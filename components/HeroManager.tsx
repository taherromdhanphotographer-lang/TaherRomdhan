"use client";

import Image from "./MediaImage";
import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import type { FormResult } from "@/app/(site)/admin/actions";
import { saveHeroAction } from "@/app/(site)/admin/hero-actions";
import { moveWithin } from "@/lib/gallery-model";
import { MAX_HERO_IMAGES } from "@/lib/hero-model";
import GalleryTabs from "./GalleryTabs";
import styles from "./Dash.module.css";
import local from "./GalleryManager.module.css";
import picker from "./WorksManager.module.css";

type Photo = { src: string; alt: string };

/** The photographs of the home page's hero wall: which ones, and in what order. */
export default function HeroManager({ selected, available, ready }: { selected: string[]; available: Photo[]; ready: boolean }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(saveHeroAction, null);
  const [photos, setPhotos] = useState(selected);
  const choices = available;
  const full = photos.length >= MAX_HERO_IMAGES;
  const changed = photos.join("\n") !== selected.join("\n");

  const toggle = (src: string) => {
    setPhotos((current) =>
      current.includes(src) ? current.filter((entry) => entry !== src) : current.length >= MAX_HERO_IMAGES ? current : [...current, src],
    );
  };

  const shift = (index: number, by: -1 | 1) =>
    setPhotos((current) => {
      const next = [...current];
      moveWithin(next, index, by);
      return next;
    });

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.headText}>
          <p className="mono eyebrow">Studio</p>
          <h1 className={styles.title}>Gallery</h1>
          <p className={styles.sub}>
            The moving photographs at the top of your home page. Choose them and set their order, then save. With none chosen, the site shows its own set.
          </p>
        </div>
        <div className={styles.btnRow}>
          <Link href="/" target="_blank" className={styles.btn}>
            View the home page
          </Link>
        </div>
      </header>

      <GalleryTabs current="/admin/gallery/hero" />

      {!ready ? (
        <div className={`${styles.card} ${styles.empty}`}>
          <p className={styles.emptyTitle}>The database needs an update</p>
          <p className={styles.emptyText}>Run supabase/migrations/20261224100000_hero_images.sql on the database, then reload this page.</p>
        </div>
      ) : (
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            startTransition(() => action(data));
          }}
        >
          {photos.map((src) => (
            <input key={src} type="hidden" name="photos" value={src} />
          ))}

          <fieldset className={picker.picker}>
            <legend className="mono eyebrow">
              Chosen · {photos.length} of {MAX_HERO_IMAGES}
            </legend>
            {photos.length > 0 ? (
              <ol className={local.chosen}>
                {photos.map((src, index) => (
                  <li key={src} className={local.chosenItem}>
                    <span className={local.chosenThumb}>
                      <Image src={src} alt={choices.find((photo) => photo.src === src)?.alt ?? ""} fill sizes="84px" style={{ objectFit: "cover", objectPosition: "50% 35%" }} />
                      <span className={`mono ${local.chosenTag}`} aria-hidden="true">
                        {index + 1}
                      </span>
                    </span>
                    <span className={local.chosenButtons}>
                      <button type="button" className={local.mini} disabled={index === 0} onClick={() => shift(index, -1)} aria-label={`Move photograph ${index + 1} earlier`}>
                        ←
                      </button>
                      <button type="button" className={local.mini} onClick={() => toggle(src)} aria-label={`Remove photograph ${index + 1} from the hero`}>
                        ×
                      </button>
                      <button type="button" className={local.mini} disabled={index === photos.length - 1} onClick={() => shift(index, 1)} aria-label={`Move photograph ${index + 1} later`}>
                        →
                      </button>
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className={picker.fieldHint}>None chosen: the home page shows the site&apos;s own set.</p>
            )}
          </fieldset>

          <fieldset className={picker.picker}>
            <legend className="mono eyebrow">Choose from your photographs</legend>
            <ul className={local.chosen}>
              {choices.map((photo) => {
                const on = photos.includes(photo.src);
                return (
                  <li key={photo.src} className={local.chosenItem}>
                    <button type="button" className={local.choice} aria-pressed={on} disabled={!on && full} onClick={() => toggle(photo.src)} aria-label={photo.alt}>
                      <Image src={photo.src} alt="" fill sizes="84px" style={{ objectFit: "cover", objectPosition: "50% 35%" }} />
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
          {result?.ok && !changed && <p role="status">{result.message}</p>}

          <div className={styles.formActions}>
            <button type="button" className={styles.btn} onClick={() => setPhotos(selected)} disabled={!changed || pending}>
              Undo changes
            </button>
            <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={!changed || pending}>
              {pending ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

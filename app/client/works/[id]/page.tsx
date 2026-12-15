import type { Metadata } from "next";
import Link from "next/link";
import StageTracker from "@/components/StageTracker";
import WorkGallery from "@/components/WorkGallery";
import { getClientWork } from "@/lib/dal";
import { PHOTO_LIBRARY, VIDEO_LIBRARY } from "@/lib/content";
import { STAGES, formatDate, formatLongDate, mediaCount, type MediaItem } from "@/lib/dashboard";
import styles from "@/components/Dash.module.css";
import area from "@/components/ClientArea.module.css";

export const metadata: Metadata = { title: "Your work" };

export default async function ClientWorkPage({ params }: PageProps<"/client/works/[id]">) {
  const { id } = await params;
  // Another client's work (or one that does not exist) is a 404: the lookup is scoped to the signed-in client.
  const { work } = await getClientWork(id);
  const stage = STAGES.find((entry) => entry.id === work.stage);

  // The work's videos first, then its photographs: the same items, in the same shape, as the client's home gallery.
  const base = { project: work.title, shotOn: work.shotOn, note: work.note };
  const items: MediaItem[] = [
    ...(work.videos ?? []).map((src): MediaItem => ({
      ...base,
      src,
      kind: "video",
      label: VIDEO_LIBRARY.find((video) => video.src === src)?.title ?? work.title,
    })),
    ...work.photos.map((src, index): MediaItem => ({
      ...base,
      src,
      kind: "photo",
      label: PHOTO_LIBRARY.find((photo) => photo.src === src)?.alt ?? `${work.title}, photo ${index + 1}`,
    })),
  ];

  return (
    <div className={styles.page}>
      <div className={area.back}>
        <Link href="/client" className={styles.textLink}>
          ← All works
        </Link>
      </div>

      <header className={styles.pageHead}>
        <div className={styles.headText}>
          <p className="mono eyebrow">{work.category}</p>
          <h1 className={styles.title}>{work.title}</h1>
          <p className={styles.sub}>
            Photographed on {formatLongDate(work.shotOn)}
            {work.deliveredOn && ` · delivered ${formatDate(work.deliveredOn)}`}
          </p>
        </div>
      </header>

      <section className={`${styles.card} ${area.progress}`} aria-label="Progress">
        <StageTracker stage={work.stage} />
        <p className={area.stageHint}>
          <strong>{stage?.label}.</strong> {stage?.hint}
        </p>
      </section>

      {work.note && (
        <figure className={area.note}>
          <figcaption className="mono eyebrow">A note from the photographer</figcaption>
          <blockquote>{work.note}</blockquote>
        </figure>
      )}

      {items.length > 0 ? (
        <section className={styles.section} aria-labelledby="gallery">
          <div className={styles.sectionHead}>
            <h2 id="gallery" className={styles.h2}>
              Gallery
            </h2>
            <span className={`mono ${area.count}`}>{mediaCount(work)} files</span>
          </div>
          <WorkGallery items={items} />
        </section>
      ) : (
        <div className={`${styles.card} ${styles.empty}`}>
          <p className={styles.emptyTitle}>The photographs are not ready yet</p>
          <p className={styles.emptyText}>They will appear here as soon as this project reaches the gallery.</p>
        </div>
      )}
    </div>
  );
}

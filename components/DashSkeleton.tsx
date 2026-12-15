import styles from "@/components/Dash.module.css";
import skeleton from "./DashSkeleton.module.css";

/** What the studio dashboard shows while a page checks the session and loads its data. */
export default function DashSkeleton() {
  return (
    <div className={styles.page} role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading…</span>
      <div className={styles.pageHead} aria-hidden="true">
        <div className={styles.headText}>
          <span className={`${skeleton.bone} ${skeleton.eyebrow}`} />
          <span className={`${skeleton.bone} ${skeleton.title}`} />
        </div>
      </div>
      <div className={skeleton.grid} aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className={`${styles.card} ${skeleton.card}`}>
            <span className={`${skeleton.bone} ${skeleton.line}`} />
            <span className={`${skeleton.bone} ${skeleton.big}`} />
            <span className={`${skeleton.bone} ${skeleton.line} ${skeleton.short}`} />
          </div>
        ))}
      </div>
    </div>
  );
}

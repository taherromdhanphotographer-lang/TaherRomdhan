import { COLLAB_STEPS } from "@/lib/content";
import styles from "./CollabProcess.module.css";

/** Three steps from "hello" to the finished pictures. Each card rises into view as it is scrolled to. */
export default function CollabProcess() {
  return (
    <section className={styles.section} aria-labelledby="collab-process-title">
      <div className="container">
        <div className={`reveal ${styles.heading}`}>
          <p className="mono eyebrow">HOW IT WORKS</p>
          <h2 id="collab-process-title" className={styles.title}>
            From first message to final frame
          </h2>
        </div>

        <ol className={styles.steps}>
          {COLLAB_STEPS.map((step, index) => (
            <li key={step.title} className={`reveal ${styles.slot}`}>
              <div className={styles.step}>
                <span className={`mono ${styles.number}`}>{String(index + 1).padStart(2, "0")}</span>
                <h3 className={styles.name}>{step.title}</h3>
                <p className={styles.text}>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

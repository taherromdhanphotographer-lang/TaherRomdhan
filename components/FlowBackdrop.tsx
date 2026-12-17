import FlowLines, { DEEP, SAND, type FlowLine } from "./FlowLines";
import styles from "./FlowBackdrop.module.css";

/** Two drawings of flowing lines in sand tones on the ivory page. They slide opposite ways at different
 *  speeds, so the pattern never looks the same twice. */
const LINES_A: FlowLine[] = [
  { y: 170, amp: 110, flip: 1, width: 1.4, opacity: 0.55, color: SAND },
  { y: 520, amp: 90, flip: -1, width: 1.6, opacity: 0.4, color: DEEP },
  { y: 850, amp: 120, flip: 1, width: 1.2, opacity: 0.5, color: SAND },
];

const LINES_B: FlowLine[] = [
  { y: 340, amp: 140, flip: -1, width: 1.1, opacity: 0.38, color: SAND },
  { y: 690, amp: 100, flip: 1, width: 1.2, opacity: 0.32, color: DEEP },
];

/**
 * The moving background of the light sections on the collaborations page: a field of fine dots drifting
 * diagonally, two big soft lights wandering across, and slow flowing lines. It fills the section it is
 * placed in (which must be `position: relative; isolation: isolate`) and sits behind the content.
 * `mirror` flips it left to right, so two sections stacked together do not repeat each other.
 * Decorative only; everything that moves is a transform, so it costs the page almost nothing.
 */
export default function FlowBackdrop({ mirror = false }: { mirror?: boolean }) {
  return (
    <div className={`${styles.backdrop} ${mirror ? styles.mirror : ""}`} aria-hidden="true">
      <span className={styles.dots} />
      <span className={`${styles.wash} ${styles.washA}`} />
      <span className={`${styles.wash} ${styles.washB}`} />
      <FlowLines lines={LINES_A} className={`${styles.lines} ${styles.linesA}`} />
      <FlowLines lines={LINES_B} className={`${styles.lines} ${styles.linesB}`} />
    </div>
  );
}

import styles from "./ClientLoader.module.css";

type Props = {
  /** The screen is fading out. */
  leaving?: boolean;
  /** Fade the screen out on its own after a while, in case the page's scripts never end the intro. */
  failsafe?: boolean;
};

/** The full-screen loading spinner of the client area (see ClientLoader.module.css). */
export default function ClientLoader({ leaving = false, failsafe = false }: Props) {
  return (
    <div className={styles.screen} role="status" data-leaving={leaving ? "" : undefined} data-failsafe={failsafe ? "" : undefined}>
      <span className={styles.ring} aria-hidden="true" />
      <span className={styles.label}>Loading your gallery</span>
    </div>
  );
}

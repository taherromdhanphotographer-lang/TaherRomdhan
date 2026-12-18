import ClientBackdrop from "./ClientBackdrop";
import styles from "./ClientLoader.module.css";

type Props = {
  /** The studio's name, set in the site's script at the centre of the screen. */
  brand: string;
  /** The screen is fading out. */
  leaving?: boolean;
  /** Fade the screen out on its own after a while, in case the page's scripts never end the intro. */
  failsafe?: boolean;
};

/**
 * The full-screen loading screen of the client area (see ClientLoader.module.css): the client page's own dark backdrop, the
 * studio's name in the site's script with the colour flowing through it, and a light passing along a sand line.
 */
export default function ClientLoader({ brand, leaving = false, failsafe = false }: Props) {
  return (
    <div className={styles.screen} role="status" data-leaving={leaving ? "" : undefined} data-failsafe={failsafe ? "" : undefined}>
      {/* The same drifting lines and embers as the page behind it, so the screen fades into the page without a jump. */}
      <ClientBackdrop tone="dark" />
      <div className={styles.lockup}>
        <span className={styles.name} aria-hidden="true">
          {brand}
        </span>
        <span className={styles.track} aria-hidden="true">
          <span className={styles.runner} />
        </span>
        <span className={styles.label}>
          <span className={styles.live} aria-hidden="true" />
          Loading your gallery
        </span>
      </div>
    </div>
  );
}

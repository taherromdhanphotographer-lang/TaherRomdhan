import type { CSSProperties } from "react";
import styles from "./Bokeh.module.css";

export type Light = {
  /** Where it rises from, as a percentage of the width. */
  x: number;
  /** Diameter in px. */
  size: number;
  /** How soft it is, in px of blur. */
  blur: number;
  /** Brightness at its peak, 0 to 1. */
  alpha: number;
  /** Seconds for one rise. */
  dur: number;
  /** Seconds. Negative, so the lights are already scattered when the page appears. */
  delay: number;
  /** How far it drifts sideways while it rises, in px. */
  drift: number;
};

/**
 * Bokeh: soft out-of-focus lights, like a night street seen through a wide-open lens, rising slowly
 * through whatever positioned box they are placed in and fading in and out. Render it as a child of
 * that box (which should clip: overflow hidden). Purely decorative. Each light's place, size,
 * softness, brightness, pace and drift come from its entry in `lights`. On narrow screens only the
 * first `phoneCount` are drawn. `rise` is how far up each one travels: a number of px, or any CSS length
 * (about the box's height; a full-height hero uses "100svh").
 */
export default function Bokeh({
  lights,
  rise = 720,
  phoneCount = 8,
}: {
  lights: Light[];
  rise?: number | string;
  phoneCount?: number;
}) {
  return (
    <>
      {lights.map((light, i) => (
        <span
          key={i}
          className={styles.bokeh}
          aria-hidden="true"
          data-extra={i >= phoneCount ? "" : undefined}
          style={
            {
              "--x": `${light.x}%`,
              "--size": `${light.size}px`,
              "--blur": `${light.blur}px`,
              "--alpha": light.alpha,
              "--dur": `${light.dur}s`,
              "--delay": `${light.delay}s`,
              "--drift": `${light.drift}px`,
              "--rise": typeof rise === "number" ? `${rise}px` : rise,
            } as CSSProperties
          }
        />
      ))}
    </>
  );
}

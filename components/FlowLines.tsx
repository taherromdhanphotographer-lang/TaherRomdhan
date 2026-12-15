/**
 * Line art: smooth flowing waves, drawn as one SVG that is two periods wide. Each line repeats every
 * PERIOD units and is drawn over three periods, so sliding the whole drawing by exactly one period
 * (50% of its width) loops with no seam. The caller sizes and animates the SVG (width 200% of its
 * box, translateX from 0 to -50%, or the reverse) through `className`.
 */
const PERIOD = 1000;

export type FlowLine = {
  /** Height of the line's centre, in the 1000-unit tall drawing. */
  y: number;
  /** How far the waves swing above and below it. */
  amp: number;
  /** 1 starts with a hump up, -1 with a hump down. */
  flip: 1 | -1;
  /** Stroke width in px (it does not scale with the drawing). */
  width: number;
  opacity: number;
  color: string;
};

export const SAND = "#c8ad8a";
export const DEEP = "#a68d6c";
export const CREAM = "#fff6e2";

/** A smooth wave: a hump up, a hump down, ... Neighbouring curves share their end tangent, so the
 *  line has no kinks. Starts at -PERIOD (a whole period, so the pattern lines up) and runs to 3 periods. */
function wave({ y, amp, flip }: FlowLine) {
  const half = PERIOD / 2;
  let d = `M ${-PERIOD} ${y}`;
  for (let i = 0; i < 8; i++) {
    const x = -PERIOD + i * half;
    const dy = flip * (i % 2 === 0 ? 1 : -1) * amp * 1.3;
    d += ` C ${x + half * 0.4} ${y + dy} ${x + half * 0.6} ${y + dy} ${x + half} ${y}`;
  }
  return d;
}

export default function FlowLines({ lines, className }: { lines: FlowLine[]; className: string }) {
  return (
    <svg
      className={className}
      viewBox={`0 0 ${PERIOD * 2} 1000`}
      preserveAspectRatio="none"
      focusable="false"
      aria-hidden="true"
    >
      {lines.map((line, i) => (
        <path
          key={i}
          d={wave(line)}
          fill="none"
          stroke={line.color}
          strokeWidth={line.width}
          strokeOpacity={line.opacity}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

import type { WallTile } from "./content";

/** The rules of the hero's photo wall, with no server code in them. */

/** The most photographs the studio can choose. */
export const MAX_HERO_IMAGES = 24;

const RATIOS = ["3 / 4", "4 / 5", "2 / 3"] as const;
const COLUMNS = 3;
/** A column must be taller than the screen, or its loop shows a gap. */
const MIN_TILES = 6;

/**
 * The studio's photographs as the wall's three columns. Every column holds all of them, each starting a third further along:
 * a phone shows only two columns and must still show every photograph, and neighbours rarely show the same one.
 * A short list is repeated until the column is tall enough.
 */
export function heroWall(srcs: readonly string[]): WallTile[][] {
  if (srcs.length === 0) return [];
  const length = Math.max(srcs.length, MIN_TILES);
  return Array.from({ length: COLUMNS }, (_, column) => {
    const start = Math.round((column * srcs.length) / COLUMNS);
    return Array.from({ length }, (_, row) => ({
      src: srcs[(start + row) % srcs.length],
      ratio: RATIOS[(row + column) % RATIOS.length],
      tone: ((row + column) % 4) as WallTile["tone"],
    }));
  });
}

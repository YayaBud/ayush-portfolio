// Where the retina's dots land. The retina patch in the next scene is a grid of 32 × 14 cells, each printed
// with up to 4 × 4 dots (ordered dither). Every printed dot is a slot; a dot of the eye's retina settles in it.
// The particle shader and the patch canvas both read these functions, so a dot vanishes on the exact
// scroll position at which the canvas starts to print its dot. Pure, seeded, reversible.

import { COLS, ROWS, idx } from '../simulations/retinalField';
import { hash2 } from '../lib/rng';

export const SUB = 4;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** density above which sub-dot (sx, sy) of a cell prints */
export const threshold = (sx: number, sy: number) => (BAYER[sy * SUB + sx] + 0.5) / (SUB * SUB);

export interface Slot {
  /** stable id: cell index × 16 + sub-dot */
  k: number;
  col: number;
  /** centre, as fractions of the patch box */
  fx: number;
  fy: number;
}

export function slotsOf(density: Float32Array): Slot[] {
  const out: Slot[] = [];
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const v = density[idx(x, y)];
      for (let sy = 0; sy < SUB; sy++)
        for (let sx = 0; sx < SUB; sx++) {
          if (v <= threshold(sx, sy)) continue;
          out.push({ k: idx(x, y) * SUB * SUB + sy * SUB + sx, col: x, fx: (x + (sx + 0.5) / SUB) / COLS, fy: (y + (sy + 0.5) / SUB) / ROWS });
        }
    }
  return out;
}

/**
 * When slot k is filled, as a share of the flight through the eye (0..1). The retina has been reached by then;
 * the patch fills from its middle outwards, loosened by a hash, and is complete just before the flight ends.
 */
export const landsAt = (s: Slot) => 0.76 + 0.2 * (0.62 * Math.min(1, Math.hypot(s.fx - 0.5, (s.fy - 0.5) * 0.7) / 0.6) + 0.38 * hash2(s.k, 21, 3));

/** share of the flight a dot takes from the retina to its slot */
export const LAND_SPAN = 0.13;

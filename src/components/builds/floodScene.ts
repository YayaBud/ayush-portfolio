// The valley FloodSight's preview is played on: a reservoir behind a dam, a village below it, a storm over the
// hills. Only the scene lives here (heights, storm, sluice); the water itself is `simulations/floodEngine`.

import { EMPTY, TERRAIN, WATER, createFlood, stepFlood, waterCount, type Flood } from '../../simulations/floodEngine';
import { fbm } from '../../lib/rng';

export const COLS = 76;
export const ROWS = 36;
/** the column a narrow screen centres on */
export const FOCUS = 42;
export const DAM = { x: 44, w: 3, h: 18 } as const;
export const HOUSES = [
  { x: 50, w: 4, h: 4 },
  { x: 55, w: 3, h: 6 },
  { x: 59, w: 4, h: 4 },
] as const;
export const STORM = { x0: 13, x1: 42, y: 7 } as const;
const PTS: readonly (readonly [number, number])[] = [
  [0, 26], [5, 22.5], [10, 16], [16, 9.5], [23, 6], [33, 5], [43, 6], [48, 4], [63, 4], [67, 7.5], [71, 14], [76, 19],
];

/** height of the ground at column `x`, in cells; continuous, so the drawing is smooth where the model is stepped */
export function ground(x: number): number {
  let i = 1;
  while (i < PTS.length - 1 && x > PTS[i][0]) i++;
  const [x0, a] = PTS[i - 1];
  const [x1, b] = PTS[i];
  const t = Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
  const flat = x > 48 && x < 63 ? 0 : 1;
  return a + (b - a) * t * t * (3 - 2 * t) + (fbm(x * 0.33, 1.7, 5, 3) - 0.5) * 2.2 * flat;
}

/** ground plus whatever stands on it: what the water cannot enter */
export function blockedHeight(x: number): number {
  let h = Math.round(ground(x + 0.5));
  if (x >= DAM.x && x < DAM.x + DAM.w) h = DAM.h;
  for (const b of HOUSES) if (x >= b.x && x < b.x + b.w) h += b.h;
  return Math.max(1, h);
}

/** water cells in the valley as it opens, and when the street below the dam is under water */
export const START = 139;
export const FULL = 482;

export function createValley(level = 11): Flood {
  const f = createFlood(5, COLS, ROWS);
  f.cells.fill(EMPTY);
  for (let x = 0; x < COLS; x++) {
    const h = blockedHeight(x);
    for (let y = 0; y < ROWS; y++) {
      const up = ROWS - 1 - y;
      if (up < h) f.cells[y * COLS + x] = TERRAIN;
      else if (up < level && x < DAM.x) f.cells[y * COLS + x] = WATER;
    }
  }
  f.sluice = [30, 66]; // the reservoir's foot and the street below the dam
  f.rainedTotal = waterCount(f);
  return f;
}

/** engine steps per tick: the engine moves a cell one place per step, so water needs several to find its level */
export const SUBSTEPS = 8;

/** one tick: `rain` drops from the storm, then the engine. The sluice is a slow gate: one pull every sixth tick. */
export function stepValley(f: Flood, rain: number, drain: boolean): void {
  f.rainAcc += rain;
  for (; f.rainAcc >= 1; f.rainAcc--) {
    const i = STORM.y * COLS + STORM.x0 + Math.floor(f.rng() * (STORM.x1 - STORM.x0));
    if (f.cells[i] !== EMPTY) continue;
    f.cells[i] = WATER;
    f.rainedTotal++;
  }
  const pull = drain && f.step % (6 * SUBSTEPS) === 0;
  for (let i = 0; i < SUBSTEPS; i++) {
    f.draining = pull && i === 0;
    stepFlood(f);
  }
}

/** height of the standing water in each column (blocked height where dry); drops still falling are not counted */
export function waterline(f: Flood, out: Float32Array): void {
  for (let x = 0; x < COLS; x++) {
    const base = blockedHeight(x);
    let n = 0;
    let gap = 0;
    for (let h = base; h < ROWS && gap < 2; h++) {
      if (f.cells[(ROWS - 1 - h) * COLS + x] === WATER) {
        n++;
        gap = 0;
      } else gap++;
    }
    out[x] = base + n;
  }
}

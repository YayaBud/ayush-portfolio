// Side-view cellular flood model. # terrain · ~ water · · empty · ↓ water in free fall.
// Rules per tick, bottom-to-top, each cell moves at most once:
//   1. fall straight down if the cell below is empty
//   2. else slide diagonally down into an empty cell (only if the side cell is open)
//   3. else spread laterally into an empty neighbour (direction alternates deterministically)
// Rain adds drops at the top; the drain removes the lowest water cell in the sluice columns.
// Water is conserved apart from rain in and drain out (tested).

import { mulberry32, fbm, type Rng } from '../lib/rng';

export const EMPTY = 0;
export const TERRAIN = 1;
export const WATER = 2;

export interface Flood {
  cols: number;
  rows: number;
  cells: Uint8Array;
  rng: Rng;
  seed: number;
  step: number;
  raining: boolean;
  /** drops per tick while raining; fractional rates accumulate */
  rainRate: number;
  rainAcc: number;
  draining: boolean;
  sluice: [number, number];
  rainedTotal: number;
  drainedTotal: number;
  /** cells that changed in the last tick; 0 means the water has settled */
  moves: number;
}

export function createFlood(seed = 5, cols = 30, rows = 14): Flood {
  const cells = new Uint8Array(cols * rows);
  const rng = mulberry32(seed);
  const heights: number[] = [];
  for (let x = 0; x < cols; x++) {
    // a bowl with ridges: low in the middle, high at the sides, noise on top
    const bowl = Math.pow(Math.abs(x - cols * 0.46) / (cols * 0.5), 1.6) * 6;
    heights.push(Math.round(2 + bowl + (fbm(x * 0.35, 3.1, seed, 3) - 0.5) * 3));
  }
  for (let x = 0; x < cols; x++) {
    const h = Math.max(2, Math.min(rows - 4, heights[x]));
    for (let y = rows - h; y < rows; y++) cells[y * cols + x] = TERRAIN;
  }
  // a dam wall splitting the basin, with a notch that overtops first
  const dx = Math.round(cols * 0.64);
  for (let y = rows - 9; y < rows; y++) cells[y * cols + dx] = TERRAIN;
  cells[(rows - 9) * cols + dx] = EMPTY;
  cells[(rows - 8) * cols + dx] = EMPTY;
  // a floating slab: rain cannot reach the cells beneath it directly
  for (let x = 5; x < 10; x++) cells[(rows - 8) * cols + x] = TERRAIN;
  const lowest = heights.indexOf(Math.min(...heights));
  return {
    cols,
    rows,
    cells,
    rng,
    seed,
    step: 0,
    raining: false,
    rainRate: 3,
    rainAcc: 0,
    draining: false,
    sluice: [Math.max(0, lowest - 1), Math.min(cols - 1, lowest + 1)],
    rainedTotal: 0,
    drainedTotal: 0,
    moves: 0,
  };
}

export function stepFlood(f: Flood): void {
  const { cols, rows, cells } = f;
  const at = (x: number, y: number) => cells[y * cols + x];
  f.moves = 0;

  if (f.draining) {
    for (let x = f.sluice[0]; x <= f.sluice[1]; x++) {
      for (let y = rows - 1; y >= 0; y--) {
        if (at(x, y) === WATER) {
          cells[y * cols + x] = EMPTY;
          f.drainedTotal++;
          f.moves++;
          break;
        }
        if (at(x, y) === EMPTY) break;
      }
    }
  }
  if (f.raining) {
    f.rainAcc += f.rainRate;
    const drops = Math.floor(f.rainAcc);
    f.rainAcc -= drops;
    for (let k = 0; k < drops; k++) {
      const x = Math.floor(f.rng() * cols);
      if (at(x, 0) === EMPTY) {
        cells[x] = WATER;
        f.rainedTotal++;
        f.moves++;
      }
    }
  }

  const moved = new Uint8Array(cells.length);
  const dirFirst = f.step % 2 === 0 ? 1 : -1;
  for (let y = rows - 2; y >= 0; y--) {
    for (let xi = 0; xi < cols; xi++) {
      const x = dirFirst > 0 ? xi : cols - 1 - xi;
      const i = y * cols + x;
      if (cells[i] !== WATER || moved[i]) continue;
      const below = i + cols;
      if (cells[below] === EMPTY) {
        cells[below] = WATER;
        cells[i] = EMPTY;
        moved[below] = 1;
        f.moves++;
        continue;
      }
      const a = f.rng() < 0.5 ? -1 : 1;
      let done = false;
      for (const s of [a, -a]) {
        const nx = x + s;
        if (nx < 0 || nx >= cols) continue;
        if (cells[y * cols + nx] === EMPTY && cells[below + s] === EMPTY) {
          cells[below + s] = WATER;
          cells[i] = EMPTY;
          moved[below + s] = 1;
          f.moves++;
          done = true;
          break;
        }
      }
      if (done) continue;
      for (const s of [a, -a]) {
        const nx = x + s;
        if (nx < 0 || nx >= cols) continue;
        if (cells[y * cols + nx] === EMPTY) {
          cells[y * cols + nx] = WATER;
          cells[i] = EMPTY;
          moved[y * cols + nx] = 1;
          f.moves++;
          break;
        }
      }
    }
  }
  f.step++;
}

export function waterCount(f: Flood): number {
  let n = 0;
  for (let i = 0; i < f.cells.length; i++) if (f.cells[i] === WATER) n++;
  return n;
}

export function maxDepth(f: Flood): number {
  let best = 0;
  for (let x = 0; x < f.cols; x++) {
    let d = 0;
    for (let y = f.rows - 1; y >= 0; y--) {
      const c = f.cells[y * f.cols + x];
      if (c === WATER) d++;
      else if (c === EMPTY && d > 0) break;
    }
    if (d > best) best = d;
  }
  return best;
}

/** water with air beneath it is "in free fall" and drawn as ↓ */
export function isFalling(f: Flood, x: number, y: number): boolean {
  return f.cells[y * f.cols + x] === WATER && y < f.rows - 1 && f.cells[(y + 1) * f.cols + x] === EMPTY;
}

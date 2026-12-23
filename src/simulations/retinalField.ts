// Synthetic retinal patch, 32 × 14 cells.
// Values are "ink density": 0 = bright, 1 = dark/dense. Four arrays are kept separate on purpose:
//   truth        what a healthy patch of this retina looks like (smooth field + vessel tree + optic disc)
//   vessel       vessel-ness of each cell (0..1)
//   anomalyMask  ground-truth micro-anomalies (1-cell lesions), never visible to the detector
//   observed     truth + lesions + sensor noise; the only thing a detector sees
// Seeded: the same seed always reproduces the same patch.

import { mulberry32, fbm, clamp, type Rng } from '../lib/rng';

export const COLS = 32;
export const ROWS = 14;
export const idx = (x: number, y: number) => y * COLS + x;

export interface Cell {
  x: number;
  y: number;
}

export interface Patch {
  seed: number;
  truth: Float32Array;
  vessel: Float32Array;
  observed: Float32Array;
  anomalyMask: Uint8Array;
  anomalies: Cell[];
  disc: Cell;
  sigma: number;
}

const SIGMA = 0.034;
const LESION = 0.46;

function gauss(rnd: Rng): number {
  const u = Math.max(1e-9, rnd());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
}

function distToSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function buildVessels(rnd: Rng, disc: Cell, dirSign: number): Float32Array {
  const segs: [number, number, number, number, number][] = [];
  const walk = (x: number, y: number, ang: number, len: number, w: number, depth: number) => {
    let px = x;
    let py = y;
    let a = ang;
    for (let i = 0; i < len; i++) {
      a += (rnd() - 0.5) * 0.4;
      const nx = px + Math.cos(a) * 0.7;
      const ny = py + Math.sin(a) * 0.7;
      segs.push([px, py, nx, ny, w]);
      px = nx;
      py = ny;
      if (px < -1.5 || px > COLS + 0.5 || py < -1.5 || py > ROWS + 0.5) break;
      if (depth < 2 && rnd() < 0.075) walk(px, py, a + (rnd() < 0.5 ? -1 : 1) * (0.6 + rnd() * 0.5), Math.floor(len * 0.6), w * 0.8, depth + 1);
    }
  };
  const base = dirSign > 0 ? 0 : Math.PI;
  for (let t = 0; t < 3; t++) walk(disc.x, disc.y, base + (t - 1) * 0.62 + (rnd() - 0.5) * 0.3, 40, 1, 0);

  const v = new Float32Array(COLS * ROWS);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      let m = 0;
      for (const [ax, ay, bx, by, w] of segs) {
        if (x < Math.min(ax, bx) - 2 || x > Math.max(ax, bx) + 2 || y < Math.min(ay, by) - 2 || y > Math.max(ay, by) + 2) continue;
        const d = distToSeg(x, y, ax, ay, bx, by);
        const val = w * Math.exp(-(d * d) / (2 * 0.46 * 0.46));
        if (val > m) m = val;
      }
      v[idx(x, y)] = m;
    }
  }
  return v;
}

export function generatePatch(seed: number): Patch {
  const rnd = mulberry32(seed * 7919 + 13);
  const left = rnd() < 0.5;
  const disc: Cell = { x: left ? 2 + Math.floor(rnd() * 3) : COLS - 3 - Math.floor(rnd() * 3), y: 3 + Math.floor(rnd() * (ROWS - 6)) };
  const vessel = buildVessels(rnd, disc, left ? 1 : -1);

  const truth = new Float32Array(COLS * ROWS);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const bg = 0.25 + 0.13 * (fbm(x * 0.17 + seed, y * 0.27, seed * 3 + 1, 3) - 0.5) * 2;
      const d = Math.exp(-(((x - disc.x) ** 2) / (2 * 1.7 * 1.7) + ((y - disc.y) ** 2) / (2 * 1.4 * 1.4)));
      truth[idx(x, y)] = clamp(bg + 0.42 * vessel[idx(x, y)] - 0.2 * d);
    }
  }

  // micro-anomalies: isolated cells, clear of vessels, the disc, the border, and each other
  const anomalies: Cell[] = [];
  const mask = new Uint8Array(COLS * ROWS);
  const clearOfVessel = (x: number, y: number) => {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (vessel[idx(x + i, y + j)] > 0.1) return false;
    return true;
  };
  // candidate cells, shuffled with the seeded stream, then taken greedily: always finds three if they exist
  const cand: Cell[] = [];
  for (let y = 1; y < ROWS - 1; y++) for (let x = 2; x < COLS - 2; x++) if (clearOfVessel(x, y) && Math.hypot(x - disc.x, (y - disc.y) * 1.6) >= 4.5) cand.push({ x, y });
  for (let i = cand.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [cand[i], cand[j]] = [cand[j], cand[i]];
  }
  for (const gap of [6, 4.5, 3.2]) {
    for (const c of cand) {
      if (anomalies.length >= 3) break;
      if (mask[idx(c.x, c.y)]) continue;
      if (anomalies.some((a) => Math.hypot(a.x - c.x, (a.y - c.y) * 1.6) < gap)) continue;
      anomalies.push(c);
      mask[idx(c.x, c.y)] = 1;
    }
  }
  anomalies.sort((a, b) => a.x - b.x || a.y - b.y);

  const observed = new Float32Array(COLS * ROWS);
  for (let i = 0; i < observed.length; i++) observed[i] = clamp(truth[i] + (mask[i] ? LESION : 0) + gauss(rnd) * SIGMA);

  return { seed, truth, vessel, observed, anomalyMask: mask, anomalies, disc, sigma: SIGMA };
}

/** Character ramp for ink density. · : + = # █ ; ░ ▒ are reserved for residual maps. */
export const RAMP = ['·', ':', '+', '=', '#', '█'] as const;
export function rampChar(v: number): string {
  return RAMP[Math.min(RAMP.length - 1, Math.max(0, Math.floor(v * RAMP.length * 0.98)))];
}

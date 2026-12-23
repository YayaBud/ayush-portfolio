// Detection on a synthetic patch. An illustrative stand-in for NetrAD, NOT a diffusion model.
//
// The real method redraws a patch from what it learned about healthy fundus images and reads the
// lesion off the reconstruction residual. Here the "learned normal structure" is a line-preserving
// median: the best of four 3-tap directional medians. It keeps vessels (they continue along some
// direction) and erases isolated 1-cell lesions (they continue along none). Same mechanism:
// reconstruct what should be there, then look at what the reconstruction could not explain.

import { COLS, ROWS, idx, type Cell, type Patch } from './retinalField';
import { clamp } from '../lib/rng';

export interface Detection extends Cell {
  residual: number;
  /** ground truth, for the audit stage only */
  isLesion: boolean;
}

export interface Analysis {
  patch: Patch;
  recon: Float32Array;
  residual: Float32Array;
  tau: number;
  detectMask: Uint8Array;
  detections: Detection[];
  hits: number;
  falseAlarms: number;
  /** pooled score with the lesions present / with them excluded */
  globalWith: number;
  globalWithout: number;
  passLine: number;
}

const DIRS: [number, number][] = [[1, 0], [0, 1], [1, 1], [1, -1]];
export const PASS_LINE = 0.9;

function at(a: Float32Array, x: number, y: number, fx: number, fy: number) {
  const xx = x < 0 || x >= COLS ? fx : x;
  const yy = y < 0 || y >= ROWS ? fy : y;
  return a[idx(xx, yy)];
}

const med3 = (a: number, b: number, c: number) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));

export function reconstruct(obs: Float32Array): Float32Array {
  const out = new Float32Array(obs.length);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const c = obs[idx(x, y)];
      let best = -1;
      for (const [dx, dy] of DIRS) {
        const m = med3(at(obs, x - dx, y - dy, x, y), c, at(obs, x + dx, y + dy, x, y));
        if (m > best) best = m;
      }
      out[idx(x, y)] = best;
    }
  }
  return out;
}

const median = (a: ArrayLike<number>) => {
  const s = Array.from(a).sort((p, q) => p - q);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};

/**
 * Pooled fidelity score: 1 − mean(residual) / POOL_REF, i.e. global average pooling over every cell.
 * POOL_REF is the mean residual at which a patch would score zero. Illustrative normalisation, shown as such.
 */
export const POOL_REF = 0.075;
export const pooledScore = (res: Float32Array, skip?: Uint8Array) => {
  let s = 0;
  let n = 0;
  for (let i = 0; i < res.length; i++) {
    if (skip && skip[i]) continue;
    s += res[i];
    n++;
  }
  return clamp(1 - s / n / POOL_REF);
};

export function analyse(patch: Patch): Analysis {
  const recon = reconstruct(patch.observed);
  const residual = new Float32Array(recon.length);
  // one-sided: a microaneurysm is denser/darker than the tissue the model expects, never lighter
  for (let i = 0; i < residual.length; i++) residual[i] = Math.max(0, patch.observed[i] - recon[i]);

  const m = median(residual);
  const mad = median(Array.from(residual, (r) => Math.abs(r - m))) * 1.4826;
  const tau = clamp(m + 7 * mad, 0.24, 0.45);

  const detectMask = new Uint8Array(residual.length);
  const detections: Detection[] = [];
  let hits = 0;
  let falseAlarms = 0;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const i = idx(x, y);
      if (residual[i] > tau) {
        detectMask[i] = 1;
        const isLesion = patch.anomalyMask[i] === 1;
        detections.push({ x, y, residual: residual[i], isLesion });
        if (isLesion) hits++;
        else falseAlarms++;
      }
    }
  }
  return {
    patch,
    recon,
    residual,
    tau,
    detectMask,
    detections,
    hits,
    falseAlarms,
    globalWith: pooledScore(residual),
    globalWithout: pooledScore(residual, patch.anomalyMask),
    passLine: PASS_LINE,
  };
}

/** Rows for the event log: every detection plus the highest-residual cells that stayed under tau. */
export interface LogRow extends Cell {
  residual: number;
  verdict: 'isolated' | 'normal';
}
export function eventLog(a: Analysis, limit = 9): LogRow[] {
  const rows: LogRow[] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      rows.push({ x, y, residual: a.residual[idx(x, y)], verdict: a.detectMask[idx(x, y)] ? 'isolated' : 'normal' });
    }
  }
  const det = rows.filter((r) => r.verdict === 'isolated');
  const near = rows.filter((r) => r.verdict === 'normal').sort((p, q) => q.residual - p.residual).slice(0, Math.max(0, limit - det.length));
  return [...det, ...near].sort((p, q) => p.y - q.y || p.x - q.x);
}

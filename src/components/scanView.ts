// What each cell of the scan shows, as a pure function of (mode, stage, sweep column). No drawing here.

import { hash2, clamp } from '../lib/rng';
import { idx, rampChar, COLS } from '../simulations/retinalField';
import type { Analysis } from '../simulations/anomalyDetection';

export type Mode = 'baseline' | 'netrad';
export type GTone = 'base' | 'dim' | 'proc' | 'resid' | 'ok' | 'bad';

export interface Glyph {
  ch: string;
  tone: GTone;
  /** 0..1 */
  a: number;
  bracket?: 'ok' | null;
  box?: 'bad' | null;
}

export const STAGES: Record<Mode, readonly string[]> = {
  netrad: [
    'Initialise noisy observation',
    'Estimate normal structure',
    'Reconstruct pixel-space signal',
    'Calculate local residual',
    'Threshold anomalous locations',
    'Lock detected coordinates',
  ],
  baseline: [
    'Initialise noisy observation',
    'Pool every cell into one number',
    'Average the residual',
    'Compare with the pass line',
    'Issue the verdict',
    'Audit against ground truth',
  ],
};

export const STAGE_COUNT = 6;
export const HOLD = 9; // ticks held after a sweep finishes

const residChar = (r: number, tau: number) => (r < 0.25 * tau ? '·' : r < 0.6 * tau ? '░' : r < tau ? '▒' : '█');

export function glyphFor(a: Analysis, mode: Mode, stage: number, col: number, showResid: boolean, x: number, y: number): Glyph {
  const i = idx(x, y);
  const obs = a.patch.observed[i];
  const rec = a.recon[i];
  const res = a.residual[i];
  const done = x < col;
  const active = !done && x < col + 1 && col < COLS;
  const seed = a.patch.seed;
  const noisy = clamp(obs + (hash2(x, y, seed * 31 + 7) - 0.5) * 0.62);
  const baseGlyph = (v: number, tone: GTone = 'base', alpha = 0.62 + 0.38 * v): Glyph => ({ ch: rampChar(v), tone, a: alpha });
  const dim = (v: number): Glyph => ({ ch: rampChar(v), tone: 'dim', a: 0.62 });
  const detect = a.detectMask[i] === 1;

  if (showResid) {
    return { ch: residChar(res, a.tau), tone: 'resid', a: res >= a.tau ? 1 : 0.45 + res / a.tau, bracket: mode === 'netrad' && stage >= 5 && detect && done ? 'ok' : null };
  }

  if (stage === 0) {
    const g = done || active ? baseGlyph(noisy) : baseGlyph(obs);
    if (active) g.tone = 'proc';
    return g;
  }

  if (mode === 'netrad') {
    if (stage === 1) {
      if (done || active) return { ...baseGlyph(Math.round(rec * 3) / 3), tone: active ? 'proc' : 'base' };
      return dim(noisy);
    }
    if (stage === 2) {
      if (done || active) return { ...baseGlyph(rec), tone: active ? 'proc' : 'base' };
      return dim(Math.round(rec * 3) / 3);
    }
    if (stage === 3) {
      if (done || active) return { ch: residChar(res, a.tau), tone: active ? 'proc' : 'resid', a: res >= a.tau ? 1 : 0.5 + res / a.tau };
      return dim(rec);
    }
    if (stage === 4) {
      if (done || active) return detect ? { ch: '◆', tone: 'proc', a: 1 } : { ...dim(rec), a: 0.34 };
      return { ch: residChar(res, a.tau), tone: 'dim', a: 0.5 };
    }
    // stage 5: lock. The reconstruction stays faintly visible as context.
    if (detect) return done ? { ch: '◆', tone: 'ok', a: 1, bracket: 'ok' } : { ch: '◆', tone: 'proc', a: 1 };
    return { ...dim(rec), a: 0.34 };
  }

  // baseline: global pooling
  if (stage === 1) {
    if (done || active) return { ...dim(obs), a: 0.34, tone: active ? 'proc' : 'dim' };
    return baseGlyph(obs);
  }
  if (stage === 2) {
    if (done || active) return { ch: residChar(res, a.tau), tone: active ? 'proc' : 'resid', a: 0.35 + 0.3 * Math.min(1, res / a.tau) };
    return { ...dim(obs), a: 0.34 };
  }
  if (stage === 3 || stage === 4) return { ...dim(obs), a: 0.46 };
  // stage 5: audit, the lesions the average could not see
  if (a.patch.anomalyMask[i] === 1) return done ? { ch: '◆', tone: 'bad', a: 1, box: 'bad' } : { ...dim(obs), a: 0.46 };
  return { ...dim(obs), a: 0.4 };
}

/** 0..1 strength of the sampling wavefront at column x: a three-cell band riding the sweep, with falloff. */
export const wavefront = (x: number, col: number) => Math.max(0, 1 - Math.abs(x + 0.5 - (col + 1.1)) / 2.2);

/** How many ground-truth lesions the run has flagged so far (for the readout). */
export function revealed(a: Analysis, mode: Mode, stage: number, col: number): number {
  if (mode === 'baseline') return 0;
  // candidates are marked in stage 5 of the run; the count rises only as each one is locked
  if (stage < 5) return 0;
  if (col >= COLS) return a.hits;
  return a.detections.filter((d) => d.isLesion && d.x < col).length;
}

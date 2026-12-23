// The river: one current of dots that runs down the whole page and links its scenes. Pure geometry, no DOM.
//
// A course is a list of gates. Between two gates the river leaves and arrives vertically, so it can be indexed
// by document y alone: at height y it has one centre, one width, and a number of branches.

import { clamp, lerp, smoothstep } from '../lib/rng';

export interface Gate {
  y: number;
  x: number;
  /** full width of the current, px */
  w: number;
  /** 0 = one stream, 1 = fully parted into `n` */
  split?: number;
  n?: number;
  /** share of the dots that show here, 0..1 */
  flow?: number;
}

export const STEP = 6;

export interface Course {
  y0: number;
  y1: number;
  x: Float32Array;
  w: Float32Array;
  split: Float32Array;
  n: Uint8Array;
  flow: Float32Array;
}

export function buildCourse(gates: Gate[]): Course {
  const g = gates.filter((a, i) => i === 0 || a.y > gates[i - 1].y).sort((a, b) => a.y - b.y);
  const y0 = g[0].y;
  const y1 = g[g.length - 1].y;
  const m = Math.max(2, Math.ceil((y1 - y0) / STEP) + 1);
  const c: Course = { y0, y1, x: new Float32Array(m), w: new Float32Array(m), split: new Float32Array(m), n: new Uint8Array(m), flow: new Float32Array(m) };
  let k = 0;
  for (let i = 0; i < m; i++) {
    const y = Math.min(y1, y0 + i * STEP);
    while (k < g.length - 2 && y > g[k + 1].y) k++;
    const a = g[k];
    const b = g[k + 1];
    const t = clamp((y - a.y) / (b.y - a.y));
    const s = smoothstep(0, 1, t);
    c.x[i] = lerp(a.x, b.x, s);
    c.w[i] = lerp(a.w, b.w, s);
    c.split[i] = lerp(a.split ?? 0, b.split ?? 0, s);
    c.n[i] = Math.max(a.n ?? 1, b.n ?? 1);
    c.flow[i] = lerp(a.flow ?? 1, b.flow ?? 1, t);
  }
  return c;
}

/** x of a dot at height y whose place across the current is `l` ∈ [−0.5, 0.5] */
export function courseX(c: Course, y: number, l: number): number {
  const i = Math.min(c.x.length - 1, Math.max(0, Math.round((y - c.y0) / STEP)));
  const s = c.split[i];
  if (s <= 0.001 || c.n[i] < 2) return c.x[i] + l * c.w[i];
  // branches: the same dots, gathered around n centres
  const n = c.n[i];
  const u = l + 0.5;
  const b = Math.min(n - 1, Math.floor(u * n));
  const inner = u * n - b - 0.5;
  const parted = ((b + 0.5) / n - 0.5 + (inner * 0.34) / n) * c.w[i];
  return c.x[i] + lerp(l * c.w[i], parted, s);
}

export const courseFlow = (c: Course, y: number) =>
  y < c.y0 || y > c.y1 ? 0 : c.flow[Math.min(c.flow.length - 1, Math.max(0, Math.round((y - c.y0) / STEP)))];

/**
 * Keeps a dot inside the visible window without tying it to the scroll: its height is fixed in the document
 * (plus the current) and only wraps when it is off screen.
 */
export const wrapY = (seedY: number, top: number, span: number) => {
  const d = (seedY - top) % span;
  return top + (d < 0 ? d + span : d);
};

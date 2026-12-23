// Pure maps from scroll position to named progress values. No DOM here beyond the numbers passed in.

import { clamp, smoothstep } from '../lib/rng';

/** piecewise-linear remap of x from [a,b] to [0,1], clamped */
export const seg = (x: number, a: number, b: number) => clamp((x - a) / (b - a));

/** The flight: where the camera is on the optical axis, in eyeball radii, at progress f ∈ [0,1]. */
const KEYS: readonly [number, number][] = [
  [0, 4.6], // in front of the eye
  [0.2, 3.7],
  [0.4, 1.55], // at the cornea
  [0.52, 0.86], // at the pupil: from here everything is dark
  [0.64, 0.42], // through the lens
  [0.8, 0.02], // inside, the retina ahead
  [1, -0.04],
];
export function cameraAt(f: number): number {
  const n = KEYS.length;
  let i = 0;
  while (i < n - 2 && f > KEYS[i + 1][0]) i++;
  // monotone cubic: no key overshoots, so the camera never backs up
  const slope = (k: number) => (KEYS[k + 1][1] - KEYS[k][1]) / (KEYS[k + 1][0] - KEYS[k][0]);
  const tan = (k: number) => {
    if (k === 0 || k === n - 1) return k === 0 ? slope(0) * 0.4 : 0;
    const [a, b] = [slope(k - 1), slope(k)];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const [[x0, y0], [x1, y1]] = [KEYS[i], KEYS[i + 1]];
  const h = x1 - x0;
  const t = clamp((f - x0) / h);
  const [t2, t3] = [t * t, t * t * t];
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * tan(i) + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * tan(i + 1);
}

/**
 * The pinned scene's story, a pure function of how far through the pin the reader has scrolled (q ∈ [0,1]):
 * the patch is averaged into one number, the audit shows what that hid, then the local view strips the patch
 * down to what a healthy retina cannot explain.
 */
export type Phase = 'patch' | 'pooled' | 'missed' | 'local' | 'found';
export interface Story {
  phase: Phase;
  /** averaging front, 0..1 across the patch */
  pool: number;
  /** the three missed cells are marked */
  audit: number;
  /** local front, 0..1 across the patch */
  local: number;
}
const T = { pool: [0.05, 0.3], audit: [0.34, 0.4], local: [0.5, 0.84] } as const;
export function storyAt(q: number, stepped = false): Story {
  const f = (r: readonly [number, number]) => (stepped ? (q >= r[0] ? 1 : 0) : seg(q, r[0], r[1]));
  const pool = f(T.pool);
  const audit = f(T.audit);
  const local = f(T.local);
  const phase: Phase = local >= 1 ? 'found' : local > 0 ? 'local' : audit > 0 ? 'missed' : pool > 0 ? 'pooled' : 'patch';
  return { phase, pool, audit, local };
}
/** the story takes this share of the pin; the rest is the dive into one lesion */
export const STORY_SHARE = 0.6;
/** 0..1: the camera closes in on one found cell until its dots are the next page */
export const diveAt = (q: number, stepped = false) => (stepped ? 0 : seg(q, STORY_SHARE + 0.03, 1));

/** where in the story a click on "average" / "local" should take the reader */
export const STORY_STOPS = { average: 0.44, local: 0.92 } as const;

export { smoothstep, clamp };

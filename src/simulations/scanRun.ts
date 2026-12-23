// The scan as a state machine advanced in fixed ticks (30 Hz). Pure: no DOM, no React, no clock.
//
// An automatic demonstration runs two experiments back to back on the same patch:
//   1. baseline: the aggregate score passes the patch; the audit then reveals what it missed
//   2. NetrAD-style pixel-space reconstruction: residuals isolate each anomaly, one at a time
// then holds the finished result and drops into a passive monitoring state.
// Manual control (mode switch, stage jump) clears `auto`, and the run then respects the visitor's choice.

import { COLS } from './retinalField';

export const TICK_HZ = 30;
export type Mode = 'baseline' | 'netrad';

export interface Run {
  mode: Mode;
  seed: number;
  stage: number;
  /** wavefront position in columns (fractional) */
  col: number;
  /** ticks spent holding after the sweep of this stage */
  hold: number;
  paused: boolean;
  done: boolean;
  resid: boolean;
  /** the automatic baseline → NetrAD demonstration is in charge */
  auto: boolean;
  /** ticks left before the demonstration chains into the second experiment */
  gap: number;
  /** ticks since the run finished (drives the idle monitoring state) */
  idle: number;
  /** ticks since the run was created (character substitution clock) */
  tick: number;
}

interface Timing {
  /** columns per tick; COLS or more means the stage has no sweep */
  speed: number;
  /** ticks held after the sweep */
  hold: number;
}

/** per mode, per stage. Chosen so the full automatic demonstration lasts ~15 s. */
export const TIMING: Record<Mode, readonly Timing[]> = {
  baseline: [
    { speed: 1.5, hold: 6 },
    { speed: 1.3, hold: 6 },
    { speed: 1.5, hold: 6 },
    { speed: COLS, hold: 26 },
    { speed: COLS, hold: 30 },
    { speed: 0.55, hold: 50 },
  ],
  netrad: [
    { speed: 1.5, hold: 4 },
    { speed: 1.3, hold: 4 },
    { speed: 1.3, hold: 4 },
    { speed: 1.4, hold: 4 },
    { speed: 1.2, hold: 6 },
    { speed: 0.55, hold: 40 },
  ],
};
export const GAP_TICKS = 30;
export const STAGE_COUNT = 6;

export const newRun = (seed = 3): Run => ({
  mode: 'baseline',
  seed,
  stage: 0,
  col: 0,
  hold: 0,
  paused: true,
  done: false,
  resid: false,
  auto: true,
  gap: 0,
  idle: 0,
  tick: 0,
});

/** restart a mode from stage 0, keeping seed / auto / resid */
export const restart = (r: Run, mode: Mode = r.mode, paused = false): void => {
  r.mode = mode;
  r.stage = 0;
  r.col = 0;
  r.hold = 0;
  r.done = false;
  r.gap = 0;
  r.idle = 0;
  r.paused = paused;
};

/** speed (cols/tick) of the current stage, used to turn a column distance into an age in ticks */
export const stageSpeed = (r: Run) => TIMING[r.mode][r.stage].speed;

/** One tick. Returns true when something discrete changed (stage, mode, done, gap). */
export function tick(r: Run): boolean {
  r.tick++;
  if (r.done) {
    r.idle++;
    return false;
  }
  if (r.paused) return false;
  if (r.gap > 0) {
    if (--r.gap === 0) {
      restart(r, 'netrad');
      return true;
    }
    return false;
  }
  const T = TIMING[r.mode][r.stage];
  if (r.col < COLS) {
    r.col = Math.min(COLS, r.col + T.speed);
    return false;
  }
  if (++r.hold < T.hold) return false;
  r.hold = 0;
  if (r.stage < STAGE_COUNT - 1) {
    r.stage++;
    r.col = TIMING[r.mode][r.stage].speed >= COLS ? COLS : 0;
    return true;
  }
  if (r.mode === 'baseline' && r.auto) {
    r.gap = GAP_TICKS;
    return true;
  }
  r.done = true;
  r.idle = 0;
  return true;
}

/** the whole automatic demonstration, in seconds (for the test and the report) */
export function demoSeconds(): number {
  const r = newRun();
  r.paused = false;
  let n = 0;
  while (!(r.done && r.mode === 'netrad') && n < 20000) {
    tick(r);
    n++;
  }
  return n / TICK_HZ;
}

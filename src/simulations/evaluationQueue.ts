// Simulated batch-evaluation monitor for a shared A100. One seeded state drives every number:
// per-sample cost, GPU contention ("load"), throughput, VRAM and ETA all derive from the same
// queue, so they move together instead of being randomised independently.

import { mulberry32, clamp, type Rng } from '../lib/rng';

export const TOTAL = 240;
export const BATCH = 8;
export const WEIGHTS_GB = 3.9;
export const GPU_GB = 40;

export interface Active {
  i: number;
  remainingMs: number;
  startedAt: number;
}
export interface LogRow {
  i: number;
  ms: number;
  ok: boolean;
}
export interface Job {
  seed: number;
  rng: Rng;
  cost: Float32Array;
  correct: Uint8Array;
  next: number;
  active: Active[];
  state: Uint8Array; // 0 queued, 1 active, 2 correct, 3 wrong
  done: number;
  right: number;
  t: number;
  load: number;
  loadClock: number;
  stamps: number[];
  log: LogRow[];
}

export function createJob(seed = 21): Job {
  const rng = mulberry32(seed);
  const cost = new Float32Array(TOTAL);
  const correct = new Uint8Array(TOTAL);
  for (let i = 0; i < TOTAL; i++) {
    cost[i] = 260 + rng() * 520; // ms of GPU time at no contention, depends on question length
    correct[i] = rng() < 0.72 ? 1 : 0;
  }
  return { seed, rng, cost, correct, next: 0, active: [], state: new Uint8Array(TOTAL), done: 0, right: 0, t: 0, load: 1.15, loadClock: 0, stamps: [], log: [] };
}

export function stepJob(j: Job, dtMs: number): void {
  j.t += dtMs;
  // other tenants on the card: slow random walk
  j.loadClock += dtMs;
  if (j.loadClock >= 250) {
    j.loadClock = 0;
    j.load = clamp(j.load + (j.rng() - 0.5) * 0.16, 1, 2.4);
  }
  while (j.active.length < BATCH && j.next < TOTAL) {
    const i = j.next++;
    j.active.push({ i, remainingMs: j.cost[i], startedAt: j.t });
    j.state[i] = 1;
  }
  // the GPU is shared across the batch: each sample advances at 1 / (load · concurrency^0.5)
  const rate = dtMs / (j.load * Math.sqrt(Math.max(1, j.active.length)));
  for (const a of j.active) a.remainingMs -= rate * 2.4;
  const still: Active[] = [];
  for (const a of j.active) {
    if (a.remainingMs <= 0) {
      const ok = j.correct[a.i] === 1;
      j.state[a.i] = ok ? 2 : 3;
      j.done++;
      if (ok) j.right++;
      j.stamps.push(j.t);
      j.log.push({ i: a.i, ms: Math.round(j.t - a.startedAt), ok });
      if (j.log.length > 80) j.log.shift();
    } else still.push(a);
  }
  j.active = still;
  while (j.stamps.length && j.stamps[0] < j.t - 4000) j.stamps.shift();
}

/** samples per second over the last 4 s */
export function throughput(j: Job): number {
  if (j.t < 600) return 0;
  const win = Math.min(4000, j.t);
  return (j.stamps.length / win) * 1000;
}

export function etaSeconds(j: Job): number | null {
  const tp = throughput(j);
  if (tp <= 0.01) return null;
  return (TOTAL - j.done) / tp;
}

export function vram(j: Job): { job: number; others: number; total: number } {
  const job = WEIGHTS_GB + 0.34 * j.active.length + 0.0009 * j.active.reduce((s, a) => s + j.cost[a.i], 0);
  const others = clamp(11 + (j.load - 1) * 11, 8, 30);
  return { job, others, total: Math.min(GPU_GB, job + others) };
}

export const finished = (j: Job) => j.done >= TOTAL;

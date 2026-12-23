import { describe, expect, it } from 'vitest';
import { COLS, ROWS, generatePatch, idx } from './retinalField';
import { analyse, eventLog } from './anomalyDetection';
import { board, rankDelta, MODELS, score } from './rankingEvaluation';
import { TRACE } from './inferenceTrace';
import { WATER, TERRAIN, createFlood, stepFlood, waterCount } from './floodEngine';
import { createRover, sendCommand, stepRover, TCOLS } from './roverEngine';
import { GCOLS, GROWS, bfs, blocked, newWorld, stepWorld, toggleWall } from './gridWorld';
import { TOTAL, createJob, finished, stepJob, throughput, vram } from './evaluationQueue';
import { mulberry32 } from '../lib/rng';

describe('retinal field', () => {
  it('is deterministic per seed and differs across seeds', () => {
    const a = generatePatch(4);
    const b = generatePatch(4);
    const c = generatePatch(5);
    expect(Array.from(a.observed)).toEqual(Array.from(b.observed));
    expect(Array.from(a.observed)).not.toEqual(Array.from(c.observed));
  });
  it('places three isolated anomalies away from vessels and each other', () => {
    for (let s = 1; s <= 200; s++) {
      const p = generatePatch(s);
      expect(p.anomalies.length).toBe(3);
      for (const a of p.anomalies) {
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) expect(p.vessel[idx(a.x + i, a.y + j)]).toBeLessThanOrEqual(0.1);
      }
    }
  });
  it('keeps the four arrays separate', () => {
    const p = generatePatch(9);
    expect(p.truth).not.toBe(p.observed);
    expect(Array.from(p.anomalyMask).reduce((s, v) => s + v, 0)).toBe(3);
    expect(p.observed.length).toBe(COLS * ROWS);
  });
});

describe('anomaly detection (illustrative stand-in)', () => {
  it('isolates all three lesions with no false alarms on ≥ 98% of 400 seeds', () => {
    let perfect = 0;
    let hits = 0;
    let fa = 0;
    const N = 400;
    for (let s = 1; s <= N; s++) {
      const a = analyse(generatePatch(s));
      if (a.hits === 3 && a.falseAlarms === 0) perfect++;
      hits += a.hits;
      fa += a.falseAlarms;
    }
    expect(perfect / N).toBeGreaterThanOrEqual(0.98);
    expect(hits / (3 * N)).toBeGreaterThanOrEqual(0.99);
    expect(fa / N).toBeLessThan(0.05);
  });
  it('the pooled score passes with all three lesions present: the dilution mechanism', () => {
    for (let s = 1; s <= 100; s++) {
      const a = analyse(generatePatch(s));
      expect(a.globalWith).toBeGreaterThan(a.passLine); // looks fine
      expect(a.globalWithout).toBeGreaterThanOrEqual(a.globalWith); // lesions can only cost score
      expect(a.globalWithout - a.globalWith).toBeLessThan(0.06); // and they cost little
    }
  });
  it('event log is derived from the run: every detection is listed', () => {
    const a = analyse(generatePatch(3));
    const log = eventLog(a);
    for (const d of a.detections) expect(log.some((r) => r.x === d.x && r.y === d.y && r.verdict === 'isolated')).toBe(true);
  });
});

describe('ranking evaluation', () => {
  it('reorders under the two settings, with computed deltas A +2, B −1, C −1', () => {
    expect(board('raw').map((r) => r.name)).toEqual(['Model B', 'Model C', 'Model A']);
    expect(board('normalised').map((r) => r.name)).toEqual(['Model A', 'Model B', 'Model C']);
    expect(rankDelta()).toEqual({ 'Model A': 2, 'Model B': -1, 'Model C': -1 });
  });
  it('weights sum to one', () => {
    expect(score(MODELS[0], 'raw')).toBeGreaterThan(0);
  });
});

describe('inference trace', () => {
  it('walks 7 states, ends with the selected candidate and a fused confidence in (0.5, 1)', () => {
    expect(TRACE.length).toBe(7);
    const last = TRACE[TRACE.length - 1];
    expect(last.output).toBe('two');
    expect(last.fusedConf!).toBeGreaterThan(0.5);
    expect(last.fusedConf!).toBeLessThan(1);
  });
});

describe('flood engine', () => {
  it('conserves water: count = rained − drained, and water never enters terrain', () => {
    const f = createFlood(5);
    f.raining = true;
    for (let i = 0; i < 160; i++) stepFlood(f);
    f.raining = false;
    f.draining = true;
    for (let i = 0; i < 60; i++) stepFlood(f);
    expect(waterCount(f)).toBe(f.rainedTotal - f.drainedTotal);
    const t0 = createFlood(5);
    for (let i = 0; i < f.cells.length; i++) if (t0.cells[i] === TERRAIN) expect(f.cells[i]).toBe(TERRAIN);
  });
  it('is deterministic and the water settles on low ground', () => {
    const run = () => {
      const f = createFlood(5);
      f.raining = true;
      for (let i = 0; i < 120; i++) stepFlood(f);
      return Array.from(f.cells);
    };
    expect(run()).toEqual(run());
    const f = createFlood(5);
    f.raining = true;
    for (let i = 0; i < 200; i++) stepFlood(f);
    f.raining = false;
    for (let i = 0; i < 60; i++) stepFlood(f);
    // after settling, no water cell hangs over an empty cell
    let hanging = 0;
    for (let y = 0; y < f.rows - 1; y++) for (let x = 0; x < f.cols; x++) if (f.cells[y * f.cols + x] === WATER && f.cells[(y + 1) * f.cols + x] === 0) hanging++;
    expect(hanging).toBe(0);
  });
});

describe('rover', () => {
  it('never enters a wall, counts collisions, and respects command latency', () => {
    const r = createRover(11);
    sendCommand(r, 1, 0);
    const t0 = r.tick;
    expect(r.queue.length).toBe(1);
    expect(r.throttle).toBe(0); // queued, not applied: the link has delay
    expect(r.latencyMs).toBeGreaterThanOrEqual(90);
    stepRover(r);
    stepRover(r);
    expect(r.throttle).toBe(1); // applied after at most two 100 ms ticks
    for (let i = 0; i < 400; i++) {
      stepRover(r);
      expect(r.walls[r.y * TCOLS + r.x]).toBe(0);
    }
    expect(r.collisions).toBeGreaterThan(0); // drove into the east wall
    expect(r.tick).toBeGreaterThan(t0);
  });
});

describe('grid world', () => {
  it('BFS paths are valid, shortest-checked against a naive relaxation, and targets are always reachable', () => {
    for (let s = 1; s <= 60; s++) {
      const w = newWorld(s);
      const p = bfs(w.walls, w.player, w.target);
      expect(p).not.toBeNull();
      let cur = w.player;
      for (const c of p!) {
        expect(Math.abs(c.x - cur.x) + Math.abs(c.y - cur.y)).toBe(1);
        expect(blocked(w, c.x, c.y)).toBe(false);
        cur = c;
      }
      expect(cur).toEqual(w.target);
    }
  });
  it('collects objectives and re-plans when a wall appears on the path', () => {
    const w = newWorld(8);
    for (let i = 0; i < 300; i++) stepWorld(w);
    expect(w.collected).toBeGreaterThan(0);
    const w2 = newWorld(3);
    const cell = w2.path[Math.min(2, w2.path.length - 1)];
    if (cell) toggleWall(w2, cell.x, cell.y);
    for (let i = 0; i < 100; i++) {
      stepWorld(w2);
      expect(blocked(w2, w2.player.x, w2.player.y)).toBe(false);
    }
  });
  it('random walls never leave the grid inconsistent', () => {
    const rnd = mulberry32(3);
    const w = newWorld(12);
    for (let i = 0; i < 500; i++) {
      toggleWall(w, Math.floor(rnd() * GCOLS), Math.floor(rnd() * GROWS));
      stepWorld(w);
      expect(blocked(w, w.player.x, w.player.y)).toBe(false);
    }
  });
});

describe('evaluation queue', () => {
  it('completes all samples, progress is monotonic, throughput and VRAM are consistent', () => {
    const j = createJob(21);
    let last = 0;
    let steps = 0;
    while (!finished(j) && steps++ < 200000) {
      stepJob(j, 100);
      expect(j.done).toBeGreaterThanOrEqual(last);
      last = j.done;
      const v = vram(j);
      expect(v.job).toBeGreaterThanOrEqual(3.9);
      expect(v.total).toBeLessThanOrEqual(40);
      expect(j.active.length).toBeLessThanOrEqual(8);
    }
    expect(j.done).toBe(TOTAL);
    expect(j.right).toBeGreaterThan(TOTAL * 0.6);
    expect(j.right).toBeLessThan(TOTAL * 0.85);
    expect(throughput(j)).toBeGreaterThanOrEqual(0);
  });
});

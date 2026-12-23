import { describe, expect, it } from 'vitest';
import { cameraAt, diveAt, storyAt, STORY_SHARE, STORY_STOPS } from './ScrollTimeline';
import { buildEye, EYE, LAYER, STRIDE } from '../graphics/eyeModel';
import { buildCourse, courseFlow, courseX, wrapY } from './river';
import { landsAt, LAND_SPAN, slotsOf, SUB } from './landing';
import { chain, run, signalCells } from './SignalPropagation';
import { createRover, stepRover } from '../simulations/roverEngine';
import { ROUTE, createPilot, pilotStep } from '../simulations/roverPilot';
import { createFlood, stepFlood, waterCount } from '../simulations/floodEngine';
import { newRun, restart, tick, demoSeconds, STAGE_COUNT } from '../simulations/scanRun';
import { COLS, ROWS, generatePatch } from '../simulations/retinalField';

describe('flight through the eye', () => {
  it('only ever moves inwards, without overshooting a key', () => {
    let was = Infinity;
    for (let f = 0; f <= 1.0001; f += 0.002) {
      const z = cameraAt(f);
      expect(z).toBeLessThanOrEqual(was + 1e-9);
      was = z;
    }
    expect(cameraAt(0)).toBeCloseTo(4.6);
    expect(cameraAt(1)).toBeCloseTo(-0.04);
  });
  it('is through the pupil before the first dot of the retina lands', () => {
    const through = Array.from({ length: 1001 }, (_, i) => i / 1000).find((f) => cameraAt(f) < EYE.openZ)!;
    const first = Math.min(...slotsOf(generatePatch(3).observed).map(landsAt)) - LAND_SPAN;
    expect(through).toBeLessThan(first);
  });
});

describe('pinned scene story', () => {
  it('runs patch, pooled, missed, local, found in that order and never goes back', () => {
    const order = ['patch', 'pooled', 'missed', 'local', 'found'];
    let at = 0;
    for (let q = 0; q <= 1; q += 0.005) {
      const s = storyAt(q);
      const i = order.indexOf(s.phase);
      expect(i).toBeGreaterThanOrEqual(at);
      at = i;
      // the audit never shows before the average is finished; the local view never starts before the audit is done
      if (s.audit > 0) expect(s.pool).toBe(1);
      if (s.local > 0) expect(s.audit).toBe(1);
    }
    expect(at).toBe(4);
  });
  it('the two buttons land on the states they name', () => {
    expect(storyAt(STORY_STOPS.average).phase).toBe('missed');
    expect(storyAt(STORY_STOPS.local).phase).toBe('found');
  });
  it('reduced motion only ever shows finished states', () => {
    for (let q = 0; q <= 1; q += 0.01) for (const v of Object.values(storyAt(q, true))) if (typeof v === 'number') expect([0, 1]).toContain(v);
  });
});

describe('dive', () => {
  it('starts only after the story has finished, and is complete at the end of the pin', () => {
    expect(diveAt(STORY_SHARE)).toBe(0);
    expect(storyAt(STORY_SHARE / STORY_SHARE).phase).toBe('found');
    expect(diveAt(1)).toBe(1);
    for (let q = 0, was = -1; q <= 1; q += 0.01) {
      expect(diveAt(q)).toBeGreaterThanOrEqual(was);
      was = diveAt(q);
    }
    expect(diveAt(1, true)).toBe(0); // reduced motion never dives
  });
});

describe('river', () => {
  const c = buildCourse([
    { y: 0, x: 500, w: 40 },
    { y: 600, x: 100, w: 40 },
    { y: 900, x: 700, w: 1000, split: 1, n: 4 },
    { y: 1500, x: 700, w: 1000, split: 1, n: 4, flow: 0 },
  ]);
  it('passes through its gates and never jumps sideways between them', () => {
    expect(courseX(c, 0, 0)).toBeCloseTo(500, 0);
    expect(courseX(c, 600, 0)).toBeCloseTo(100, 0);
    for (let y = 6; y <= 600; y += 6) expect(Math.abs(courseX(c, y, 0) - courseX(c, y - 6, 0))).toBeLessThan(12);
  });
  it('parts into as many branches as it is told, each around its own centre', () => {
    const at = new Set<number>();
    for (let l = -0.49; l < 0.5; l += 0.01) at.add(Math.floor((courseX(c, 1200, l) - 200) / 250));
    expect([...at].sort()).toEqual([0, 1, 2, 3]);
    expect(courseX(c, 1200, -0.375)).toBeCloseTo(325, 0);
  });
  it('is dry before its source and after its mouth', () => {
    expect(courseFlow(c, -5)).toBe(0);
    expect(courseFlow(c, 1500)).toBe(0);
    expect(courseFlow(c, 300)).toBe(1);
  });
  it('a dot keeps its place in the document while the window moves, and only wraps off screen', () => {
    const span = 1200;
    for (const seed of [13, 777, 4321]) {
      const y = wrapY(seed, 2000, span);
      expect(y).toBeGreaterThanOrEqual(2000);
      expect(y).toBeLessThan(2000 + span);
      if (y > 2050) expect(wrapY(seed, 2050, span)).toBeCloseTo(y);
    }
  });
});

describe('landing', () => {
  const slots = slotsOf(generatePatch(3).observed);
  it('every slot is unique and inside the patch', () => {
    expect(slots.length).toBeGreaterThan(1500);
    expect(new Set(slots.map((s) => s.k)).size).toBe(slots.length);
    for (const s of slots) {
      expect(s.k).toBeLessThan(COLS * ROWS * SUB * SUB);
      expect(s.fx > 0 && s.fx < 1 && s.fy > 0 && s.fy < 1).toBe(true);
    }
  });
  it('all dots are home before the flight ends', () => {
    for (const q of slots) {
      expect(landsAt(q)).toBeLessThan(0.97);
      expect(landsAt(q) - LAND_SPAN).toBeGreaterThan(0.5);
    }
  });
  it('the eye gives every slot exactly one dot of its retina', () => {
    const box = { x: 10, y: 20, w: 900, h: 400 };
    const eye = buildEye(0.4, slots, box);
    let n = 0;
    const seen = new Set<string>();
    for (let i = 0; i < eye.n; i++) {
      const o = i * STRIDE;
      if (!eye.data[o + 12]) continue;
      n++;
      expect(eye.data[o + 3]).toBe(LAYER.retina);
      seen.add(eye.data[o + 10].toFixed(1) + ',' + eye.data[o + 11].toFixed(1));
    }
    expect(n).toBe(slots.length);
    expect(seen.size).toBe(slots.length);
    expect(Array.from(buildEye(0.4, slots, box).data.slice(0, 400))).toEqual(Array.from(eye.data.slice(0, 400)));
  });
});

describe('signal propagation', () => {
  it('builds paths cell by cell and counts corners once', () => {
    expect(run([0, 0], [3, 0])).toHaveLength(4);
    const p = chain([0, 0], [3, 0], [3, 2]);
    expect(p).toHaveLength(6);
    expect(p[3]).toEqual([3, 0]);
  });
  it('lights a head and a fading trail, clipped to the path', () => {
    const p = run([0, 0], [9, 0]);
    expect(signalCells(p, 5.4, 4).map((c) => c.x)).toEqual([5, 4, 3, 2]);
    expect(signalCells(p, 1.2, 4).map((c) => c.x)).toEqual([1, 0]);
    expect(signalCells(p, -3, 4)).toHaveLength(0);
  });
});

describe('rover autopilot', () => {
  it('laps the route without touching a wall', () => {
    const r = createRover(11);
    const p = createPilot();
    for (let i = 0; i < 3000; i++) {
      pilotStep(r, p);
      stepRover(r);
    }
    expect(r.collisions).toBe(0);
    expect(p.laps).toBeGreaterThanOrEqual(2);
    expect(ROUTE.length).toBe(4);
  });
});

describe('flood rain rate', () => {
  it('accumulates fractional rates and conserves water', () => {
    const f = createFlood(5);
    f.raining = true;
    f.rainRate = 0.5;
    for (let i = 0; i < 200; i++) stepFlood(f);
    expect(f.rainedTotal).toBeGreaterThan(80);
    expect(f.rainedTotal).toBeLessThanOrEqual(100);
    expect(waterCount(f)).toBe(f.rainedTotal - f.drainedTotal);
  });
});

describe('scan run', () => {
  it('the automatic demonstration lasts about fifteen seconds', () => {
    const s = demoSeconds();
    expect(s).toBeGreaterThan(10);
    expect(s).toBeLessThan(18.5);
  });
  it('chains baseline into NetrAD only while auto is on', () => {
    const a = newRun();
    a.paused = false;
    let sawNetrad = false;
    for (let i = 0; i < 5000 && !a.done; i++) {
      tick(a);
      if (a.mode === 'netrad') sawNetrad = true;
    }
    expect(sawNetrad).toBe(true);
    expect(a.done).toBe(true);
    expect(a.stage).toBe(STAGE_COUNT - 1);
    const m = newRun();
    m.paused = false;
    m.auto = false;
    for (let i = 0; i < 5000 && !m.done; i++) tick(m);
    expect(m.mode).toBe('baseline');
    expect(m.done).toBe(true);
  });
  it('a restart clears the finished state and the idle clock', () => {
    const r = newRun();
    r.paused = false;
    for (let i = 0; i < 5000 && !r.done; i++) tick(r);
    for (let i = 0; i < 30; i++) tick(r);
    expect(r.idle).toBeGreaterThan(0);
    restart(r, 'netrad');
    expect(r.done).toBe(false);
    expect(r.col).toBe(0);
    expect(r.idle).toBe(0);
    expect(COLS).toBe(32);
  });
});

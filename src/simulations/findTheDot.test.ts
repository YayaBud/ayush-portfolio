import { describe, expect, it } from 'vitest';
import { bulge, placeAnomaly, setName, type NameSpec } from './findTheDot';

const ONE: NameSpec = { lines: ['AYUSH CHAUDHARY'], cols: 226, heights: [56], stroke: 4, gap: 3, lead: 0 };
const TWO: NameSpec = { lines: ['AYUSH', 'CHAUDHARY'], cols: 105, heights: [32, 44], stroke: 3, gap: 2, lead: 4 };

describe('find the dot', () => {
  it('sets every line flush to both edges, at any column count', () => {
    for (let cols = 84; cols <= 260; cols++) {
      const g = setName({ ...(cols > 180 ? ONE : TWO), cols });
      const xs = g.cells.filter((c) => c.on).map((c) => c.x);
      expect(Math.min(...xs)).toBe(0);
      expect(Math.max(...xs)).toBe(cols - 1);
      expect(new Set(g.cells.map((c) => c.y * cols + c.x)).size).toBe(g.cells.length);
    }
  });
  it('is a few thousand dots', () => {
    for (const s of [ONE, TWO]) {
      const n = setName(s).cells.filter((c) => c.on).length;
      expect(n).toBeGreaterThan(1800);
      expect(n).toBeLessThan(7000);
    }
  });
  it('hides one lit dot, never in the outer 4%, somewhere else each round, same place for the same seed', () => {
    for (const s of [ONE, TWO]) {
      const g = setName(s);
      let prev;
      for (let seed = 1; seed <= 400; seed++) {
        const i = placeAnomaly(g, seed, prev);
        const c = g.cells[i];
        expect(c.on).toBe(true);
        expect(c.x / g.cols).toBeGreaterThanOrEqual(0.04);
        expect((c.x + 1) / g.cols).toBeLessThanOrEqual(0.96);
        expect(c.y / g.rows).toBeGreaterThanOrEqual(0.04);
        expect((c.y + 1) / g.rows).toBeLessThanOrEqual(0.96);
        expect(placeAnomaly(g, seed, prev)).toBe(i);
        if (prev) expect(Math.abs(c.x - prev.x)).toBeGreaterThan(g.cols * 0.1);
        prev = c;
      }
    }
  });
  it('magnifies the centre, leaves the rim alone and never folds over', () => {
    expect(bulge(0, 80, 3)[1]).toBe(3);
    expect(bulge(80, 80, 3)).toEqual([80, 1]);
    let last = -1;
    for (let d = 0; d <= 80; d += 0.5) {
      const [r] = bulge(d, 80, 3);
      expect(r).toBeGreaterThan(last);
      expect(r).toBeLessThanOrEqual(80);
      last = r;
    }
  });
});

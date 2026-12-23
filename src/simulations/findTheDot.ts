// "Find the dot": the name set as a grid of round dots, exactly one of which is wrong. Pure: no DOM, no clock.
//
// The letters are drawn for this page: one monoline stroke bent around rounded boxes, so a glyph can be
// set to any width and height and its stroke stays the same number of dots. Only the letters of the name exist.

import { mulberry32 } from '../lib/rng';

export interface Cell {
  /** column and row in the grid */
  x: number;
  y: number;
  /** letter this cell belongs to, counted along its line (a gap belongs to the letter before it) */
  l: number;
  on: boolean;
}
export interface NameSpec {
  lines: readonly string[];
  cols: number;
  /** rows per line */
  heights: readonly number[];
  stroke: number;
  /** columns between letters */
  gap: number;
  /** rows between lines */
  lead: number;
}
export interface NameGrid {
  cols: number;
  rows: number;
  /** letters per line, spaces excluded */
  letters: number[];
  /** every cell, lit or not, row by row within each line */
  cells: Cell[];
}

const inside = (x: number, y: number, x0: number, y0: number, x1: number, y1: number, r: number) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const qx = Math.max(x0 + r - x, x - x1 + r, 0);
  const qy = Math.max(y0 + r - y, y - y1 + r, 0);
  return qx * qx + qy * qy <= r * r;
};

/** is the point (dot centre) on the letter? box is w × h cells, stroke is s cells */
function onGlyph(ch: string, x: number, y: number, w: number, h: number, s: number): boolean {
  const r = Math.min(w / 2, s * 1.9);
  const ring = (x0: number, y0: number, x1: number, y1: number) =>
    inside(x, y, x0, y0, x1, y1, r) && !inside(x, y, x0 + s, y0 + s, x1 - s, y1 - s, Math.max(0, r - s));
  const m = Math.round((h - s) / 2); // top row of a middle bar
  const bar = (top: number) => y > top && y < top + s;
  switch (ch) {
    case 'A':
      return ring(0, 0, w, 3 * h) || bar(Math.round(h * 0.58));
    case 'Y': {
      const cup = Math.round(h * 0.56);
      return ring(0, -h, w, cup) || (Math.abs(x - w / 2) < s / 2 && y > cup - s);
    }
    case 'U':
      return ring(0, -h, w, h);
    case 'H':
      return x < s || x > w - s || bar(m);
    case 'C':
      return ring(0, 0, w, h) && !(x > w / 2 && y > h * 0.34 && y < h * 0.66);
    case 'D':
      return x < s || ring(-w, 0, w, h);
    case 'R':
      return x < s || ring(-w, 0, w, m + s) || (x > w / 2 && ring(-w, m, w, 3 * h));
    case 'S': {
      const t = Math.round(h * 0.3);
      return (
        ((x <= w / 2 || y < t) && ring(0, 0, w, m + s)) || ((x >= w / 2 || y > h - t) && ring(0, m, w, h))
      );
    }
    default:
      return false;
  }
}

/** Sets the lines so that each one spans exactly `cols` columns. */
export function setName(spec: NameSpec): NameGrid {
  const { cols, stroke: s, gap, lead } = spec;
  const cells: Cell[] = [];
  const letters: number[] = [];
  let top = 0;
  spec.lines.forEach((line, li) => {
    const h = spec.heights[li];
    const words = line.split(' ');
    const chars = [...words.join('')];
    const n = chars.length;
    letters.push(n);
    const space = s + gap + 1; // a word space replaces the letter gap
    let left = cols - gap * (n - words.length) - space * (words.length - 1);
    const widths = chars.map(() => Math.floor(left / n));
    left -= widths[0] * n;
    // Y needs the stroke's parity or its stem sits half a dot off centre
    chars.forEach((c, i) => {
      if (c !== 'Y' || (widths[i] - s) % 2 === 0) return;
      const d = left > 0 ? 1 : -1;
      widths[i] += d;
      left -= d;
    });
    // spare columns go to the other letters, one each: one dot in thirteen is invisible, a ragged edge is not
    for (let i = 0; left > 0; i = (i + 1) % n) {
      if (chars[i] === 'Y') continue;
      widths[i]++;
      left--;
    }
    const breaks = new Set<number>();
    words.slice(0, -1).reduce((k, w) => (breaks.add(k + w.length - 1), k + w.length), 0);
    let x0 = 0;
    chars.forEach((c, l) => {
      const after = l === n - 1 ? 0 : breaks.has(l) ? space : gap;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < widths[l] + after; x++)
          cells.push({ x: x0 + x, y: top + y, l, on: x < widths[l] && onGlyph(c, x + 0.5, y + 0.5, widths[l], h, s) });
      x0 += widths[l] + after;
    });
    top += h + lead;
  });
  return { cols, rows: top - lead, letters, cells };
}

/**
 * Index of the wrong dot. Always lit, with four lit neighbours (a mark on the edge of a letter would read as
 * a rough edge), never in the outer 4% of the picture, and at least 12% of the width away from the last one.
 */
export function placeAnomaly(g: NameGrid, seed: number, prev?: Cell): number {
  const lit = new Set(g.cells.filter((c) => c.on).map((c) => c.y * g.cols + c.x));
  const fits: number[] = [];
  g.cells.forEach((c, i) => {
    const k = c.y * g.cols + c.x;
    if (!c.on || !lit.has(k - 1) || !lit.has(k + 1) || !lit.has(k - g.cols) || !lit.has(k + g.cols)) return;
    if (c.x < g.cols * 0.04 || c.x + 1 > g.cols * 0.96 || c.y < g.rows * 0.04 || c.y + 1 > g.rows * 0.96) return;
    if (prev && Math.abs(c.x - prev.x) < g.cols * 0.12) return;
    fits.push(i);
  });
  return fits[Math.floor(mulberry32(seed)() * fits.length)];
}

/** Lens: the centre is magnified `m` times, the rim stays put. Returns [new distance from centre, dot scale]. */
export function bulge(d: number, R: number, m: number): readonly [number, number] {
  if (d >= R || m <= 1) return [d, 1];
  const q = 1 + ((m - 1) * d) / R;
  return [(d * m) / q, m / (q * q)];
}

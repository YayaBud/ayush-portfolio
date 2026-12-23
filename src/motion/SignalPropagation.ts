// Signals travelling along character paths. A path is a list of grid cells; a signal is a head position
// (fractional, in cells) plus a trail that fades behind it. Pure geometry, no drawing.

export type Cell = [number, number];

/** axis-aligned inclusive run of cells from a to b */
export function run(a: Cell, b: Cell): Cell[] {
  const out: Cell[] = [];
  const dx = Math.sign(b[0] - a[0]);
  const dy = Math.sign(b[1] - a[1]);
  let [x, y] = a;
  for (;;) {
    out.push([x, y]);
    if (x === b[0] && y === b[1]) break;
    x += dx;
    y += dy;
  }
  return out;
}

/** a polyline through waypoints, with the shared corner cells counted once */
export function chain(...pts: Cell[]): Cell[] {
  const out: Cell[] = [];
  for (let i = 1; i < pts.length; i++) {
    const seg = run(pts[i - 1], pts[i]);
    if (i > 1) seg.shift();
    out.push(...seg);
  }
  return out;
}

/** trail glyphs, head first */
export const TRAIL = ['█', '▓', '▒', '░'] as const;

export interface Lit {
  x: number;
  y: number;
  ch: (typeof TRAIL)[number];
  /** 0 head … 1 tail end */
  age: number;
}

/** the cells a signal occupies when its head is at `pos` (cells along the path; may be fractional or past the ends) */
export function signalCells(path: Cell[], pos: number, trail = 4): Lit[] {
  const out: Lit[] = [];
  const h = Math.floor(pos);
  for (let i = 0; i < trail; i++) {
    const k = h - i;
    if (k < 0 || k >= path.length) continue;
    out.push({ x: path[k][0], y: path[k][1], ch: TRAIL[Math.min(i, TRAIL.length - 1)], age: i / trail });
  }
  return out;
}

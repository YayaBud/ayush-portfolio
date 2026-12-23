// The screen every game draws on: a grid of characters. One cell is four bytes: which character, which ink,
// how bright, and whether anything is there at all (0 lets the 3D scene behind show through).

const SPECIAL = '█▓▒░▀▄▌▐■●◆▲▼◀▶│─┌┐└┘·°×═║♥';
export const GLYPHS = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + SPECIAL;
const INDEX = new Map([...GLYPHS].map((c, i) => [c, i]));
export const glyph = (c: string) => INDEX.get(c) ?? 0;

/** inks, by name. The order is the order of the palette in the renderer. */
export const INK = { none: 0, pale: 1, dim: 2, faint: 3, lime: 4, red: 5, amber: 6, cyan: 7, green: 8, gold: 9, blue: 10, hot: 11, brick: 12, sand: 13, navy: 14, bone: 15 } as const;
export type Ink = (typeof INK)[keyof typeof INK];
/** 0..1 each; `lime` and the greys are replaced by the page's own colours */
export const PALETTE: number[][] = [
  [0, 0, 0], [0.95, 0.94, 0.93], [0.66, 0.66, 0.62], [0.36, 0.37, 0.33], [0.72, 0.96, 0.23], [0.94, 0.27, 0.27], [0.97, 0.65, 0.14], [0.36, 0.84, 0.86],
  [0.42, 0.7, 0.3], [0.98, 0.82, 0.38], [0.42, 0.52, 0.95], [1, 0.97, 0.86], [0.8, 0.34, 0.2], [0.85, 0.72, 0.5], [0.3, 0.36, 0.62], [0.93, 0.89, 0.8],
];

/** 3 × 5 numerals, one number per row, its bits are the blocks */
const FONT: Record<string, readonly number[]> = {
  '0': [7, 5, 5, 5, 7], '1': [2, 6, 2, 2, 7], '2': [7, 1, 7, 4, 7], '3': [7, 1, 3, 1, 7], '4': [5, 5, 7, 1, 1],
  '5': [7, 4, 7, 1, 7], '6': [7, 4, 7, 5, 7], '7': [7, 1, 1, 2, 2], '8': [7, 5, 7, 5, 7], '9': [7, 5, 7, 1, 7],
};

export class Cells {
  readonly data: Uint8Array;
  constructor(
    readonly cols: number,
    readonly rows: number,
    /** how many cells wide one cell is tall: a character is narrower than its line */
    readonly asp: number,
    /** 2 where the grid is too fine to read: `say` then sets its characters twice as large, over 2 × 2 cells */
    readonly k = 1,
  ) {
    this.data = new Uint8Array(cols * rows * 4);
  }
  clear() {
    this.data.fill(0);
  }
  put(x: number, y: number, g: number, ink: number, b = 1) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
    const o = (y * this.cols + x) * 4;
    this.data[o] = g;
    this.data[o + 1] = ink;
    this.data[o + 2] = b <= 0 ? 0 : b >= 1 ? 255 : (b * 255) | 0;
    this.data[o + 3] = 255;
  }
  ch(x: number, y: number, c: string, ink: number, b = 1) {
    this.put(Math.floor(x), Math.floor(y), glyph(c), ink, b);
  }
  /** is there something other than a blank here? */
  at(x: number, y: number) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return 0;
    return this.data[(y * this.cols + x) * 4];
  }
  text(x: number, y: number, s: string, ink: number, b = 1) {
    x = Math.round(x);
    y = Math.round(y);
    for (const c of s) this.put(x++, y, glyph(c), ink, b);
  }
  /** words somebody should be able to read, on a cleared strip */
  say(x: number, y: number, s: string, ink: number, b = 1) {
    if (this.k === 1) return this.text(x, y, s, ink, b);
    x = Math.round(x);
    y = Math.round(y);
    for (const c of s) {
      for (const [i, j] of [[1, 0], [0, 1], [1, 1], [0, 0]]) this.put(x + i, y + j, i || j ? 0 : glyph(c), ink, b);
      const o = (y * this.cols + x) * 4 + 3;
      if (x >= 0 && y >= 0 && x < this.cols - 1 && y < this.rows - 1) this.data[o] = 200;
      x += 2;
    }
  }
  centre(y: number, s: string, ink: number, b = 1) {
    this.say((this.cols - s.length * this.k) / 2, y, s, ink, b);
  }
  fill(x: number, y: number, w: number, h: number, c: string, ink: number, b = 1) {
    const g = glyph(c);
    for (let j = Math.round(y); j < Math.round(y + h); j++) for (let i = Math.round(x); i < Math.round(x + w); i++) if (i >= 0 && j >= 0) this.put(i, j, g, ink, b);
  }
  frame(x: number, y: number, w: number, h: number, ink: number, b = 1) {
    x = Math.round(x);
    y = Math.round(y);
    w = Math.max(2, Math.round(w));
    h = Math.max(2, Math.round(h));
    for (let i = 1; i < w - 1; i++) {
      this.ch(x + i, y, '─', ink, b);
      this.ch(x + i, y + h - 1, '─', ink, b);
    }
    for (let j = 1; j < h - 1; j++) {
      this.ch(x, y + j, '│', ink, b);
      this.ch(x + w - 1, y + j, '│', ink, b);
    }
    this.ch(x, y, '┌', ink, b);
    this.ch(x + w - 1, y, '┐', ink, b);
    this.ch(x, y + h - 1, '└', ink, b);
    this.ch(x + w - 1, y + h - 1, '┘', ink, b);
  }
  /** the character that leans the way a stroke leans; dx in cells, dy in rows */
  lean(dx: number, dy: number) {
    const a = Math.atan2(dy * this.asp, dx);
    const k = ((Math.round((a / Math.PI) * 4) % 4) + 4) % 4;
    return k === 0 ? '-' : k === 1 ? '\\' : k === 2 ? '|' : '/';
  }
  line(x0: number, y0: number, x1: number, y1: number, ink: number, b = 1, c?: string) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0) * 1.01)));
    const g = c ?? this.lean(x1 - x0, y1 - y0);
    for (let i = 0; i <= n; i++) this.ch(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, g, ink, b);
  }
  /** big numerals, 3 × 5 blocks of `k` rows each */
  big(x: number, y: number, s: string, k: number, ink: number, b = 1, c = '█') {
    const w = Math.max(1, Math.round(k * this.asp));
    [...s].forEach((d, n) =>
      FONT[d]?.forEach((row, j) => {
        for (let i = 0; i < 3; i++) if (row & (4 >> i)) this.fill(x + (n * 4 + i) * w, y + j * k, w, k, c, ink, b);
      }),
    );
  }
  bar(x: number, y: number, w: number, v: number, ink: number, b = 1) {
    x = Math.round(x);
    for (let i = 0; i < w; i++) this.ch(x + i, y, i < Math.round(v * w) ? '█' : '░', i < Math.round(v * w) ? ink : INK.faint, b);
  }
}

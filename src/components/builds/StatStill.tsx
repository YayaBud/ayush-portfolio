import { useEffect, useRef } from 'react';
import type { Build, Stat } from '../../data/projects';
import { fbm, hash2, smoothstep, valueNoise } from '../../lib/rng';
import { motion } from '../../motion/MotionEngine';
import { halftone, useStageCanvas, type Ctx, type Ink } from './pixels';

// Builds with no live demo get one still: their own figure, set as large as the stage allows, next to the
// thing it counts or is measured against. Printed once in 0.4 s, then nothing moves.

const RESOLVE = 0.42; // seconds
type Tone = (x: number, y: number) => number;

interface Plate {
  /** dots in the accent and in ink; each returns the share of a tile covered, 0..1 */
  accent?: Tone;
  ink?: Tone;
  /** hard-edged parts and labels, drawn over the dots */
  over?: (g: Ctx, ink: Ink) => void;
}
interface Sheet {
  w: number;
  h: number;
  /** dot pitch */
  p: number;
  /** margin */
  m: number;
  /** where the dot grid starts, so that its lines fall on the margin and on the foot */
  ox: number;
  oy: number;
}

const SANS = '"Instrument Sans Variable", "Instrument Sans", Arial, sans-serif';
const MONO = '"Geist Mono Variable", ui-monospace, Consolas, monospace';
const TRACK = -0.035;

const type = (g: Ctx, size: number) => {
  g.font = `500 ${size}px ${SANS}`;
  g.letterSpacing = `${TRACK * size}px`;
};
let ruler: Ctx | null = null;
/** ink box of a word at 1 px font size: side bearings vary, the drawn edge is what aligns */
function extent(text: string) {
  ruler ??= document.createElement('canvas').getContext('2d')!;
  type(ruler, 200);
  const r = ruler.measureText(text);
  return { left: r.actualBoundingBoxLeft / 200, width: (r.actualBoundingBoxLeft + r.actualBoundingBoxRight) / 200, up: r.actualBoundingBoxAscent / 200 };
}

/** draws at one pixel per tile, so the antialiased alpha of each pixel is that tile's coverage */
function cover({ w, h, p, ox, oy }: Sheet, put: (g: Ctx) => void): Tone {
  const nx = Math.ceil((w - ox) / p);
  const ny = Math.ceil((h - oy) / p);
  const c = document.createElement('canvas');
  c.width = nx;
  c.height = ny;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.setTransform(1 / p, 0, 0, 1 / p, -ox / p, -oy / p);
  put(g);
  const d = g.getImageData(0, 0, nx, ny).data;
  // steepened, so an edge is a full dot or none rather than a haze of specks
  return (x, y) => {
    const i = Math.floor((x - ox) / p);
    const j = Math.floor((y - oy) / p);
    return i < 0 || j < 0 || i >= nx || j >= ny ? 0 : smoothstep(0.2, 0.7, d[(j * nx + i) * 4 + 3] / 255);
  };
}
/** a word whose ink starts at x and stands on `base` */
const word = (g: Ctx, text: string, x: number, base: number, size: number) => {
  type(g, size);
  g.fillText(text, x + extent(text).left * size, base);
};
const fit = (text: string, w: number, h: number) => Math.min(w / extent(text).width, h / extent(text).up);
/** the same, with the letters a whole number of dots tall */
const fitDots = (text: string, w: number, h: number, p: number) => {
  const { up } = extent(text);
  return (Math.floor((fit(text, w, h) * up) / p) * p) / up;
};

function label(g: Ctx, text: string, x: number, y: number, color: string) {
  g.font = `500 13px ${MONO}`;
  g.letterSpacing = '0px';
  g.fillStyle = color;
  g.fillText(text, x, y);
}

/** solid at the top of the letters, opening into visible dots toward the foot, like ink running out */
const press = (t: Tone, top: number, foot: number): Tone => (x, y) => t(x, y) * (1 - 0.66 * smoothstep(top, foot, y));

/** figure on the left and picture on the right, or picture above and figure below when the sheet is narrow */
function pair(s: Sheet, stat: Stat, share: number) {
  const { w, h, m, p } = s;
  const narrow = w < 480;
  const foot = h - m - 28;
  const size = narrow ? fitDots(stat.value, w - 2 * m, h * 0.3, p) : fitDots(stat.value, (w - 2 * m) * share, h * 0.6, p);
  const up = extent(stat.value).up * size;
  const x0 = narrow ? 0 : m + extent(stat.value).width * size;
  const t = cover(s, (g) => word(g, stat.value, m, foot, size));
  return {
    figure: press(t, foot - up, foot),
    /** room left for the picture */
    x0, x1: w, y0: 0, y1: narrow ? foot - up - m * 0.5 : h,
    caption: (g: Ctx, ink: Ink) => label(g, stat.label, m, h - m + 2, ink.fg2),
  };
}

/** two columns to scale, the scores cut out of them */
function columns(s: Sheet, stat: Stat): Plate {
  const { w, h, m } = s;
  const [after, before] = stat.n!;
  const gap = m;
  const cw = (w - 2 * m - gap) / 2;
  const foot = h - m;
  const hA = foot - m - 20;
  const hB = (before / after) * hA;
  const size = fit(stat.value, cw - 40, h);
  const x2 = m + cw + gap;
  const up = extent(stat.value).up * size + 24;
  return {
    ink: (x, y) => (x > m && x < m + cw && y > foot - hB && y < foot ? 0.16 : 0),
    accent: (x, y) => (x > x2 && x < w - m && y > foot - hA && y < foot ? 1 - 0.7 * smoothstep(foot - hA * 0.8, foot, y) : 0),
    over: (g, ink) => {
      g.fillStyle = ink.bg;
      word(g, stat.value, x2 + 20, foot - hA + up, size);
      g.fillStyle = ink.fg;
      word(g, stat.versus!.value, m + 20, foot - hB + up, size);
      label(g, stat.versus!.label, m, foot - hB - 9, ink.fg2);
      label(g, stat.label, x2, foot - hA - 9, ink.fg);
    },
  };
}

const plates: Record<string, (s: Sheet, stat: Stat) => Plate> = {
  'injury-risk': columns,
  'multi-turn-rag': columns,
  // four agents round one memory
  hivemind(s, stat) {
    const { figure, caption, x0, x1, y0, y1 } = pair(s, stat, 0.46);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const rx = Math.min((x1 - x0) * 0.33, 190);
    const ry = Math.min((y1 - y0) * 0.33, (y1 - y0) / 2 - 34); // room for the names
    const hub = Math.min(rx, ry) * 0.42;
    const agents = [['Claude Code', -1, -1], ['Codex', 1, -1], ['Gemini', -1, 1], ['Antigravity', 1, 1]] as const;
    return {
      accent: (x, y) => Math.max(figure(x, y), Math.hypot(x - cx, y - cy) < hub ? 1 - 0.55 * smoothstep(0, hub, Math.hypot(x - cx, y - cy)) : 0),
      over: (g, ink) => {
        g.textAlign = 'center';
        for (const [name, sx, sy] of agents) {
          const x = cx + sx * rx;
          const y = cy + sy * ry;
          const d = Math.hypot(x - cx, y - cy);
          g.fillStyle = ink.fg2;
          // memories on the way in and out
          for (let r = hub + 10; r < d - 16; r += 9) g.fillRect(Math.round(cx + ((x - cx) * r) / d) - 1.5, Math.round(cy + ((y - cy) * r) / d) - 1.5, 3, 3);
          g.fillStyle = ink.fg;
          g.fillRect(Math.round(x) - 8, Math.round(y) - 8, 16, 16);
          label(g, name, x, y + (sy < 0 ? -18 : 28), ink.fg);
        }
        g.textAlign = 'left';
        caption(g, ink);
      },
    };
  },
  // a two-armed galaxy, tilted
  gravity(s, stat) {
    const { figure, caption, x0, x1, y0, y1 } = pair(s, stat, 0.42);
    const cx = x0 + (x1 - x0) * 0.52;
    const cy = (y0 + y1) / 2;
    const R = Math.min((x1 - x0) * 0.56, (y1 - y0) * 0.95);
    const [c, k] = [Math.cos(-0.42), Math.sin(-0.42)];
    return {
      accent: figure,
      ink: (x, y) => {
        if (figure(x, y) > 0 || (x < x0 + s.m && y > s.h - s.m - 24)) return 0;
        const u = (x - cx) * c - (y - cy) * k;
        const v = ((x - cx) * k + (y - cy) * c) / 0.52;
        const r = Math.hypot(u, v) / R;
        if (r > 1.15) return hash2(x, y, 11) > 0.988 ? 0.2 : 0;
        const arm = 0.5 + 0.5 * Math.cos(2 * Math.atan2(v, u) - 6.4 * Math.log(r + 0.12));
        const star = 0.55 + 0.9 * hash2(x, y, 4);
        return Math.min(1, 1.25 * Math.exp(-r * 9) + arm ** 2.2 * star * 0.62 * smoothstep(1.1, 0.15, r));
      },
      over: caption,
    };
  },
  // the photograph it reads: disc, vessels and all
  retinai(s, stat) {
    const { figure, caption, x0, x1, y0, y1 } = pair(s, stat, 0.52);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const R = Math.min((x1 - x0) * 0.44, (y1 - y0) * 0.44);
    const vessels = cover(s, (g) => {
      g.lineCap = 'round';
      const [ox, oy] = [cx + R * 0.42, cy];
      for (const [dy, ex, ey, width] of [[-0.75, -0.5, -0.62, 0.05], [0.75, -0.5, 0.62, 0.05], [-0.5, 0.5, -0.66, 0.035], [0.5, 0.5, 0.66, 0.035], [-0.3, -0.35, -0.24, 0.022], [0.32, -0.3, 0.26, 0.022]]) {
        g.lineWidth = R * width;
        g.beginPath();
        g.moveTo(ox, oy);
        g.quadraticCurveTo(ox - (ex < 0 ? 0.1 : -0.05) * R, cy + dy * R, cx + ex * R, cy + ey * R);
        g.stroke();
      }
    });
    return {
      accent: (x, y) => Math.max(figure(x, y), Math.hypot(x - cx - R * 0.42, y - cy) < R * 0.15 ? 1 : 0),
      ink: (x, y) => {
        const r = Math.hypot(x - cx, y - cy) / R;
        if (r > 1 || Math.hypot(x - cx - R * 0.42, y - cy) < R * 0.17) return 0;
        const fovea = 0.4 * Math.exp(-(((x - cx + R * 0.22) / (R * 0.16)) ** 2) - ((y - cy) / (R * 0.16)) ** 2);
        return Math.min(1, 0.16 + 0.22 * r ** 3 + fovea + 0.75 * vessels(x, y) + 0.08 * valueNoise(x * 0.05, y * 0.05, 3));
      },
      over: caption,
    };
  },
  // the number is the seed: another one would draw another continent
  'world-forge'(s, stat) {
    const { figure, caption, x0, x1, y0, y1 } = pair(s, stat, 0.4);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const [rx, ry] = [(x1 - x0) * 0.5, (y1 - y0) * 0.5];
    const seed = Number(stat.value);
    const height = (x: number, y: number) => {
      const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
      return d > 1 ? 0 : fbm(((x - cx) / ry) * 2.6 + 9, ((y - cy) / ry) * 2.6 + 9, seed, 5) * 1.35 - d ** 2.4 * 0.72;
    };
    return {
      accent: figure,
      ink: (x, y) => {
        const e = height(x, y);
        // sea, shallows, shore, land, then the highlands in bands, like a printed map
        if (e < 0.3) return e > 0.22 ? 0.05 : 0;
        if (e < 0.34) return 0.95;
        const band = Math.floor((e - 0.34) / 0.085);
        return [0.12, 0.2, 0.34, 0.52, 0.74][Math.min(4, band)];
      },
      over: caption,
    };
  },
  // the wait for a cached photo against a new one, bars to scale
  ecosort(s, stat) {
    const { w, h, m, p } = s;
    const [fast, lo, hi] = stat.n!;
    const barH = p * 5;
    const y2 = h - m - barH;
    const y1 = y2 - barH - p * 4;
    const room = y1 - m - 48;
    const size = fitDots(stat.value, w - 2 * m, room, p);
    const up = extent(stat.value).up * size;
    const base = h - m - Math.round((h - 2 * m - (room + up) / 2) / p) * p;
    const span = w - 2 * m;
    const t = cover(s, (g) => word(g, stat.value, m, base, size));
    return {
      accent: press(t, base - up, base),
      ink: (x, y) => {
        if (y < y1 || y > y1 + barH || x < m) return 0;
        const sec = ((x - m) / span) * hi;
        return sec < lo ? 0.3 : sec < hi ? 0.1 : 0;
      },
      over: (g, ink) => {
        g.fillStyle = ink.accent;
        g.fillRect(m, y2, (fast / hi) * span, barH);
        label(g, `${stat.versus!.value} ${stat.versus!.label}`, m, y1 - 10, ink.fg2);
        label(g, `${stat.value} ${stat.label}`, m + (fast / hi) * span + 10, y2 + barH / 2 + 4, ink.fg);
      },
    };
  },
  // one ledger line per finding, every one closed
  'purchase-tracker'(s, stat) {
    const { w, h, m, p } = s;
    const n = stat.n![0];
    const size = fitDots(stat.value, (w - 2 * m) * 0.62, h - 2 * m, p);
    const base = h - m;
    const x0 = m + extent(stat.value).width * size + m * 1.5;
    const t = cover(s, (g) => word(g, stat.value, m, base, size));
    const step = (h - 2 * m) / n;
    const box = Math.min(14, Math.floor(step - 5));
    return {
      accent: press(t, base - extent(stat.value).up * size, base),
      over: (g, ink) => {
        for (let i = 0; i < n; i++) {
          const y = Math.round(m + i * step + (step - box) / 2);
          g.fillStyle = ink.fg3;
          for (let x = x0; x < w - m - box - 10; x += p) g.fillRect(Math.round(x), y + Math.floor(box / 2) - 1, 2, 2);
          g.fillStyle = ink.fg;
          g.fillRect(w - m - box, y, box, box);
          g.strokeStyle = ink.bg;
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(w - m - box * 0.76, y + box * 0.52);
          g.lineTo(w - m - box * 0.56, y + box * 0.72);
          g.lineTo(w - m - box * 0.24, y + box * 0.3);
          g.stroke();
        }
      },
    };
  },
  // the figure, drawn with exactly that many squares
  'dsa-tracker'(s, stat) {
    const { w, h, m } = s;
    const n = stat.n![0];
    const room = h - 2 * m - 30;
    const size = fit(stat.value, w - 2 * m, room);
    const up = extent(stat.value).up * size;
    const base = m + up + (room - up) / 2;
    let lo = 3;
    let hi = 40;
    let tiles: [number, number, number][] = [];
    let p = lo;
    for (let i = 0; i < 18; i++) {
      const q = (lo + hi) / 2;
      const t = cover({ w, h, m, p: q, ox: 0, oy: 0 }, (g) => word(g, stat.value, m, base, size));
      const got: typeof tiles = [];
      for (let y = q / 2; y < h; y += q) for (let x = q / 2; x < w; x += q) if (t(x, y) > 0.4) got.push([x, y, t(x, y)]);
      if (got.length >= n) {
        lo = q;
        p = q;
        tiles = got;
      } else hi = q;
    }
    // the few left over are the faintest edge tiles
    tiles = tiles.sort((a, b) => b[2] - a[2]).slice(0, n);
    const z = Math.round(p * 0.74);
    return {
      over: (g, ink) => {
        g.fillStyle = ink.accent;
        for (const [x, y] of tiles) g.fillRect(Math.round(x - z / 2), Math.round(y - z / 2), z, z);
        label(g, stat.label, m, h - m, ink.fg2);
      },
    };
  },
  // a podium seen from the front, the place taken cut out of its own step
  'gladiator-arena'(s, stat) {
    const { w, h, m, p } = s;
    const foot = h - m;
    const tall = h - 2 * m;
    const span = w - 2 * m;
    const x2 = m + Math.round((span * 0.23) / p) * p;
    const x3 = x2 + Math.round((span * 0.23) / p) * p;
    const top3 = foot - Math.round((tall * 0.6) / p) * p;
    const size = fit(stat.value, w - m - x3 - 48, foot - top3 - 48);
    const up = extent(stat.value).up * size;
    return {
      accent: (x, y) => (x > x3 && x < w - m && y > top3 && y < foot ? 1 - 0.6 * smoothstep(top3 + (foot - top3) * 0.3, foot, y) : 0),
      ink: (x, y) => {
        if (x < m || x > x3 || y > foot) return 0;
        const top = x < x2 ? foot - tall * 0.78 : m;
        return y < top ? 0 : (x < x2 ? 0.1 : 0.2) + 0.1 * smoothstep(top + tall * 0.7, top, y);
      },
      over: (g, ink) => {
        g.fillStyle = ink.bg;
        word(g, stat.value, x3 + 24, (foot + top3 + up) / 2, size);
        label(g, stat.label, x3 + 12, top3 - 12, ink.fg);
      },
    };
  },
  // a voice on the left, set type on the right
  noteflow(s, stat) {
    const { w, h, m, p } = s;
    const narrow = w < 480;
    const words = [stat.value, stat.versus!.value];
    const [into, out] = stat.label.split(', ');
    const span = w - 2 * m;
    const colW = narrow ? span * 0.46 : span * 0.44;
    const size = fit(words[0], colW, h);
    const up = extent(words[1]).up * size;
    const x1 = w - m - colW;
    const foot = h - m;
    const mid = m + (foot - 24 - m) / 2;
    const x2 = m + Math.floor((x1 - m * 2 - m) / p) * p;
    const reach = mid - m;
    const bar = p * (narrow ? 2 : 3);
    const bars = Math.floor((x2 - m) / bar);
    return {
      ink: (x, y) => {
        const b = Math.floor((x - m) / bar);
        if (b < 0 || b >= bars || x - m - b * bar > bar - p) return 0;
        const u = b / (bars - 1);
        const env = 0.3 + 0.7 * Math.abs(Math.sin(u * 7.6 + 0.5)) * (0.6 + 0.4 * valueNoise(b * 0.5, 2, 4));
        const a = reach * env * (0.45 + 0.55 * hash2(b, 5, 6)) * (0.25 + 0.75 * Math.sin(Math.PI * Math.min(1, u * 1.02)));
        const d = Math.abs(y - mid);
        return d < Math.max(p, a) ? 0.98 - 0.8 * smoothstep(0, reach, d) : 0;
      },
      over: (g, ink) => {
        g.fillStyle = ink.accent;
        const gap = size * 0.26;
        word(g, words[0], x1, mid - gap / 2, size);
        word(g, words[1], x1, mid + gap / 2 + up, size);
        label(g, into, m, foot, ink.fg2);
        label(g, out, x1, foot, ink.fg2);
      },
    };
  },
};

export function StatStill({ build, active, still }: { build: Build; active: boolean; still: boolean }) {
  const stat = build.stat!;
  const k = useRef(still ? 1 : 0);
  const plate = useRef<{ stamp: string; of: Plate } | null>(null);

  const { box, cv, paint } = useStageCanvas((g, w, h, ink, stamp) => {
    const p = w < 480 ? 4 : 5;
    const m = w < 480 ? 20 : 24;
    const ox = (m % p) - p;
    const oy = ((h - m) % p) - p;
    if (plate.current?.stamp !== stamp) plate.current = { stamp, of: plates[build.id]({ w, h, p, m, ox, oy }, stat) };
    const { accent, ink: dark, over } = plate.current.of;
    const q = k.current;
    if (q <= 0) return;
    // a print head crossing the sheet: tiles fill left to right, slightly out of step
    const shown = (x: number, y: number) => (q >= 1 ? 1 : smoothstep(0, 0.28, q * 1.28 - 0.72 * (x / w) - 0.28 * hash2(x, y, 3)));
    const print = (color: string, tone: Tone) => {
      g.save();
      g.translate(ox, oy);
      g.fillStyle = color;
      halftone(g, 0, 0, w - ox, h - oy, p, (x, y) => {
        const t = tone(x + ox, y + oy);
        return t && t * shown(x, y);
      });
      g.restore();
    };
    if (dark) print(ink.fg, dark);
    if (accent) print(ink.accent, accent);
    if (over) {
      g.save();
      g.beginPath();
      g.rect(0, 0, w * smoothstep(0, 1, q), h);
      g.clip();
      over(g, ink);
      g.restore();
    }
  });

  useEffect(() => {
    if (!active || k.current >= 1) return;
    const off = motion.register(
      (_f, dt) => {
        k.current = Math.min(1, k.current + Math.min(dt, 0.05) / RESOLVE);
        paint();
        if (k.current >= 1) off();
      },
      { label: 'still-resolve' },
    );
    return off;
  }, [active, paint]);

  // the figure is set in the site's own face: print again if it arrives after the canvas did
  useEffect(() => {
    let live = true;
    void document.fonts.load(`500 200px ${SANS}`, stat.value).then(() => {
      if (!live) return;
      plate.current = null;
      paint();
    });
    return () => {
      live = false;
    };
  }, [paint, stat.value]);

  const said = !stat.versus
    ? `${stat.value}: ${stat.label}`
    : stat.n
      ? `${stat.versus.label} ${stat.versus.value}, ${stat.label} ${stat.value}`
      : `${stat.label}: ${stat.value} or ${stat.versus.value}`;
  return (
    <div className="world world--still" ref={box}>
      <canvas ref={cv} role="img" aria-label={said} />
    </div>
  );
}

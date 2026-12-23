import { useCallback, useEffect, useRef, useState } from 'react';
import { waterCount, type Flood } from '../../simulations/floodEngine';
import { fbm, hash2, smoothstep } from '../../lib/rng';
import { motion } from '../../motion/MotionEngine';
import { useSimulationClock } from '../../hooks/useSimulationClock';
import { COLS, DAM, FOCUS, FULL, HOUSES, ROWS, START, STORM, blockedHeight, createValley, ground, stepValley, waterline } from './floodScene';
import { halftone, newLayer, stampLayer, useStageCanvas, type Ctx, type Ink, type LiveProps } from './pixels';

const HZ = 20;
const RAIN = 2; // drops per tick
const HOLD = 64; // ticks the flood stands before the gate opens
const BRIM = 640; // a person may rain past the script, up to here
const STREAKS = 54;

const basin = (x: number) => (x < DAM.x ? 0 : x < DAM.x + DAM.w ? 1 : 2);
const DRY = Float32Array.from({ length: COLS }, (_, x) => blockedHeight(x));

/** `ticks` of storm before anyone looks, so the first frame already holds a pool */
function prerun(flood: boolean): Flood {
  const f = createValley();
  if (!flood) {
    for (let i = 0; i < 14; i++) stepValley(f, RAIN, false);
    return f;
  }
  while (waterCount(f) < FULL) stepValley(f, RAIN, false);
  for (let i = 0; i < 40; i++) stepValley(f, 0, false);
  return f;
}

/** model columns → css pixels: covers the picture, centred on the dam when the sides must be cut */
function frame(w: number, h: number) {
  const c = Math.max(w / COLS, h / ROWS);
  const x0 = Math.min(0, Math.max(w - COLS * c, w / 2 - FOCUS * c));
  return { c, x0, px: (x: number) => x0 + x * c, py: (up: number) => h - up * c };
}

const far = (x: number) => 21 + (fbm(x * 0.09, 4.2, 9, 4) - 0.5) * 17;
const near = (x: number) => 14 + (fbm(x * 0.13, 8.8, 21, 4) - 0.5) * 15;

/** everything that never changes: two far ridges and the ground, lit from the upper right */
function drawLand(g: Ctx, w: number, h: number, ink: Ink) {
  const { c, x0 } = frame(w, h);
  const p = w < 480 ? 4 : 5;
  g.fillStyle = ink.fg;
  halftone(g, 0, 0, w, h, p, (x, y) => {
    const cx = (x - x0) / c;
    const up = (h - y) / c;
    const d = ground(cx) - up;
    if (d >= 0) {
      const slope = ground(cx + 0.8) - ground(cx - 0.8);
      const lit = 0.52 - slope * 0.05 + (fbm(cx * 0.5, up * 0.5, 3, 3) - 0.5) * 0.5;
      return d < 0.75 ? 0.95 : Math.max(0.16, lit * (1 - smoothstep(0, 15, d) * 0.45));
    }
    if (up < near(cx)) return 0.075 + smoothstep(6, 0, near(cx) - up) * 0.05;
    if (up < far(cx)) return 0.03;
    return 0;
  });
}

function drawWater(g: Ctx, w: number, h: number, ink: Ink, s: Float32Array, t: number) {
  const { c, x0 } = frame(w, h);
  const p = w < 480 ? 4 : 5;
  g.fillStyle = ink.accent;
  let top = 0;
  for (let x = 0; x < COLS; x++) if (s[x] > DRY[x]) top = Math.max(top, s[x]);
  halftone(g, 0, h - (top + 1) * c, w, h, p, (x, y) => {
    const cx = (x - x0) / c;
    const up = (h - y) / c;
    const col = Math.max(0, Math.min(COLS - 1, Math.floor(cx)));
    if (up < ground(cx) || (up < DRY[col] && basin(col) !== 0)) return 0;
    const q = Math.max(0, Math.min(COLS - 1, Math.round(cx - 0.5) + (cx - 0.5 - Math.round(cx - 0.5) >= 0 ? 1 : -1)));
    const same = basin(q) === basin(col);
    const f = Math.abs(cx - 0.5 - col);
    const level = (same ? s[col] * (1 - f) + s[q] * f : s[col]) + Math.sin(cx * 0.8 + t * 2.2) * 0.14;
    const d = level - up;
    if (d < 0 || s[col] <= DRY[col] + 0.05) return 0;
    return d < 0.6 ? 1 : 0.42 + 0.58 * smoothstep(0.4, 9, d);
  });
}

function drawStorm(g: Ctx, w: number, h: number, ink: Ink, s: Float32Array, t: number, rain: number) {
  const { c, x0, px, py } = frame(w, h);
  const p = w < 480 ? 4 : 5;
  const base = ROWS - STORM.y;
  g.fillStyle = ink.fg;
  halftone(g, px(STORM.x0 - 6), 0, px(STORM.x1 + 6), py(base - 2), p, (x, y) => {
    const cx = (x - x0) / c;
    const up = (h - y) / c;
    const mid = (STORM.x0 + STORM.x1) / 2;
    const e = Math.hypot((cx - mid) / 17, (up - (base + 3)) / 4.4);
    const n = fbm(cx * 0.24 + 3, up * 0.42, 31, 4);
    return smoothstep(0.42, 0.95, 1.18 - e * 0.72 + (n - 0.5) * 1.25 - 0.18) * (0.34 + rain * 0.3) * (up < base + 0.4 ? 0.6 : 1);
  });
  if (rain < 0.05) return;
  g.fillStyle = ink.accent;
  const span = STORM.x1 - STORM.x0 - 2;
  for (let i = 0; i < STREAKS; i++) {
    if (hash2(i, 9, 2) > rain) continue;
    const x = STORM.x0 + 1 + hash2(i, 1, 2) * span;
    const col = Math.floor(x);
    const floor = Math.max(s[col], ground(x));
    const fall = base - floor;
    const at = (hash2(i, 2, 2) * 40 + t * (30 + hash2(i, 3, 2) * 10)) % (fall + 2);
    const up = base - at;
    const len = Math.min(1.7, up - floor);
    if (len <= 0) continue;
    g.fillRect(Math.round(px(x)), Math.round(py(up)), 2, Math.round(len * c));
  }
}

/** dam and village: solid, in front of the water that stands behind and around them */
function drawBuilt(g: Ctx, w: number, h: number, ink: Ink, s: Float32Array, t: number) {
  const { c, px, py } = frame(w, h);
  const box = (x: number, up: number, bw: number, bh: number) => g.fillRect(Math.round(px(x)), Math.round(py(up + bh)), Math.round(px(x + bw)) - Math.round(px(x)), Math.round(py(up)) - Math.round(py(up + bh)));
  g.fillStyle = ink.fg;
  box(DAM.x - 0.4, 0, DAM.w + 0.4, DAM.h);
  box(DAM.x + DAM.w - 0.1, 0, 0.8, DAM.h * 0.62);
  box(DAM.x + DAM.w - 0.1, 0, 1.6, DAM.h * 0.36);
  // the spill: a sheet over the crest and down the face, while the reservoir stands above it
  const over = s[DAM.x - 2] - DAM.h;
  if (over > 0.25) {
    g.fillStyle = ink.accent;
    const depth = Math.min(1.2, over);
    box(DAM.x - 0.4, DAM.h, DAM.w + 1.1, depth);
    const foot = Math.max(s[DAM.x + DAM.w + 1], ground(48));
    const wide = Math.max(3, Math.round(c * 0.8));
    for (let k = 0; k < 40; k++) {
      const up = DAM.h + depth - (((k / 40) * 16 + t * 14) % 16);
      if (up < foot) continue;
      box(DAM.x + DAM.w + 0.15 + (k % 2) * 0.35, up - 0.5, wide / c / 2, 0.62);
    }
  }
  for (const b of HOUSES) {
    const base = Math.round(ground(b.x + 0.5));
    g.fillStyle = ink.fg;
    box(b.x, base - 0.5, b.w, b.h + 0.5);
    // a stepped roof, one tile proud of the wall
    for (let r = 0; r * 0.5 < b.w / 2 + 0.5; r++) box(b.x - 0.5 + r * 0.5, base + b.h + r * 0.5, b.w + 1 - r, 0.5);
    g.fillStyle = ink.bg;
    for (let up = base + b.h - 1.6; up > base + 0.6; up -= 2) for (let k = 0; k < b.w - 1; k += 1.5) box(b.x + 0.7 + k, up, 0.8, 0.8);
  }
}

export function FloodModule({ active, still, honesty }: LiveProps) {
  const [sim] = useState(() => prerun(still));
  const mode = useRef({ auto: true, rain: !still, drain: false, hold: 0, t: 0, storm: still ? 0 : 1 });
  const [ui, setUi] = useState({ rain: !still, drain: false });
  const [busy, setBusy] = useState(false); // a person asked for water while automatic motion is off
  const raw = useRef(new Float32Array(COLS));
  const shown = useRef<Float32Array | null>(null);
  const land = useRef(newLayer());

  /** where the surface is drawn: the model's columns, evened out within each basin */
  const settle = useCallback(
    (k: number) => {
      waterline(sim, raw.current);
      const first = !shown.current;
      const s = (shown.current ??= Float32Array.from(DRY));
      for (let x = 0; x < COLS; x++) {
        let sum = 0;
        let n = 0;
        for (let q = Math.max(0, x - 5); q <= Math.min(COLS - 1, x + 5); q++) {
          if (basin(q) !== basin(x) || raw.current[q] <= DRY[q]) continue;
          sum += raw.current[q];
          n++;
        }
        s[x] += ((n ? sum / n : DRY[x]) - s[x]) * (first ? 1 : k);
      }
    },
    [sim],
  );

  const { box, cv, paint } = useStageCanvas((g, w, h, ink, stamp) => {
    if (!shown.current) settle(1);
    const s = shown.current!;
    const { t, storm } = mode.current;
    stampLayer(g, land.current, stamp, w, h, (l) => drawLand(l, w, h, ink));
    drawWater(g, w, h, ink, s, t);
    drawStorm(g, w, h, ink, s, t, storm);
    drawBuilt(g, w, h, ink, s, t);
  });

  const press = (rain: boolean, drain: boolean) => {
    const m = mode.current;
    if (m.rain === rain && m.drain === drain) return;
    m.rain = rain;
    m.drain = drain;
    setUi({ rain, drain });
  };

  const running = active && (!still || busy);
  useSimulationClock(
    () => {
      const m = mode.current;
      const n = waterCount(sim);
      if (m.auto) {
        if (m.rain && n >= FULL) {
          press(false, false);
          m.hold = HOLD;
        } else if (!m.rain && !m.drain && --m.hold <= 0) press(false, true);
        else if (m.drain && n <= START) press(true, false);
      } else {
        if (m.rain && n >= BRIM) press(false, false);
        if (m.drain && n === 0) press(false, false);
        if (still && !m.rain && !m.drain && --m.hold <= 0) setBusy(false);
      }
      stepValley(sim, m.rain ? RAIN : 0, m.drain);
    },
    HZ,
    running,
  );
  useEffect(() => {
    if (!running) return;
    return motion.register(
      (_f, dt) => {
        const m = mode.current;
        const d = Math.min(dt, 0.1);
        m.t += d;
        m.storm += ((m.rain ? 1 : 0) - m.storm) * (1 - Math.exp(-d * 5));
        settle(1 - Math.exp(-d * 7));
        paint();
      },
      { hz: 30, label: 'flood-draw' },
    );
  }, [running, paint, settle]);

  const act = (rain: boolean, drain: boolean) => {
    mode.current.auto = false;
    mode.current.hold = HOLD;
    press(rain, drain);
    setBusy(true);
  };

  return (
    <>
      <div className="world world--cover" ref={box}>
        <canvas ref={cv} role="img" aria-label="Side view of a valley: rain fills the reservoir, spills over the dam and floods the village below it." />
      </div>
      <div className="strip">
        <button type="button" className="sbtn" aria-pressed={ui.rain} onClick={() => act(!ui.rain, false)}>Rain</button>
        <button type="button" className="sbtn" aria-pressed={ui.drain} onClick={() => act(false, !ui.drain)}>Drain</button>
        <p className="strip__honest">{honesty}</p>
      </div>
    </>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { COLS, ROWS, RAMP, idx, type Cell } from '../simulations/retinalField';
import type { Analysis } from '../simulations/anomalyDetection';
import { stageSpeed, type Run } from '../simulations/scanRun';
import { glyphFor, wavefront, type GTone } from './scanView';
import { hash2 } from '../lib/rng';
import { cssVar, useTheme } from '../hooks/useTheme';
import { motion } from '../motion/MotionEngine';

interface Props {
  analysis: Analysis;
  runRef: MutableRefObject<Run>;
  showResid: boolean;
  inspect: Cell | null;
  onInspect: (c: Cell | null) => void;
  /** bumped on discrete run changes so a paused canvas still repaints */
  version: number;
}

const PAD = { l: 34, t: 24, r: 10, b: 24 };
const pad2 = (n: number) => String(n).padStart(2, '0');
const FONT = '"Geist Mono Variable", ui-monospace, monospace';
const f2 = (n: number) => n.toFixed(2);

/**
 * 32 × 14 character matrix on a canvas, painted from the run state at 20 Hz by the shared scheduler
 * (no React render per frame). Ahead of the sampling wavefront the cells are dim observation, in the
 * wavefront they are substituted and amplified, behind it they are resolved. Pointer, touch and keyboard
 * all drive the same inspected cell.
 */
export function ScanCanvas({ analysis, runRef, showResid, inspect, onInspect, version }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0, dpr: 1 });
  const [theme] = useTheme();
  const live = useRef({ analysis, showResid, inspect });
  live.current = { analysis, showResid, inspect };
  const colors = useRef<Record<string, string> | null>(null);

  // events worth a pulse: the cells that end up marked, in sweep order
  const marks = useMemo(() => analysis.patch.anomalies.map((c) => ({ ...c, hit: analysis.detectMask[idx(c.x, c.y)] === 1 })), [analysis]);
  // cells the idle reticle inspects, strongest residual first
  const peaks = useMemo(() => {
    const cells = Array.from({ length: COLS * ROWS }, (_, i) => i).sort((p, q) => analysis.residual[q] - analysis.residual[p]).slice(0, 6);
    return cells.map((i) => ({ x: i % COLS, y: (i / COLS) | 0 }));
  }, [analysis]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const cell = (w - PAD.l - PAD.r) / COLS;
      const h = Math.round(PAD.t + PAD.b + ROWS * cell * 1.32);
      setSize({ w, h, dpr: Math.min(window.devicePixelRatio || 1, 2) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const draw = useCallback(
    (tSec: number) => {
      const c = cv.current;
      const host = wrap.current;
      if (!c || !host || size.w === 0) return;
      const { analysis: a, showResid: resid, inspect: sel } = live.current;
      const r = runRef.current;
      if (c.width !== Math.round(size.w * size.dpr) || c.height !== Math.round(size.h * size.dpr)) {
        c.width = Math.round(size.w * size.dpr);
        c.height = Math.round(size.h * size.dpr);
      }
      const g = c.getContext('2d')!;
      g.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      g.clearRect(0, 0, size.w, size.h);
      colors.current ??= {
        fg: cssVar('--fg', host),
        fg2: cssVar('--fg-2', host),
        fg3: cssVar('--fg-3', host),
        rule: cssVar('--rule', host),
        lime: cssVar('--lime', host),
        ok: cssVar('--ok', host),
        review: cssVar('--review', host),
        fail: cssVar('--fail', host),
      };
      const k = colors.current;
      const toneColor: Record<GTone, string> = { base: k.fg, dim: k.fg2, proc: k.review, resid: k.lime, ok: k.ok, bad: k.fail };

      const cw = (size.w - PAD.l - PAD.r) / COLS;
      const ch = (size.h - PAD.t - PAD.b) / ROWS;
      const fs = Math.max(10, Math.min(cw * 0.92, ch * 0.62));
      const col = Math.min(r.col, COLS);
      const sweeping = !r.done && col < COLS && !r.paused;
      const charTick = Math.floor(r.tick / 2);
      const idleT = r.done ? tSec : 0;
      g.textAlign = 'center';
      g.textBaseline = 'middle';

      // grid hairlines
      g.strokeStyle = k.rule;
      g.lineWidth = 1;
      g.globalAlpha = 0.6;
      g.beginPath();
      for (let x = 0; x <= COLS; x++) {
        const px = Math.round(PAD.l + x * cw) + 0.5;
        g.moveTo(px, PAD.t);
        g.lineTo(px, PAD.t + ROWS * ch);
      }
      for (let y = 0; y <= ROWS; y++) {
        const py = Math.round(PAD.t + y * ch) + 0.5;
        g.moveTo(PAD.l, py);
        g.lineTo(PAD.l + COLS * cw, py);
      }
      g.stroke();
      g.globalAlpha = 1;

      // wavefront bed: local intensity falloff over ~3 columns, not a laser line
      if (col < COLS && !resid && (r.stage < 3 || r.mode === 'netrad' || r.stage === 5) && stageSpeed(r) < COLS) {
        for (let x = Math.max(0, Math.floor(col) - 1); x < Math.min(COLS, Math.floor(col) + 4); x++) {
          const w = wavefront(x, col);
          if (w <= 0) continue;
          g.fillStyle = k.review;
          g.globalAlpha = 0.16 * w;
          g.fillRect(PAD.l + x * cw, PAD.t, cw, ROWS * ch);
        }
        g.globalAlpha = 1;
      }
      // idle band: a slow local re-scan, clearly dimmer than a run
      let idleCol = -9;
      if (r.done) {
        idleCol = ((idleT * 4) % (COLS + 10)) - 3;
        for (let x = Math.max(0, Math.floor(idleCol) - 1); x < Math.min(COLS, Math.floor(idleCol) + 4); x++) {
          const w = wavefront(x, idleCol);
          if (w <= 0) continue;
          g.fillStyle = k.lime;
          g.globalAlpha = 0.07 * w;
          g.fillRect(PAD.l + x * cw, PAD.t, cw, ROWS * ch);
        }
        g.globalAlpha = 1;
      }

      // axes
      g.font = `500 ${Math.max(9, Math.min(11, cw * 0.4))}px ${FONT}`;
      const fx = Math.floor(col);
      for (let x = 0; x < COLS; x++) {
        const lit = sweeping && x === fx;
        if (x % 5 !== 0 && !lit && !(sel && sel.x === x)) continue;
        g.fillStyle = lit ? k.review : sel && sel.x === x ? k.lime : k.fg3;
        g.fillText(pad2(x), PAD.l + (x + 0.5) * cw, PAD.t - 11);
      }
      const sampleRow = sweeping ? (r.tick * 5) % ROWS : -1;
      for (let y = 0; y < ROWS; y++) {
        g.fillStyle = y === sampleRow ? k.review : sel && sel.y === y ? k.lime : k.fg3;
        g.fillText(pad2(y), PAD.l - 14, PAD.t + (y + 0.5) * ch);
      }

      // cells
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const gl = { ...glyphFor(a, r.mode, r.stage, col, resid, x, y) };
          const cx = PAD.l + (x + 0.5) * cw;
          const cy = PAD.t + (y + 0.5) * ch;
          const i = idx(x, y);
          // character substitution inside the wavefront (run) or the idle band (monitoring)
          const wRun = sweeping && !resid ? wavefront(x, col) : 0;
          const wIdle = r.done && !resid && !a.detectMask[i] && !a.patch.anomalyMask[i] ? wavefront(x, idleCol) : 0;
          const w = Math.max(wRun, wIdle * 0.8);
          const ri = RAMP.indexOf(gl.ch as (typeof RAMP)[number]);
          if (w > 0.12 && ri >= 0) {
            const flip = hash2(x, y, charTick * 7 + a.patch.seed);
            const hot = flip < 0.25 + 0.5 * w;
            if (hot) {
              const dir = hash2(x, y, charTick * 13 + 5) < 0.5 ? -1 : 1;
              gl.ch = RAMP[Math.max(0, Math.min(RAMP.length - 1, ri + dir))];
            }
            if (wRun > 0.45) gl.tone = 'proc';
            gl.a = Math.max(gl.a, 0.6 + 0.4 * w);
          }
          g.fillStyle = toneColor[gl.tone];
          if (gl.ch === '░' || gl.ch === '▒' || gl.ch === '█') {
            // residual blocks are drawn, not typeset, so every font renders them at the same size
            g.globalAlpha = gl.a * (gl.ch === '░' ? 0.34 : gl.ch === '▒' ? 0.68 : 1);
            g.fillRect(cx - cw * 0.27, cy - ch * 0.27, cw * 0.54, ch * 0.54);
          } else {
            g.globalAlpha = gl.a;
            g.font = `${gl.ch === '◆' || wRun > 0.45 ? 600 : 400} ${gl.ch === '◆' ? fs * 1.05 : fs}px ${FONT}`;
            g.fillText(gl.ch, cx, cy + fs * 0.04);
          }
          g.globalAlpha = 1;
          if (gl.bracket === 'ok') {
            g.font = `400 ${fs * 0.9}px ${FONT}`;
            g.fillStyle = k.ok;
            g.fillText('├', cx - cw * 0.36, cy);
            g.fillText('┤', cx + cw * 0.36, cy);
          }
          if (gl.box === 'bad') {
            g.strokeStyle = k.fail;
            g.lineWidth = 1.5;
            g.strokeRect(PAD.l + x * cw + 2.5, PAD.t + y * ch + 2.5, cw - 5, ch - 5);
          }
        }
      }

      // acquisition pulses: one anomaly at a time, in step with the counter and the log
      const lockStage = r.stage === 5 && (r.mode === 'netrad' || r.mode === 'baseline') && !resid;
      if (lockStage) {
        const spd = stageSpeed(r);
        for (const m of marks) {
          const age = (col - (m.x + 1)) / spd; // ticks since the wavefront passed this cell
          if (age < 0 || age > 26) continue;
          const step = Math.min(3, Math.floor(age / 6));
          const col2 = r.mode === 'netrad' ? (m.hit ? k.ok : k.review) : k.fail;
          const px = PAD.l + m.x * cw;
          const py = PAD.t + m.y * ch;
          g.strokeStyle = col2;
          g.lineWidth = 1.5;
          g.globalAlpha = 1 - step * 0.24;
          const e = (step + 1) * Math.min(cw, ch) * 0.2;
          g.strokeRect(px - e + 0.5, py - e + 0.5, cw + 2 * e - 1, ch + 2 * e - 1);
          g.globalAlpha = 1;
          // targeting corners that close in
          const kk = Math.min(cw, ch) * 0.3;
          const o = Math.max(0, 3 - step) * 3;
          g.lineWidth = 1.5;
          g.beginPath();
          for (const [sx, sy] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
            const X = px + sx * cw + (sx ? o : -o);
            const Y = py + sy * ch + (sy ? o : -o);
            g.moveTo(X, Y + (sy ? -kk : kk));
            g.lineTo(X, Y);
            g.lineTo(X + (sx ? -kk : kk), Y);
          }
          g.stroke();
          if (step >= 3 && m.hit && r.mode === 'netrad') {
            g.beginPath();
            g.moveTo(px + cw / 2, py - 2);
            g.lineTo(px + cw / 2, py + ch + 2);
            g.moveTo(px - 2, py + ch / 2);
            g.lineTo(px + cw + 2, py + ch / 2);
            g.stroke();
          }
        }
      }

      // sampling marker + live readout
      let status = r.paused && !r.done ? 'PAUSED' : r.done ? 'MONITORING' : r.gap > 0 ? 'HANDOVER' : 'SAMPLING';
      let sx = fx;
      let sy = sampleRow;
      if (r.done) {
        const pk = peaks[Math.floor(tSec / 1.6) % peaks.length];
        sx = pk.x;
        sy = pk.y;
        // inspection reticle on the cell being re-checked
        const px = PAD.l + sx * cw;
        const py = PAD.t + sy * ch;
        const kk = Math.min(cw, ch) * 0.28;
        g.strokeStyle = k.lime;
        g.lineWidth = 1.25;
        g.globalAlpha = 0.5 + 0.5 * (Math.floor(tSec * 3) % 2);
        g.beginPath();
        for (const [ax, ay] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
          const X = px + ax * cw + (ax ? 2 : -2);
          const Y = py + ay * ch + (ay ? 2 : -2);
          g.moveTo(X, Y + (ay ? -kk : kk));
          g.lineTo(X, Y);
          g.lineTo(X + (ax ? -kk : kk), Y);
        }
        g.stroke();
        g.globalAlpha = 1;
      } else if (sweeping && sx >= 0 && sx < COLS && sampleRow >= 0) {
        g.strokeStyle = k.review;
        g.lineWidth = 1.25;
        g.strokeRect(PAD.l + sx * cw + 1.5, PAD.t + sy * ch + 1.5, cw - 3, ch - 3);
      }
      if (sx >= 0 && sx < COLS && sy >= 0 && sy < ROWS) {
        const i = idx(sx, sy);
        g.font = `500 10px ${FONT}`;
        g.textAlign = 'left';
        g.fillStyle = r.done ? k.lime : k.review;
        g.fillText(`${r.done ? '◇' : '▶'} ${status}  x ${pad2(sx)} · y ${pad2(sy)}  obs ${f2(a.patch.observed[i])}  recon ${f2(a.recon[i])}  res ${f2(a.residual[i])}`, PAD.l, size.h - PAD.b / 2 + 2);
        g.textAlign = 'center';
      } else {
        g.font = `500 10px ${FONT}`;
        g.textAlign = 'left';
        g.fillStyle = k.fg2;
        g.fillText(`${status === 'SAMPLING' ? '▶' : '·'} ${status}`, PAD.l, size.h - PAD.b / 2 + 2);
        g.textAlign = 'center';
      }
      status = '';

      if (sel) {
        g.strokeStyle = k.lime;
        g.lineWidth = 1.5;
        g.strokeRect(PAD.l + sel.x * cw + 1, PAD.t + sel.y * ch + 1, cw - 2, ch - 2);
      }
    },
    [size, runRef, marks, peaks],
  );

  // prop-driven repaint (hover, residual toggle, discrete run changes, theme)
  useEffect(() => {
    colors.current = null;
    draw(motion.frame.t);
  }, [draw, analysis, showResid, inspect, version, theme]);

  // narrow screens scroll the matrix sideways: follow the sampling wavefront unless the visitor has taken the scroll
  const userScrolled = useRef(-1e9);
  const programmatic = useRef(false);
  useEffect(() => {
    const box = wrap.current?.parentElement;
    if (!box) return;
    const on = () => {
      if (programmatic.current) programmatic.current = false;
      else userScrolled.current = performance.now();
    };
    box.addEventListener('scroll', on, { passive: true });
    return () => box.removeEventListener('scroll', on);
  }, []);

  // time-driven repaint: 20 Hz while the instrument is on screen and something is moving
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    return motion.register(
      (f) => {
        const r = runRef.current;
        const moving = (!r.paused && !r.done) || (r.done && !f.paused && !f.reduced);
        if (moving) draw(f.t);
        const box = el.parentElement;
        if (box && box.scrollWidth > box.clientWidth + 4 && !r.paused && !r.done && f.now - userScrolled.current > 4000 && size.w) {
          const cw = (size.w - PAD.l - PAD.r) / COLS;
          const want = Math.max(0, Math.min(box.scrollWidth - box.clientWidth, PAD.l + (Math.min(r.col, COLS) + 0.5) * cw - box.clientWidth * 0.4));
          const next = box.scrollLeft + (want - box.scrollLeft) * 0.25;
          if (Math.abs(next - box.scrollLeft) > 0.5) {
            programmatic.current = true;
            box.scrollLeft = next;
          }
        }
      },
      { hz: 20, el, margin: 60, label: 'scan-canvas' },
    );
  }, [draw, runRef, size]);

  const cellAt = useCallback((clientX: number, clientY: number): Cell | null => {
    const r = cv.current?.getBoundingClientRect();
    if (!r) return null;
    const cw = (r.width - PAD.l - PAD.r) / COLS;
    const ch = (r.height - PAD.t - PAD.b) / ROWS;
    const x = Math.floor((clientX - r.left - PAD.l) / cw);
    const y = Math.floor((clientY - r.top - PAD.t) / ch);
    return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
  }, []);

  const onKey = (e: React.KeyboardEvent) => {
    const cur = inspect ?? { x: Math.floor(COLS / 2), y: Math.floor(ROWS / 2) };
    const d: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (e.key === 'Escape') {
      onInspect(null);
      return;
    }
    const step = d[e.key];
    if (!step) return;
    e.preventDefault();
    const m = e.shiftKey ? 4 : 1;
    onInspect({ x: Math.max(0, Math.min(COLS - 1, cur.x + step[0] * m)), y: Math.max(0, Math.min(ROWS - 1, cur.y + step[1] * m)) });
  };

  const rr = inspect ? analysis.residual[idx(inspect.x, inspect.y)] : null;

  return (
    <div
      ref={wrap}
      className="scan"
      tabIndex={0}
      role="application"
      aria-label="Simulated retinal patch, 32 columns by 14 rows. Arrow keys move the inspected cell, shift for larger steps, Escape clears."
      onKeyDown={onKey}
      onFocus={() => {
        if (!inspect) onInspect({ x: Math.floor(COLS / 2), y: Math.floor(ROWS / 2) });
      }}
      onPointerMove={(e) => {
        if (e.pointerType === 'touch') return;
        onInspect(cellAt(e.clientX, e.clientY));
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== 'touch') onInspect(null);
      }}
      onPointerDown={(e) => {
        if (e.pointerType === 'touch') onInspect(cellAt(e.clientX, e.clientY));
      }}
    >
      <canvas ref={cv} style={{ width: size.w, height: size.h }} aria-hidden="true" />
      <p className="sr-only" aria-live="polite">
        {inspect && rr !== null ? `Cell x ${inspect.x}, y ${inspect.y}: local residual ${rr.toFixed(2)}, ${analysis.detectMask[idx(inspect.x, inspect.y)] ? 'above threshold, isolated' : 'below threshold, normal'}.` : ''}
      </p>
    </div>
  );
}

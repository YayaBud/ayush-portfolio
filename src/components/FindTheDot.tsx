import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { profile } from '../data/profile';
import { clamp, hash2, lerp, smoothstep } from '../lib/rng';
import { motion, type Frame } from '../motion/MotionEngine';
import { PointerField } from '../motion/PointerField';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { cssVar, useTheme } from '../hooks/useTheme';
import { useSeenOnce } from '../hooks/useViewportActivity';
import { bulge, placeAnomaly, setName, type Cell, type NameGrid, type NameSpec } from '../simulations/findTheDot';
import './FindTheDot.css';

type Phase = 'seek' | 'found' | 'shown';

const NAME = profile.name.toUpperCase();
const HINT_MS = 12000;
const ENTER_MS = 2100;
/** how far above and below the letters the lens still answers, px */
const REACH = 40;

/** one line from 900px up, two below; `cols` is how many dots the width should hold */
const spec = (vw: number): NameSpec =>
  vw >= 900
    ? { lines: [NAME], cols: 226, heights: [56], stroke: 4, gap: 3, lead: 0 }
    : vw >= 560
      ? { lines: NAME.split(' '), cols: 140, heights: [28, 36], stroke: 4, gap: 3, lead: 5 }
      : { lines: NAME.split(' '), cols: 104, heights: [32, 44], stroke: 3, gap: 2, lead: 4 };

/** The picture and the game, drawn on one canvas. It only asks the shared loop for frames while something moves. */
function createBoard(canvas: HTMLCanvasElement, onFind: (seconds: number) => void, onTry: () => void) {
  const g = canvas.getContext('2d')!;
  const base = document.createElement('canvas');
  let W = 0;
  let H = 0;
  let dpr = 1;
  let grid: NameGrid;
  let px = new Float32Array(0);
  let py = new Float32Array(0);
  let pitch = 6;
  let seed = 1;
  let wrong = 0;
  let ink = { bone: '', warm: '', lime: '', ground: '', glass: '', rule: '' };

  const lens = new PointerField();
  let at: { x: number; y: number } | null = null;
  let R = 88;
  let M = 3.2;
  let band = [0, 0]; // the lens lives between these; the canvas has room for its whole rim there
  let locked = false;
  let since = 0; // when the visitor started looking
  let enter = 1; // 0..1, the one entrance
  let lockT = 1; // 0..1, brackets closing
  let wave = -1; // px travelled by the ripple, -1 when there is none
  let miss: { x: number; y: number; t: number } | null = null;
  let off: (() => void) | null = null;
  let skip = false;

  const calm = () => motion.frame.reduced || motion.paused;
  const p = [0, 0, 1, 0]; // scratch: x, y, scale, heat

  /** where cell i is right now, and how big */
  const put = (i: number) => {
    let x = px[i];
    let y = py[i];
    let s = 1;
    let heat = 0;
    if (enter < 1) {
      // every dot falls out of the river's mouth above the middle and finds its own place
      const h = hash2(i, 3, 11);
      const t0 = 0.42 * h + 0.2 * Math.abs(x / W - 0.5);
      const e = clamp((enter - t0) / 0.4);
      if (e <= 0) s = 0;
      else {
        const k = 1 - (1 - e) ** 3;
        const mx = W * (0.5 + (hash2(i, 4, 11) - 0.5) * 0.05);
        const bend = Math.sin(e * 3.1416) * (h - 0.5) * W * 0.09;
        x = lerp(mx, x, smoothstep(0, 1, e)) + bend;
        y = lerp(-20 - 160 * hash2(i, 6, 11), y, k);
        s = lerp(0.8, 1, e);
      }
    } else if (!calm() && !locked) {
      // at rest it breathes: a slow swell crosses the letters
      s += 0.13 * Math.sin(x * 0.0085 + y * 0.012 - motion.frame.t * 1.7);
    }
    if (wave >= 0) {
      const dx = x - px[wrong];
      const dy = y - py[wrong];
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.exp(-(((d - wave) / (pitch * 9)) ** 2)) * (1 - (0.5 * wave) / W);
      x += (dx / d) * k * pitch * 1.6;
      y += (dy / d) * k * pitch * 1.6;
      s *= 1 + 0.25 * k;
      heat = k;
    }
    if (lens.amt > 0) {
      const dx = x - lens.x;
      const dy = y - lens.y;
      const d = Math.hypot(dx, dy);
      if (d < R) {
        const [q, z] = bulge(d, R, 1 + (M - 1) * lens.amt);
        const f = d ? q / d : 1;
        x = lens.x + dx * f;
        y = lens.y + dy * f;
        s *= z;
      }
    }
    p[0] = x;
    p[1] = y;
    p[2] = s;
    p[3] = heat;
  };

  const dot = (c: CanvasRenderingContext2D | Path2D, x: number, y: number, r: number) => {
    c.moveTo(x + r, y);
    c.arc(x, y, r, 0, 6.2832);
  };
  /** the wrong one: square, a touch warmer. Snapped to device pixels at rest so it is as crisp as the round ones. */
  const square = (c: CanvasRenderingContext2D, x: number, y: number, s: number) => {
    const a = s === 1 ? Math.max(1, Math.round(pitch * 0.68 * dpr)) / dpr : pitch * 0.68 * s;
    c.fillStyle = locked ? ink.lime : ink.warm;
    c.fillRect(x - a / 2, y - a / 2, a, a);
  };

  const paintBase = () => {
    base.width = canvas.width;
    base.height = canvas.height;
    const b = base.getContext('2d')!;
    b.setTransform(dpr, 0, 0, dpr, 0, 0);
    b.fillStyle = ink.bone;
    b.beginPath();
    grid.cells.forEach((c, i) => c.on && i !== wrong && dot(b, px[i], py[i], pitch * 0.39));
    b.fill();
    square(b, px[wrong], py[wrong], 1);
  };

  const paint = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const all = wave >= 0 || enter < 1 || !!miss || !calm();
    const r0 = pitch * 0.39;
    if (!all) g.drawImage(base, 0, 0, W, H);
    if (lens.amt > 0) {
      // ground first, then the tint: the resting dots must never show through the glass
      g.beginPath();
      g.arc(lens.x, lens.y, R, 0, 6.2832);
      g.fillStyle = ink.ground;
      g.fill();
      g.globalAlpha = lens.amt;
      g.fillStyle = ink.glass;
      g.fill();
      g.globalAlpha = 1;
    }
    if (all || lens.amt > 0) {
      const bone = new Path2D();
      const lime = new Path2D();
      const ghost = new Path2D();
      const { cells } = grid;
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        const under = lens.amt > 0 && Math.hypot(px[i] - lens.x, py[i] - lens.y) < R;
        if (!c.on) {
          if (!under) continue;
          put(i);
          dot(ghost, p[0], p[1], r0 * p[2] * 0.42);
          continue;
        }
        if ((!all && !under) || i === wrong) continue;
        put(i);
        let r = r0 * p[2];
        if (miss) {
          const k = Math.max(0, 1 - Math.hypot(px[i] - miss.x, py[i] - miss.y) / 46) * (1 - miss.t);
          if (k > 0) {
            if (!motion.frame.reduced) p[0] += Math.sin(miss.t * 34) * 5 * k;
            r *= 1 - 0.55 * k;
          }
        }
        dot(p[3] > 0.42 ? lime : bone, p[0], p[1], r);
      }
      g.fillStyle = ink.bone;
      g.globalAlpha = 0.16 * lens.amt;
      g.fill(ghost);
      g.globalAlpha = 1;
      g.fill(bone);
      g.fillStyle = ink.lime;
      g.fill(lime);
      const near = lens.amt > 0 && Math.hypot(px[wrong] - lens.x, py[wrong] - lens.y) < R;
      if (all || near) {
        put(wrong);
        if (p[2] > 0) square(g, p[0], p[1], locked || lens.amt > 0 ? p[2] : 1);
      }
    }
    if (lens.amt > 0) {
      g.strokeStyle = ink.rule;
      g.globalAlpha = lens.amt;
      g.lineWidth = 1;
      g.beginPath();
      g.arc(lens.x, lens.y, R, 0, 6.2832);
      g.stroke();
      g.globalAlpha = 1;
    }
    if (locked) {
      put(wrong);
      const e = 1 - (1 - lockT) ** 3;
      const a = pitch * 0.34 * p[2] + 7 + (1 - e) * 26;
      const n = Math.max(5, a * 0.42);
      g.strokeStyle = ink.lime;
      g.lineWidth = 2;
      g.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        g.moveTo(p[0] + sx * (a - n), p[1] + sy * a);
        g.lineTo(p[0] + sx * a, p[1] + sy * a);
        g.lineTo(p[0] + sx * a, p[1] + sy * (a - n));
      }
      g.stroke();
    }
  };

  const frame = (f: Frame) => {
    if (!f.reduced) lens.update(f.dt, at);
    else if (at) Object.assign(lens, at, { amt: 1 });
    else lens.amt = 0;
    if (enter < 1) enter = calm() ? 1 : Math.min(1, enter + (f.dt * 1000) / ENTER_MS);
    if (lockT < 1) lockT = f.reduced ? 1 : Math.min(1, lockT + f.dt / 0.32);
    if (wave >= 0) {
      wave += f.dt * Math.max(620, W * 0.72);
      if (calm() || wave > Math.max(px[wrong], W - px[wrong]) + pitch * 24) wave = -1;
    }
    if (miss) {
      miss.t += f.dt / 0.42;
      if (miss.t >= 1) miss = null;
    }
    const steady = at ? lens.amt > 0.995 && Math.hypot(lens.x - at.x, lens.y - at.y) < 0.15 : lens.amt === 0;
    if (steady && at) Object.assign(lens, at, { amt: 1 });
    // resting, it only breathes: every other frame is enough
    skip = !skip && enter >= 1 && lockT >= 1 && wave < 0 && !miss && lens.amt === 0;
    if (!skip) paint();
    if (calm() && steady && enter >= 1 && lockT >= 1 && wave < 0 && !miss) {
      off?.();
      off = null;
    }
  };
  const run = () => {
    off ??= motion.register(frame, { label: 'find-the-dot', el: canvas, margin: 0 });
  };

  const inks = () => {
    const v = (n: string) => cssVar(n, canvas);
    ink = { bone: v('--fg'), warm: `color-mix(in oklab, ${v('--fg')}, ${v('--review')} 34%)`, lime: v('--lime'), ground: v('--bg'), glass: v('--bg-2'), rule: v('--fg-3') };
  };

  const layout = () => {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    if (!W || !H) return;
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const s = spec(window.innerWidth);
    const gut = parseFloat(getComputedStyle(canvas.previousElementSibling!).paddingLeft); // the page margin, from the line above
    const avail = Math.round((W - gut * 2) * dpr);
    // the pitch is a whole number of device pixels, so every dot is drawn exactly alike and only the wrong one differs
    const step = Math.max(2, Math.round(avail / s.cols));
    const cols = Math.floor(avail / step);
    const spare = avail - cols * step;
    pitch = step / dpr;
    grid = setName({ ...s, cols });
    const top = Math.round(((H - grid.rows * pitch) / 2) * dpr);
    const left = Math.round(gut * dpr);
    px = new Float32Array(grid.cells.length);
    py = new Float32Array(grid.cells.length);
    grid.cells.forEach((c, i) => {
      const n = grid.letters[c.y > s.heights[0] ? 1 : 0];
      // the few pixels left over go between letters, so both edges are flush with the text column
      px[i] = (left + c.x * step + step / 2 + Math.round((c.l * spare) / (n - 1))) / dpr;
      py[i] = (top + c.y * step + step / 2) / dpr;
    });
    R = W < 560 ? 62 : W < 900 ? 76 : 88;
    M = Math.min(4.6, 17 / (pitch * 0.78));
    band = [top / dpr - REACH, top / dpr + grid.rows * pitch + REACH];
    wrong = placeAnomaly(grid, seed);
    at = locked ? { x: px[wrong], y: py[wrong] } : null;
    lens.amt = locked ? 1 : 0;
    if (at) Object.assign(lens, at);
    inks();
    paintBase();
    paint();
  };

  const begin = () => {
    if (since || locked) return;
    since = performance.now();
    onTry();
  };
  const lock = () => {
    locked = true;
    lockT = 0;
    wave = calm() ? -1 : 0;
    miss = null;
    at = { x: px[wrong], y: py[wrong] };
    paintBase();
    run();
  };

  const local = (e: MouseEvent) => {
    const b = canvas.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  };
  const onMove = (e: PointerEvent) => {
    if (locked) return;
    const q = local(e);
    // under a finger the lens sits above it, where it can be seen
    if (e.pointerType === 'touch') q.y = Math.max(band[0], q.y - R * 0.9);
    at = q.y < band[0] || q.y > band[1] ? null : q;
    if (at) begin();
    run();
  };
  const onLeave = (e: PointerEvent) => {
    if (locked || e.pointerType === 'touch') return; // a finger leaves the lens where it put it
    at = null;
    run();
  };
  const onClick = (e: MouseEvent) => {
    if (locked) return;
    const touch = (e as PointerEvent).pointerType === 'touch';
    const q = local(e);
    if (q.y < band[0] || q.y > band[1]) return;
    begin();
    put(wrong);
    const reach = Math.max(touch ? 20 : 9, pitch * 0.34 * p[2] * 1.5);
    if (Math.hypot(q.x - p[0], q.y - p[1]) <= reach) {
      const seconds = (performance.now() - since) / 1000;
      lock();
      onFind(seconds);
      return;
    }
    // on a phone the first tap only places the lens; a tap inside it is an answer
    const answer = !touch || (lens.amt > 0.5 && Math.hypot(q.x - lens.x, q.y - lens.y) < R * 0.6);
    if (touch) at = q;
    if (answer) miss = { ...q, t: 0 };
    run();
  };
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('click', onClick);

  layout();
  const ro = new ResizeObserver(() => {
    if (canvas.clientWidth !== W || canvas.clientHeight !== H || Math.min(window.devicePixelRatio || 1, 3) !== dpr) layout();
  });
  ro.observe(canvas);

  return {
    hide() {
      if (calm()) return;
      enter = 0;
      paint();
    },
    resolve() {
      if (enter < 1) run();
    },
    show() {
      if (!locked) lock();
    },
    again() {
      const prev: Cell = grid.cells[wrong];
      seed++;
      wrong = placeAnomaly(grid, seed, prev);
      locked = false;
      since = 0;
      wave = -1;
      at = null;
      paintBase();
      run();
    },
    restyle() {
      inks();
      paintBase();
      paint();
    },
    destroy() {
      off?.();
      ro.disconnect();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('click', onClick);
    },
  };
}

/** The last thing on the page: the name in dots, one of them wrong. The hero's promise, turned on the visitor. */
export function FindTheDot() {
  const ref = useRef<HTMLCanvasElement>(null);
  const board = useRef<ReturnType<typeof createBoard> | null>(null);
  const cancelHint = useRef<() => void>(() => {});
  const [phase, setPhase] = useState<Phase>('seek');
  const [secs, setSecs] = useState('');
  const [hint, setHint] = useState(false);
  const [theme] = useTheme();
  const reduced = useReducedMotion();
  // runs on time, not on scroll: nobody may stop on a half-drawn name
  const seen = useSeenOnce(ref, 0.3);
  // a few thousand dots nobody sees until the end of the page: made when it comes near
  const near = useSeenOnce(ref, 0, '1600px 0px');

  useLayoutEffect(() => {
    if (!near) return;
    const b = createBoard(
      ref.current!,
      (s) => {
        cancelHint.current();
        setSecs(s.toFixed(1));
        setPhase('found');
      },
      () => {
        cancelHint.current = motion.after(HINT_MS, () => setHint(true));
      },
    );
    b.hide();
    board.current = b;
    return () => {
      cancelHint.current();
      b.destroy();
      board.current = null;
    };
  }, [near]);
  useEffect(() => {
    if (seen || reduced) board.current?.resolve();
  }, [seen, reduced, near]);
  useEffect(() => board.current?.restyle(), [theme]);

  const act = () => {
    setHint(false);
    cancelHint.current();
    if (phase === 'seek') {
      board.current?.show();
      setPhase('shown');
    } else {
      board.current?.again();
      setPhase('seek');
    }
  };

  const [a, b] =
    phase === 'seek'
      ? ['One of these dots is wrong.', 'Find it.']
      : phase === 'found'
        ? [`Found in ${secs}\u00a0s.`, 'That’s the job.']
        : ['There it is:', 'the square one.'];

  return (
    <div className="fd">
      <div className="fd__top wrap">
        <p className="fd__line" role="status">
          <span>{a}</span> <span>{b}</span>
        </p>
        <button type="button" className={`btn btn--ghost btn--sm fd__act${phase !== 'seek' || hint ? ' is-shown' : ''}`} onClick={act}>
          {phase === 'seek' ? 'Show me' : 'Again'}
        </button>
      </div>
      <canvas ref={ref} className="fd__c" role="img" aria-label={`${profile.name}, set in a few thousand round dots. One dot is square.`} />
    </div>
  );
}

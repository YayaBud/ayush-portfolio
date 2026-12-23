import { useEffect, useRef } from 'react';
import { motion } from '../motion/MotionEngine';
import { PointerField } from '../motion/PointerField';
import { DOT_FLOATS, GroundRenderer, type GroundState } from '../motion/GroundRenderer';
import { layoutBox } from '../motion/measure';
import { glyphRows, MATRIX_ROWS } from '../graphics/dotMatrix';
import { buildCourse, courseFlow, courseX, wrapY, type Course, type Gate } from '../motion/river';
import { seg } from '../motion/ScrollTimeline';
import { drawn } from '../motion/firstFrame';
import { parseColor } from '../lib/color';
import { cssVar, useTheme } from '../hooks/useTheme';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { clamp, hash2, lerp, smoothstep } from '../lib/rng';
import './Ground.css';

/** places the river's dots gather in as the reader reaches them: a paper's number, the four counts */
interface Pool {
  pts: Float32Array; // x, y in the document
  n: number;
  r: number;
  /** the element whose height on screen drives it, and what to write the progress to */
  y: number;
  h: number;
  el: HTMLElement;
}

interface Dot {
  seed: number;
  l: number;
  r: number;
  phase: number;
  speed: number;
  ink: number;
  mote: boolean;
}

interface World {
  course: Course;
  pools: Pool[];
  edges: { y: number; dark: boolean; band: number }[];
  /** text the river parts around: x0, y0, x1, y1 in the document */
  stones: Float32Array;
  /** the scan and the page it turns into: one surface that flips when the dive is complete */
  diveEnd: number;
  W: number;
  vh: number;
}

/** one state for the scene that dives and the ground that becomes its colour */
export const dive = { done: false, z: 0 };

const q = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);

/** sample points of a glyph as it is set on the page */
function glyphPoints(el: HTMLElement, step: number): Float32Array {
  const b = layoutBox(el);
  const cs = getComputedStyle(el);
  const c = document.createElement('canvas');
  const size = parseFloat(cs.fontSize);
  c.width = Math.ceil(b.w + size);
  c.height = Math.ceil(size * 1.4);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`;
  (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = cs.letterSpacing;
  g.textBaseline = 'alphabetic';
  g.fillText(el.textContent ?? '', 0, size);
  const px = g.getImageData(0, 0, c.width, c.height).data;
  const out: number[] = [];
  // the figure's own top and bottom, so it lines up whatever the font's metrics are
  let lo = c.height;
  let hi = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x += 3) if (px[(y * c.width + x) * 4 + 3] > 128) (lo = Math.min(lo, y)), (hi = Math.max(hi, y));
  const top = b.y + b.h - (hi - lo) - size * 0.012;
  for (let y = lo; y <= hi; y += step) for (let x = 0; x < c.width; x += step) if (px[((y | 0) * c.width + (x | 0)) * 4 + 3] > 128) out.push(b.x + x, top + y - lo);
  return Float32Array.from(out);
}

/** whatever has to stay readable */
const STONES = [
  '.words', '.sh > p', '.paper__chip', '.paper__title', '.paper__authors', '.paper__num', '.paper__num + span', '.paper__find--text', '.paper__sum', '.paper__act',
  '.bench .row', '.fold .row__t', '.fold .row__k', '.led__label', '.led__line', '.led__base > *', '.con__lead', '.con__cmd', '.con__ints', '.con__quiet > *', '.fd__line',
].join(',');

/** where everything is, in document px. Read once per layout, never while scrolling. */
function survey(): World | null {
  const W = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const act = q('.act');
  const reg = q('#research');
  const cat = q('#builds');
  const reel = q('.reel');
  const led = q('#record');
  const con = q('#contact');
  const rows = [...document.querySelectorAll<HTMLElement>('.paper')];
  const stage = q('.bench__stage') ?? q('.fold');
  const grid = q('.led__grid');
  const name = q('.fd__c');
  const go = q('.con__go');
  if (!act || !reg || !cat || !reel || !led || !con || !stage || !grid || !name || !go || rows.length < 3) return null;
  const bAct = layoutBox(act);
  const [bReg, bCat, bReel, bLed, bCon, bStage, bGrid, bName, bGo] = [reg, cat, reel, led, con, stage, grid, name, go].map((e) => layoutBox(e));
  const bRow = rows.map((r) => layoutBox(r));
  const actEnd = bAct.y + bAct.h;
  const wide = W >= 1100;
  const gut = parseFloat(getComputedStyle(q('.wrap', reg)!).paddingLeft);
  // beside the text, never under it: the gutter between index and rows, or the page's right margin
  const names = [...document.querySelectorAll<HTMLElement>('.reg__name')].map((e) => layoutBox(e));
  const free = Math.max(...names.map((b) => b.x + b.w)); // where the longest name ends
  const lane = wide ? (free + bRow[0].x) / 2 : W - gut * 0.42;
  const lw = wide ? clamp(bRow[0].x - free - 34, 24, 54) : 20;
  const parted = wide ? clamp(bRow[0].x - free - 12, 30, 108) : lw;
  const mid = W * 0.5;

  const gates: Gate[] = [
    // what is left of the lesion's dots: strewn over the screen, then drawn into one current
    { y: actEnd - vh * 1.02, x: mid, w: W * 1.05, flow: 0.55 },
    { y: actEnd - vh * 0.72, x: mid, w: W * 0.8, flow: 1 },
    { y: actEnd - vh * 0.3, x: mid, w: 96, flow: 1 },
    { y: bReg.y + 60, x: wide ? W * 0.56 : W * 0.8, w: wide ? 90 : 40 },
    { y: bRow[0].y - 78, x: wide ? W * 0.55 : lane, w: wide ? 74 : lw },
    { y: bRow[0].y + 46, x: lane, w: lw },
    { y: bRow[0].y + bRow[0].h, x: lane, w: lw },
    // selection, then generation: the current parts in two and closes again beside the paper that does so
    { y: bRow[1].y + bRow[1].h * 0.22, x: lane, w: lw, split: 0, n: 2 },
    { y: bRow[1].y + bRow[1].h * 0.42, x: lane, w: parted, split: 1, n: 2 },
    { y: bRow[1].y + bRow[1].h * 0.62, x: lane, w: parted, split: 1, n: 2 },
    { y: bRow[1].y + bRow[1].h * 0.86, x: lane, w: lw, split: 0, n: 2 },
    { y: bRow[2].y + bRow[2].h * 0.66, x: lane, w: lw },
    { y: bCat.y + 10, x: mid, w: W * 0.2 },
    // rain onto the stage
    { y: bStage.y - 70, x: wide ? bStage.x + bStage.w / 2 : mid, w: bStage.w * 0.62 },
    ...(q('.bench__stage')
      ? [
          { y: bStage.y + 30, x: bStage.x + bStage.w / 2, w: bStage.w * 0.94 },
          { y: bStage.y + 90, x: bStage.x + bStage.w / 2, w: bStage.w * 0.94, flow: 0.4 },
          { y: bStage.y + bStage.h - 40, x: bStage.x + bStage.w / 2, w: bStage.w * 0.9 },
        ]
      : [
          // a list that opens in place: rain on the first picture, then down the margin beside the rows
          { y: bStage.y + 60, x: mid, w: bStage.w * 0.8 },
          { y: bStage.y + 420, x: lane, w: lw },
          { y: bStage.y + bStage.h - 20, x: lane, w: lw },
        ]),
    // past the games' headline, into their screen: there the same current goes on as characters (games/specs.ts, Drip)
    { y: bReel.y - 210, x: wide ? W * 0.52 : lane, w: wide ? 70 : lw },
    { y: bReel.y - 40, x: mid, w: 100 },
    { y: bReel.y + 40, x: mid, w: 90, flow: 1 },
    { y: bReel.y + 150, x: mid, w: 90, flow: 0 },
    { y: bReel.y + bReel.h - 150, x: mid, w: 90, flow: 0 },
    { y: bReel.y + bReel.h - 30, x: mid, w: 90, flow: 1 },
    { y: bLed.y + 40, x: mid, w: W * 0.34 },
    // four streams for four counts
    { y: bGrid.y - 36, x: bGrid.x + bGrid.w / 2, w: bGrid.w, split: 0.9, n: wide ? 4 : 2 },
    { y: bGrid.y + 120, x: bGrid.x + bGrid.w / 2, w: bGrid.w, split: 1, n: wide ? 4 : 2, flow: 0.7 },
    { y: bGrid.y + bGrid.h + 20, x: wide ? mid - 14 : lane, w: wide ? 70 : lw, flow: 1 },
    { y: bCon.y - 40, x: wide ? mid : lane, w: wide ? 160 : lw },
    { y: bCon.y + 200, x: wide ? W * 0.695 : lane, w: wide ? 70 : lw },
    { y: bGo.y + bGo.h * 0.5, x: wide ? W * 0.62 : lane, w: wide ? 90 : lw },
    { y: bGo.y + bGo.h + 90, x: mid, w: 120 },
    { y: bName.y + 60, x: mid, w: W * 0.5, flow: 1 },
    { y: bName.y + bName.h * 0.5, x: mid, w: W * 0.94, flow: 0 },
  ];

  const pools: Pool[] = [];
  document.querySelectorAll<HTMLElement>('.paper__num b').forEach((el) => {
    const pts = glyphPoints(el, W < 720 ? 4 : 4.4);
    const b = layoutBox(el);
    pools.push({ pts, n: pts.length / 2, r: 1.7, y: b.y, h: b.h, el });
  });
  const nums: number[] = [];
  let first: HTMLElement | null = null;
  let numH = 0;
  document.querySelectorAll<HTMLElement>('.led__num').forEach((el) => {
    const svg = el.querySelector('svg');
    if (!svg) return;
    first ??= el;
    const b = layoutBox(el);
    const k = (svg.clientWidth || b.w) / svg.viewBox.baseVal.width;
    numH = MATRIX_ROWS * k;
    [...(el.dataset.n ?? '')].forEach((ch, d) =>
      glyphRows(ch).forEach((row, y) => [...row].forEach((bit, x) => bit === '1' && nums.push(b.x + (d * 6 + x + 0.5) * k, b.y + (y + 0.5) * k))),
    );
  });
  if (first && nums.length) {
    // several dots per lamp: they arrive together and become it
    const rep = 9;
    const pts = new Float32Array((nums.length / 2) * rep * 2);
    for (let i = 0; i < pts.length / 2; i++) {
      const j = (i * 7) % (nums.length / 2);
      const a = hash2(i, 5, 3) * 6.283;
      pts[i * 2] = nums[j * 2] + Math.cos(a) * 2.4;
      pts[i * 2 + 1] = nums[j * 2 + 1] + Math.sin(a) * 2.4;
    }
    pools.push({ pts, n: pts.length / 2, r: 1.9, y: layoutBox(first).y, h: numH, el: grid });
  }
  const stones: number[] = [];
  document.querySelectorAll<HTMLElement>(STONES).forEach((el) => {
    const b = layoutBox(el);
    if (b.w && b.h) stones.push(b.x, b.y, b.x + b.w, b.y + b.h);
  });
  // a surface may only grow over the empty ground above it: from the last content of the section before
  const edge = (b: { y: number }, last: string, dark: boolean) => {
    const el = [...document.querySelectorAll<HTMLElement>(last)].pop();
    const end = el ? layoutBox(el) : { y: b.y - 200, h: 0 };
    return { y: b.y, dark, band: clamp((b.y - end.y - end.h) / 1.36, 40, vh * 0.32) };
  };
  return {
    course: buildCourse(gates),
    stones: Float32Array.from(stones),
    pools,
    edges: [
      edge(bCat, '.paper__fig', true),
      edge(bLed, '.reel', false),
      edge(bCon, '.led__base > *', true),
    ],
    diveEnd: actEnd - vh,
    W,
    vh,
  };
}

/** progress of a gathering: starts as the place enters, complete before it is read (a jump may rest just past here), 0..1 */
const gather = (p: Pool, s: number, vh: number) => seg(s, p.y - vh * 1.0, p.y - vh * 0.8);

/**
 * The living ground. Sections turn transparent and this canvas, fixed behind them, carries the page: surfaces
 * that grow out of dots, and one river that leaves the scan, fills each paper's number, rains onto the builds,
 * parts for the four counts and ends as the name. Without WebGL or with reduced motion it never mounts its
 * effect and the sections keep their own backgrounds.
 */
export function Ground() {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const [theme] = useTheme();
  const paint = useRef<() => void>(() => {});

  useEffect(() => {
    const c = ref.current;
    const root = document.documentElement;
    if (!c || reduced) {
      root.dataset.ground = 'off';
      drawn('ground');
      return;
    }
    const gl = GroundRenderer.create(c);
    if (!gl) {
      root.dataset.ground = 'off';
      drawn('ground');
      return;
    }
    root.dataset.ground = 'on';

    let world: World | null = null;
    const phone = window.innerWidth < 720;
    const N = phone ? 1300 : 3000;
    const MOTES = phone ? 50 : 150;
    const dots: Dot[] = Array.from({ length: N + MOTES }, (_, i) => {
      const u = hash2(i, 1, 77) + hash2(i, 2, 77) + hash2(i, 3, 77);
      return {
        seed: hash2(i, 4, 77),
        l: i < N ? (u / 3 - 0.5) * 1.35 : hash2(i, 5, 77) - 0.5,
        r: i < N ? 0.75 + 1.5 * hash2(i, 6, 77) ** 2 : 1 + 0.9 * hash2(i, 6, 77),
        phase: hash2(i, 7, 77),
        speed: 0.6 + 0.8 * hash2(i, 8, 77),
        ink: hash2(i, 9, 77),
        mote: i >= N,
      };
    });
    const buf = new Float32Array(dots.length * DOT_FLOATS);
    const ptr = new PointerField();
    let col = { green: [0, 0, 0], ink: [0, 0, 0], lime: [0, 0, 0], pale: [0, 0, 0] };

    const colours = () => {
      const probe = q('#research') ?? c;
      const night = q('#builds') ?? c;
      const [paper, ink, dark, bone] = ['--paper', '--ink', '--instrument', '--i-ink'].map((v) => parseColor(cssVar(v)));
      const toward = (a: number[], b: number[], k: number) => a.map((v, i) => lerp(v, b[i], k));
      gl.setColors({ paper, dark, pf: toward(paper, ink, 0.085), df: toward(dark, bone, 0.1) });
      col = { green: parseColor(cssVar('--accent', probe)), ink: parseColor(cssVar('--fg', probe)), lime: parseColor(cssVar('--lime', night)), pale: parseColor(cssVar('--fg-2', night)) };
    };
    paint.current = colours;
    gl.onRestore = colours;

    let sized = '';
    const layout = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, phone ? 1.75 : 1.5) * [0.6, 0.75, 1, 1][motion.perf.quality];
      const key = `${w}|${h}|${dpr}`;
      if (key !== sized) {
        sized = key;
        gl.resize(w, h, dpr);
      }
      world = survey();
    };
    colours();
    layout();
    let timer: (() => void) | null = null;
    const later = () => {
      timer?.();
      timer = motion.after(120, layout);
    };
    const ro = new ResizeObserver(later);
    ro.observe(document.body);
    window.addEventListener('resize', later);
    document.fonts?.ready.then(later);

    let flow = 0;
    let vel = 0;
    let quality = motion.perf.quality;
    const state: GroundState = { scroll: 0, t: 0, vel: 0, edges: [], topDark: true, pointer: { x: 0, y: 0, amt: 0 } };

    const off = motion.register(
      (f) => {
        const w = world;
        if (!w) return;
        if (f.quality !== quality) {
          quality = f.quality;
          layout();
        }
        const s = f.scrollY;
        // under the hero there is nothing to see: the sheet covers the ground, the scan is one flat colour
        const target = clamp(f.scrollVel / 2600, -1, 1);
        vel += (target - vel) * (1 - Math.exp(-f.dt * 7));
        if (!target && Math.abs(vel) < 0.002) vel = 0;
        const alive = !f.paused;
        if (alive) flow += f.dt * (46 + Math.min(520, Math.abs(f.scrollVel) * 0.16));

        const px = f.pointer;
        ptr.update(f.dt, px.inside && !px.touch ? { x: px.x, y: px.y } : null);

        state.scroll = s;
        state.t = alive ? f.t : state.t;
        state.vel = vel;
        state.topDark = !dive.done;
        state.edges = w.edges.map((e) => ({ y: e.y - s, dark: e.dark, band: e.band }));
        state.pointer.x = ptr.x;
        state.pointer.y = ptr.y;
        state.pointer.amt = ptr.amt;

        // ── the river ──
        let k = 0;
        const top = s - 140;
        const span = w.vh + 280;
        const show = dive.done || s > w.diveEnd - 4;
        // the first dots grow out of the paper; they do not switch on
        const birth = s > w.diveEnd - 4 ? 1 : smoothstep(0.915, 0.995, dive.z);
        if (show) {
          const active: [Pool, number, number][] = [];
          for (const p of w.pools) {
            const g = gather(p, s, w.vh);
            // in on the first two thirds, handed over to the figure itself on the last
            const pull = smoothstep(0, 0.6, g) * (1 - smoothstep(0.82, 1, g));
            if (pull > 0.001) active.push([p, pull, g]);
            const fill = smoothstep(0.45, 0.95, g).toFixed(3);
            if (p.el.dataset.fill !== fill) {
              p.el.dataset.fill = fill;
              p.el.style.setProperty('--fill', fill);
            }
          }
          const c0 = w.course;
          const near: number[] = [];
          for (let i = 0; i < w.stones.length; i += 4) if (w.stones[i + 3] > top && w.stones[i + 1] < s + w.vh) near.push(i);
          for (let i = 0; i < dots.length; i++) {
            const d = dots[i];
            const y0 = wrapY(d.seed * span * 7 + flow * d.speed * (d.mote ? 0.35 : 1), top, span);
            let y = y0;
            let x: number;
            let r = d.r;
            let a = 1;
            let held = 0;
            if (d.mote) {
              x = (d.l + 0.5) * w.W + Math.sin(state.t * 0.3 + d.phase * 6.28) * 26;
              a = 0.5;
              if (y < c0.y0) r = 0;
            } else {
              const share = courseFlow(c0, y);
              const wob = Math.sin(y * 0.0105 + d.phase * 6.28 + state.t * 0.8);
              x = courseX(c0, y, d.l + wob * 0.09) + wob * 5;
              r *= smoothstep(0, 0.22, share - d.ink * 0.78);
              for (const [p, pull] of active) {
                if (i >= p.n) continue;
                const e = smoothstep(0, 1, clamp(pull * 1.5 - d.phase * 0.5));
                if (e <= 0) continue;
                const tx = p.pts[i * 2];
                const ty = p.pts[i * 2 + 1];
                const sw = Math.sin(e * 3.1416) * (d.ink - 0.5) * 120;
                x = lerp(x, tx, e) + sw;
                y = lerp(y, ty, e) + sw * 0.35;
                r = lerp(Math.max(r, d.r * 0.8), p.r, e);
                held = e;
              }
            }
            // the current parts around words: a dot near a line of text shrinks before it gets there
            if (held < 0.5)
              for (const i4 of near) {
                const dx = Math.max(w.stones[i4] - x, 0, x - w.stones[i4 + 2]);
                const dy = Math.max(w.stones[i4 + 1] - y, 0, y - w.stones[i4 + 3]);
                if (dx < 16 && dy < 12) r *= clamp((Math.max(dx / 16, dy / 12) - 0.25) / 0.75);
              }
            r *= birth;
            if (r < 0.25) continue;
            let sx = x;
            let sy = y - s;
            if (sy < -20 || sy > w.vh + 20) continue;
            if (ptr.amt > 0.01) {
              const dx = sx - ptr.x;
              const dy = sy - ptr.y;
              const dd = dx * dx + dy * dy;
              if (dd < 14400) {
                const m = Math.sqrt(dd) || 1;
                const push = (1 - m / 120) ** 2 * 44 * ptr.amt;
                sx += (dx / m) * push - (dy / m) * push * 0.6;
                sy += (dy / m) * push + (dx / m) * push * 0.6;
              }
            }
            // which surface is it over: the river changes ink exactly where the page does
            let dark = !dive.done && s < w.diveEnd;
            for (const e of state.edges) if (sy > e.y - e.band * 0.36) dark = e.dark;
            const cc = dark ? (d.ink < 0.74 ? col.lime : col.pale) : d.ink < 0.74 ? col.green : col.ink;
            const o = k * DOT_FLOATS;
            buf[o] = sx;
            buf[o + 1] = sy;
            buf[o + 2] = r;
            buf[o + 3] = cc[0];
            buf[o + 4] = cc[1];
            buf[o + 5] = cc[2];
            buf[o + 6] = d.mote ? a * 0.55 : a;
            k++;
          }
        }
        if (gl.render(state, buf, k)) drawn('ground');
        else if (gl.failed) {
          root.dataset.ground = 'off';
          drawn('ground');
        }
      },
      { hz: 120, onScroll: true, label: 'ground' },
    );
    return () => {
      off();
      timer?.();
      ro.disconnect();
      window.removeEventListener('resize', later);
      gl.dispose();
      root.dataset.ground = 'off';
    };
  }, [reduced]);

  useEffect(() => paint.current(), [theme]);

  return <canvas ref={ref} className="ground" aria-hidden="true" />;
}

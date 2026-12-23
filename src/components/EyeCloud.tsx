import { useEffect, useRef, type RefObject } from 'react';
import { buildEye, EYE } from '../graphics/eyeModel';
import { EyeRenderer, type EyeState } from '../motion/EyeRenderer';
import { motion } from '../motion/MotionEngine';
import { layoutBox } from '../motion/measure';
import { slotsOf } from '../motion/landing';
import { parseColor } from '../lib/color';
import { cameraAt } from '../motion/ScrollTimeline';
import { drawn } from '../motion/firstFrame';
import { generatePatch } from '../simulations/retinalField';
import { cssVar, useTheme } from '../hooks/useTheme';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { clamp, hash2, lerp, smoothstep } from '../lib/rng';
import { FIRST_SEED } from './PatchCanvas';
import './EyeCloud.css';

interface Props {
  heroRef: RefObject<HTMLElement | null>;
  /** flips true when the opening dot has filled the screen: the eye is born out of it */
  play: boolean;
}

/** the stacked composition: phones, and any portrait screen. Same query as EditorialHero.css. */
const STACKED = '(max-width: 719px), (max-width: 1100px) and (max-aspect-ratio: 1/1)';
const CAM = cameraAt(0);
/** what it looks like at rest: turned to the right and a little down, into the empty half of the page */
const REST = { yaw: 0.74, pitch: 0.06, roll: -0.2 };
const PARTS = [
  { name: 'Cornea', r: 0.55, z: 0.95, out: 1.62 },
  { name: 'Iris', r: EYE.irisR, z: EYE.openZ, out: 1 },
  { name: 'Lens', r: 0.4, z: EYE.lensZ, out: 0.5 },
  { name: 'Retina', r: 0.98, z: 0.1, out: 0 },
] as const;
/** one crossing of the odd dot, seconds */
const TRIP = 9;

const backOut = (t: number) => 1 + 2.1 * (t - 1) ** 3 + 1.1 * (t - 1) ** 2;
const outCubic = (t: number) => 1 - (1 - t) ** 3;

/**
 * The hero: an eyeball made of dots. It is born out of one dot, comes together from its parts, follows the
 * visitor and takes in light. Scrolling flies the camera through its pupil, a real hole in the page, to the
 * retina at the back, whose dots settle as the patch in the scan.
 */
export function EyeCloud({ heroRef, play }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const odd = useRef<HTMLDivElement>(null);
  const tags = useRef<(HTMLSpanElement | null)[]>([]);
  const born = useRef(0);
  const reduced = useReducedMotion();
  const [theme] = useTheme();
  const paint = useRef<() => void>(() => {});

  useEffect(() => {
    if (play) born.current = performance.now();
  }, [play]);

  useEffect(() => {
    const c = canvas.current;
    const hero = heroRef.current;
    const seat = slot.current;
    const lead = document.querySelector<HTMLElement>('.act__lead');
    const root = document.documentElement;
    if (!c || !hero || !seat) return;
    const gl = EyeRenderer.create(c);
    if (!gl) {
      root.dataset.landing = 'off';
      drawn('eye');
      return;
    }
    const pinned = root.dataset.ground === 'on' && !!lead && !reduced;
    let g = { W: 1, H: 1, cx: 0, cy: 0, R: 1, fly: 1 };
    let key = '';
    let quality = motion.perf.quality;

    const layout = () => {
      const W = hero.clientWidth;
      const H = hero.clientHeight;
      const stacked = window.matchMedia(STACKED).matches;
      const u = Math.min(W / 100, H / 62.5);
      const s = layoutBox(seat, hero);
      // it never touches the words below it, however low the window is
      const words = hero.querySelector<HTMLElement>('.hero__copy');
      const copy = words ? layoutBox(words, hero).y : H * 0.7;
      const R = stacked ? Math.min(W * 0.37, s.h * 0.43) : Math.min(16.6 * u, W * 0.2, (copy - 56 - 14) / 2.2);
      g = {
        W,
        H,
        R,
        cx: stacked ? W * 0.44 : Math.max(W * 0.27, R * 1.45),
        cy: stacked ? s.y + s.h * 0.48 : 56 + R * 1.1,
        fly: pinned ? lead.offsetHeight : hero.offsetHeight,
      };
      const dpr = Math.min(window.devicePixelRatio || 1, 2) * [0.6, 0.75, 1, 1][motion.perf.quality];
      gl.resize(W, H, dpr, clamp(R / 238, 0.62, 1.5));
      const patch = document.querySelector<HTMLElement>('[data-land]');
      const stage = patch?.closest('section');
      const box = patch && stage ? layoutBox(patch, stage) : { x: 0, y: 0, w: 1, h: 1 };
      const next = [W, H, Math.round(R), pinned, ...Object.values(box).map(Math.round)].join('|');
      if (next !== key) {
        key = next;
        gl.setCloud(buildEye(clamp((R / 238) ** 2, 0.34, 1.3), pinned ? slotsOf(generatePatch(FIRST_SEED).observed) : [], box));
      }
      root.dataset.landing = pinned ? 'on' : 'off';
    };
    const colours = () => {
      const v = (n: string) => parseColor(cssVar(n, hero));
      gl.setPalette({ paper: v('--paper'), green: v('--print'), ink: v('--ink'), lime: v('--lime'), pale: parseColor('#c9ccbd') });
    };
    paint.current = colours;
    colours();
    layout();
    let timer: (() => void) | null = null;
    const later = () => {
      timer?.();
      timer = motion.after(140, layout);
    };
    const ro = new ResizeObserver(later);
    for (const el of [hero, seat, ...document.querySelectorAll('[data-land]')]) ro.observe(el);
    document.fonts?.ready.then(later);

    const st: EyeState = { cx: 0, cy: 0, focal: 1, cam: CAM, yaw: REST.yaw, pitch: REST.pitch, roll: REST.roll, apart: 0, born: 1, fromX: 0, fromY: 0, pupil: EYE.pupil, fly: 0, rays: 1, t: 0, invert: false };
    const look = { yaw: REST.yaw, pitch: REST.pitch, roll: REST.roll, open: 0, gulp: 0 };
    let hidden = false;
    let trip = 2.2;
    const m = new Float32Array(9);
    /** a point of the eye on screen */
    const project = (x: number, y: number, z: number) => {
      const vx = m[0] * x + m[3] * y + m[6] * z;
      const vy = m[1] * x + m[4] * y + m[7] * z;
      const vz = m[2] * x + m[5] * y + m[8] * z;
      const k = st.focal / Math.max(0.1, st.cam - vz);
      return [st.cx + vx * k, st.cy - vy * k] as const;
    };

    const off = motion.register(
      (f) => {
        if (f.quality !== quality) {
          quality = f.quality;
          layout();
        }
        const F = pinned ? clamp(f.scrollY / g.fly) : 0;
        if (pinned && (F >= 1) !== hidden) {
          hidden = F >= 1;
          hero.style.visibility = hidden ? 'hidden' : '';
        }
        if (hidden) return drawn('eye');
        const alive = !f.paused && !f.reduced;
        if (alive) st.t = f.t;

        // ── the opening: one dot, the parts flung out of it, then drawn together ──
        const ms = f.reduced ? 1e9 : born.current ? f.now - born.current + f.scrollY * 12 : 0;
        const spin = outCubic(clamp(ms / 2100));
        st.born = clamp(ms / 1050);
        const shut = clamp((ms - 1080) / 760);
        const opening = ms <= 0 ? 1 : 1 - backOut(shut < 0.5 ? 2 * shut * shut : 1 - (2 - 2 * shut) ** 2 / 2);
        st.rays = smoothstep(1500, 2500, ms);

        // ── at rest: it follows the pointer, or wanders by itself; it comes apart under the pointer, and now and then ──
        const p = f.pointer;
        const near = p.inside && F < 0.06 ? Math.hypot(p.x - g.cx, p.y - g.cy) / g.R : 9;
        const heed = p.inside && F < 0.1 && f.now - p.lastMove < 4000;
        const held = near < 0.95 && ms > 2400;
        const to = held
          ? // side on, so that the parts have room to come apart
            { yaw: 0.98 + ((p.x - g.cx) / g.R) * 0.12, pitch: 0.1 + ((p.y - g.cy) / g.R) * 0.12, roll: -0.34 }
          : heed
          ? { yaw: clamp(0.08 + ((p.x - g.cx) / g.W) * 1.75, -0.75, 1.12), pitch: clamp(((p.y - g.cy) / g.H) * 1.25, -0.55, 0.62), roll: -0.05 }
          : { yaw: REST.yaw + 0.13 * Math.sin(st.t * 0.43), pitch: REST.pitch + 0.08 * Math.sin(st.t * 0.61), roll: REST.roll };
        const k = 1 - Math.exp(-f.dt * (heed ? 5 : 2.4));
        look.yaw += (to.yaw - look.yaw) * k;
        look.pitch += (to.pitch - look.pitch) * k;
        look.roll += (to.roll - look.roll) * k;
        const cyc = (st.t % 13) / 13;
        const breath = alive && ms > 6000 ? 0.62 * smoothstep(0.5, 0.58, cyc) * (1 - smoothstep(0.8, 0.88, cyc)) : 0;
        look.open += (Math.max(held ? 0.8 : 0, breath) - look.open) * (1 - Math.exp(-f.dt * 5));
        look.gulp *= Math.exp(-f.dt * 3);

        // ── the flight ──
        const turn = smoothstep(0, 0.36, F);
        const shutF = 1 - smoothstep(0, 0.17, F);
        st.fly = F;
        st.cam = cameraAt(F);
        st.focal = g.R * CAM;
        st.cx = lerp(g.cx, g.W / 2, turn);
        st.cy = lerp(g.cy, g.H / 2, turn);
        st.yaw = (look.yaw - (1 - spin) * 5.2) * (1 - turn);
        st.pitch = (look.pitch + (1 - spin) * 0.7) * (1 - turn);
        st.roll = look.roll * (1 - turn);
        st.apart = Math.max(-0.02, opening + look.open) * shutF;
        st.pupil = lerp(EYE.pupil + 0.012 * Math.sin(st.t * 1.3) + 0.05 * look.gulp - 0.045 * clamp(1.6 - near), 0.43, smoothstep(0.12, 0.5, F));
        st.fromX = g.W / 2;
        st.fromY = g.H / 2;
        st.invert = root.dataset.theme === 'dark';
        if (gl.render(st) || gl.failed) drawn('eye');
        m.set(gl.rotation(st.yaw, st.pitch, st.roll));

        const tone = st.pupil * (st.focal / Math.max(0.01, st.cam - EYE.openZ)) > st.cy || st.cam < EYE.openZ ? 'instrument' : 'paper';
        if (hero.dataset.tone !== tone) hero.dataset.tone = tone;
        const out = smoothstep(0, 0.2, F).toFixed(3);
        if (hero.dataset.out !== out) {
          hero.dataset.out = out;
          hero.style.setProperty('--out', out);
        }

        // ── names of the parts, and the one dot that is not like the others ──
        const named = smoothstep(0.24, 0.55, st.apart) * (ms > 700 ? 1 : 0) * shutF;
        PARTS.forEach((q, i) => {
          const el = tags.current[i];
          if (!el) return;
          el.style.opacity = named.toFixed(2);
          if (named > 0.01) {
            const [x, y] = project(0, -q.r, q.z + q.out * st.apart);
            el.style.transform = `translate(${x.toFixed(1)}px, ${(y + 10).toFixed(1)}px)`;
          }
        });
        const o = odd.current;
        if (o) {
          if (alive && st.rays > 0.5) trip += f.dt * (o.dataset.near === 'true' ? 0.12 : 1);
          const n = Math.floor(trip / TRIP);
          const u = (trip / TRIP) % 1;
          const a = hash2(n, 3, 8) * 6.283;
          const z = lerp(EYE.rayZ - 0.55, EYE.openZ + st.apart + 0.02, clamp(u / 0.86));
          const [x, y] = project(Math.cos(a) * 0.13, Math.sin(a) * 0.13, z);
          const show = smoothstep(0, 0.05, u) * (1 - smoothstep(0.84, 0.88, u)) * st.rays * shutF * (1 - smoothstep(g.W - 60, g.W - 14, x));
          if (u > 0.86 && u < 0.88 && look.gulp < 0.2) look.gulp = 1;
          o.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
          o.style.opacity = show.toFixed(2);
          const lock = u > 0.16 ? 'true' : 'false';
          if (o.dataset.lock !== lock) o.dataset.lock = lock;
          const by = String(p.inside && show > 0.5 && Math.hypot(p.x - x, p.y - y) < 46);
          if (o.dataset.near !== by) o.dataset.near = by;
        }
      },
      { hz: 120, onScroll: true, label: 'eye' },
    );
    return () => {
      off();
      timer?.();
      ro.disconnect();
      gl.dispose();
      hero.style.visibility = '';
    };
  }, [heroRef, reduced]);

  useEffect(() => paint.current(), [theme]);

  return (
    <>
      <div className="eye__seat" ref={slot} />
      <canvas
        ref={canvas}
        className="eye"
        role="img"
        aria-label="An eyeball made of dots, taking in rays of light. As the page scrolls, the view travels through its pupil to the retina."
      />
      <div className="eye__notes" aria-hidden="true">
        {PARTS.map((q, i) => (
          <span key={q.name} className="eye__tag label" ref={(el) => { tags.current[i] = el; }}>{q.name}</span>
        ))}
        <div className="eye__odd" ref={odd} data-lock="false" data-near="false">
          <i />
          <span className="label">The tiny stuff</span>
        </div>
      </div>
    </>
  );
}

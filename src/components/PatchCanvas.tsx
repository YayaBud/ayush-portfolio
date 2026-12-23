import { useEffect, useRef } from 'react';
import { COLS, ROWS, idx, type Cell } from '../simulations/retinalField';
import type { Analysis } from '../simulations/anomalyDetection';
import { SUB, landsAt, slotsOf, threshold } from '../motion/landing';
import { diveAt, seg, storyAt, STORY_SHARE, type Story } from '../motion/ScrollTimeline';
import { layoutBox } from '../motion/measure';
import { parseColor } from '../lib/color';
import { dive } from './Ground';
import { motion } from '../motion/MotionEngine';
import { cssVar, useTheme } from '../hooks/useTheme';
import { clamp, lerp, smoothstep } from '../lib/rng';

/** the patch the hero's samples fall into */
export const FIRST_SEED = 3;

/** scroll geometry of the pinned scene, measured by its owner */
export interface PinGeometry {
  heroH: number;
  /** px of scroll the story takes once the hero has gone */
  hold: number;
}

interface Props {
  analysis: Analysis;
  pin: React.RefObject<PinGeometry>;
  inspect: Cell | null;
  onInspect: (c: Cell | null) => void;
  /** the first patch arrives as falling samples; later ones are simply printed */
  falling: boolean;
  onStory: (s: Story) => void;
  /** covers the whole scene, so the camera can leave the panel */
  canvas: React.RefObject<HTMLCanvasElement | null>;
}

/**
 * The retina patch as a print: 32 × 14 cells of up to 4 × 4 dots. Its state is a pure function of scroll:
 * which dots have landed, how far the averaging front has flattened the patch, how far the local front has
 * stripped it to what a healthy retina cannot explain.
 */
export function PatchCanvas({ analysis, pin, inspect, onInspect, falling, onStory, canvas }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [theme] = useTheme();
  const live = useRef({ inspect, onStory });
  live.current = { inspect, onStory };

  useEffect(() => {
    const c = canvas.current;
    const slot = ref.current;
    const stage = c?.closest('section');
    const chrome = stage?.querySelector<HTMLElement>('.inst__in');
    if (!c || !slot || !stage || !chrome) return;
    const g = c.getContext('2d')!;
    const pal = { pale: '#c9ccbd', dim: cssVar('--i-ink-3', c), lime: cssVar('--lime', c), bad: cssVar('--fail', c), fg: cssVar('--i-ink', c) };
    const obs = analysis.patch.observed;
    const mean = obs.reduce((a, b) => a + b, 0) / obs.length;
    const paper = parseColor(cssVar('--paper'));
    const lime = parseColor(pal.lime);
    let W = 0;
    let H = 0;
    let left = 0;
    let top = 0;
    let SW = 0;
    let SH = 0;
    let dpr = 1;
    const due = new Map(slotsOf(obs).map((q) => [q.k, landsAt(q)]));
    let dirty = true;
    let last = '';
    const size = () => {
      ({ x: left, y: top, w: W, h: H } = layoutBox(slot, stage));
      SW = stage.clientWidth;
      SH = stage.clientHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      c.width = Math.round(SW * dpr);
      c.height = Math.round(SH * dpr);
      dirty = true;
    };

    const corners = (x: number, y: number, col: string, gap: number) => {
      const cw = W / COLS;
      const ch = H / ROWS;
      const m = Math.max(3, cw * 0.2) + gap;
      const l = Math.max(5, cw * 0.42);
      const [x0, y0, x1, y1] = [x * cw - m, y * ch - m, (x + 1) * cw + m, (y + 1) * ch + m];
      g.strokeStyle = col;
      g.lineWidth = 2;
      g.beginPath();
      for (const [px, py, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]] as const) {
        g.moveTo(px + sx * l, py);
        g.lineTo(px, py);
        g.lineTo(px, py + sy * l);
      }
      g.stroke();
    };

    // the cell the camera goes for: the found one nearest the middle of the patch
    const goal = [...(analysis.detections.length ? analysis.detections : analysis.patch.anomalies)].sort(
      (a, b) => Math.hypot(a.x - COLS / 2, a.y - ROWS / 2) - Math.hypot(b.x - COLS / 2, b.y - ROWS / 2),
    )[0];
    const camera = (z: number) => {
      const cw = W / COLS;
      const ch = H / ROWS;
      const far = 1.3 * Math.max(SW / cw, SH / ch);
      const t = seg(z, 0, 0.7);
      const e = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      const k = Math.exp(Math.log(far) * e);
      const fx = left + (goal.x + 0.5) * cw;
      const fy = top + (goal.y + 0.5) * ch;
      const m = smoothstep(0, 0.55, z);
      return { k, x: lerp(fx, SW / 2, m) - fx * k, y: lerp(fy, SH / 2, m) - fy * k };
    };
    const enter = (z: number, F: number) => {
      const cam = camera(z);
      // the panel, the words and the readouts are part of the same shot: they pass the camera and are gone
      chrome.style.transform = z > 0 ? `translate(${cam.x.toFixed(2)}px, ${cam.y.toFixed(2)}px) scale(${cam.k.toFixed(4)})` : '';
      // during the flight the panel waits in the dark behind the pupil and lights up as the retina arrives
      const lit = document.documentElement.dataset.landing === 'on' ? smoothstep(0.76, 0.97, F) : 1;
      chrome.style.opacity = z > 0 ? (1 - smoothstep(0.1, 0.36, z)).toFixed(3) : lit < 1 ? lit.toFixed(3) : '';
      chrome.style.visibility = z > 0.36 ? 'hidden' : '';
      stage.dataset.tone = z > 0.86 ? 'paper' : 'instrument';
      dive.z = z;
      dive.done = z >= 0.915;
      return cam;
    };

    const draw = (s: number, st: Story, pulse: number, z: number) => {
      const cw = W / COLS;
      const ch = H / ROWS;
      const rMax = Math.min(cw, ch) / SUB * 0.4;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, SW, SH);
      const heroH = pin.current?.heroH ?? 0;
      const F = heroH ? s / heroH : 1;
      const cam = enter(z, F);
      if (dive.done) return; // the ground has taken the colour over
      g.setTransform(dpr * cam.k, 0, 0, dpr * cam.k, dpr * (cam.x + left * cam.k), dpr * (cam.y + top * cam.k));
      // its dots grow until they touch, close, and are paper
      const swell = lerp(1, (Math.hypot(cw, ch) / SUB) * 0.54 / rMax, smoothstep(0.46, 0.88, z));
      const wash = smoothstep(0.56, 0.9, z);
      const found = `rgb(${lime.map((v, i) => Math.round(255 * lerp(v, paper[i], wash))).join(',')})`;
      const view = { x0: (-cam.x / cam.k - left) / cw - 1, x1: ((SW - cam.x) / cam.k - left) / cw + 1, y0: (-cam.y / cam.k - top) / ch - 1, y1: ((SH - cam.y) / cam.k - top) / ch + 1 };
      const rain = falling && F < 1 && document.documentElement.dataset.landing === 'on';
      const poolX = st.pool * (COLS + 5);
      const showX = st.local * (COLS + 9);
      const cutX = showX - 5;
      for (let x = 0; x < COLS; x++) {
        const flat = smoothstep(0, 3, poolX - x);
        const back = smoothstep(0, 1.5, showX - x);
        const cut = smoothstep(0, 2.5, cutX - x);
        if (x < view.x0 || x > view.x1) continue;
        for (let y = 0; y < ROWS; y++) {
          if (y < view.y0 || y > view.y1) continue;
          const i = idx(x, y);
          const hit = analysis.detectMask[i] === 1;
          const v = lerp(lerp(lerp(obs[i], mean, flat), obs[i], back), hit ? 1 : 0.05, cut);
          g.fillStyle = hit && cut > 0.5 ? found : back > 0.5 && cut < 0.5 ? pal.fg : flat > 0.5 && back < 0.5 ? pal.dim : pal.pale;
          g.globalAlpha = cut > 0.5 && !hit ? 0.55 : 1;
          g.beginPath();
          for (let sy = 0; sy < SUB; sy++)
            for (let sx = 0; sx < SUB; sx++) {
              const r = rMax * smoothstep(-0.05, 0.05, v - threshold(sx, sy)) * (hit ? swell : 1);
              if (r < 0.2) continue;
              const py = (y + (sy + 0.5) / SUB) * ch;
              if (rain && F < (due.get(i * SUB * SUB + sy * SUB + sx) ?? 1)) continue;
              const px = (x + (sx + 0.5) / SUB) * cw;
              g.moveTo(px + r, py);
              g.arc(px, py, r, 0, 6.2832);
            }
          g.fill();
        }
      }
      g.globalAlpha = 1;
      // the fronts
      const line = (fx: number, col: string) => {
        if (fx <= 0 || fx >= COLS) return;
        g.fillStyle = col;
        g.fillRect(Math.round(fx * cw), 0, 1.5, H);
      };
      if (st.pool < 1) line(poolX, pal.fg);
      if (st.local < 1) line(showX, pal.lime);
      // what the average hid, then what the local view finds
      if (z < 0.3) for (const a of analysis.patch.anomalies) {
        const found = cutX > a.x + 1.5 && analysis.detectMask[idx(a.x, a.y)] === 1;
        if (found) corners(a.x, a.y, pal.lime, pulse * 3);
        else if (st.audit > 0) corners(a.x, a.y, pal.bad, (1 - st.audit) * 14);
      }
      const ins = live.current.inspect;
      if (ins && z <= 0) {
        g.strokeStyle = pal.fg;
        g.lineWidth = 1;
        g.strokeRect(ins.x * cw + 0.5, ins.y * ch + 0.5, cw - 1, ch - 1);
      }
    };

    size();
    const ro = new ResizeObserver(size);
    ro.observe(slot);
    ro.observe(stage);
    const off = motion.register(
      (f) => {
        const { heroH, hold } = pin.current ?? { heroH: 0, hold: 1 };
        const q = hold > 0 ? clamp((f.scrollY - heroH) / hold) : 1;
        const st = storyAt(clamp(q / STORY_SHARE), f.reduced);
        const z = document.documentElement.dataset.ground === 'on' ? diveAt(q, f.reduced) : 0;
        // one quiet breath on the finished picture; everything else moves only with the reader
        const pulse = st.phase === 'found' && !f.reduced && !f.paused ? Math.round((0.5 + 0.5 * Math.sin(f.t * 2.4)) * 6) / 6 : 0;
        const ins = live.current.inspect;
        const key = `${f.scrollY < heroH ? Math.round(f.scrollY) : heroH}|${st.pool.toFixed(4)}|${st.audit.toFixed(3)}|${st.local.toFixed(4)}|${z.toFixed(4)}|${z > 0.3 ? 0 : pulse}|${ins ? ins.x + ',' + ins.y : ''}`;
        if (key === last && !dirty) return;
        last = key;
        dirty = false;
        draw(f.reduced ? 1e9 : f.scrollY, st, pulse, z);
        live.current.onStory(st);
      },
      { hz: 120, onScroll: true, el: stage, margin: 1400, label: 'patch' },
    );
    return () => {
      off();
      ro.disconnect();
    };
  }, [analysis, pin, falling, theme, canvas]);

  const at = (e: React.PointerEvent): Cell => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(COLS - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * COLS))),
      y: Math.min(ROWS - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * ROWS))),
    };
  };
  return (
    <div
      ref={ref}
      data-land
      className="patch"
      role="img"
      aria-label="Simulated retina patch of 448 cells. Three single cells are lesions."
      onPointerMove={(e) => {
        const c = at(e);
        if (c.x !== inspect?.x || c.y !== inspect?.y) onInspect(c);
      }}
      onPointerLeave={() => onInspect(null)}
    />
  );
}

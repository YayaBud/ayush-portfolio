// Runs the reel: the scroll says which game is on, the characters of the last one become the next, and each game
// plays itself until somebody takes over. Loaded only when the section comes near.

import { motion } from '../motion/MotionEngine';
import { smoother } from '../motion/Smoother';
import { layoutBox } from '../motion/measure';
import { parseColor } from '../lib/color';
import { cssVar } from '../hooks/useTheme';
import { clamp, mulberry32 } from '../lib/rng';
import { Cells } from './cells';
import type { Game, Input } from './game';
import { GlyphRenderer, type Grid } from './GlyphRenderer';
import { DRIP, SPECS, type Spec } from './specs';

export interface ReelHost {
  reel: HTMLElement;
  screen: HTMLElement;
  field: HTMLElement;
  canvas: HTMLCanvasElement;
  /** no scroll story and no motion: one still picture per game, chosen by hand */
  still: boolean;
  onShow(index: number): void;
  onSize(cols: number, rows: number): void;
  /** ready to be looked at (true), or not possible here (false) */
  onReady(ok: boolean): void;
}
export interface Reel {
  /** go to a game */
  go(index: number): void;
  recolour(): void;
  dispose(): void;
}

const MORPH = 1.25;
const COUNT = SPECS.length;

interface Stage {
  spec: Spec;
  index: number;
  game: Game;
  cells: Cells;
  grid: Grid;
}

export function mountReel(h: ReelHost): Reel | null {
  const gl = GlyphRenderer.create(h.canvas);
  if (!gl) return null;
  for (const s of SPECS) if (s.scene) gl.warm(s.id, s.scene);
  const rnd = mulberry32(20261223);

  const recolour = () => {
    const c = (v: string) => parseColor(cssVar(v, h.screen));
    gl.inks({ pale: c('--fg'), dim: c('--fg-2'), faint: c('--rule-strong'), lime: c('--lime') });
  };
  recolour();

  let dpr = 1;
  let box = { x: 0, y: 0, w: 1, h: 1 };
  let y0 = 0;
  let hold = 1;
  let sized = '';
  let quality = motion.perf.quality;
  let now: Stage | null = null;
  let morph = 1;
  let chosen = 0;
  let shown = -9;
  let lean = 0;

  // ── the player ──
  const cursor = { x: 0.5, y: 0.5 };
  const keys = new Set<string>();
  let fire = false;
  let held = false;
  let handUntil = -1;
  let last = 0;
  /** the game a win is taking the player to; a click on the way does not strand them, scrolling cancels it */
  let hop = -1;

  const place = (spec: Spec): Grid => {
    const area = Math.sqrt((box.w * box.h) / (1440 * 620));
    const k = clamp(area, 0.8, 1.9) * [1.5, 1.25, 1, 1][quality];
    const ch = Math.max(6, Math.round(spec.ch * k * dpr));
    const cw = Math.round(ch * 0.6);
    const cols = Math.floor((box.w * dpr) / cw);
    const rows = Math.floor((box.h * dpr) / ch);
    return { cols, rows, cw, ch, ox: Math.floor(box.x * dpr + (box.w * dpr - cols * cw) / 2), oy: Math.floor(box.y * dpr + (box.h * dpr - rows * ch) / 2) };
  };
  const stage = (index: number): Stage => {
    const spec = index < 0 || index >= COUNT ? DRIP : SPECS[index];
    const grid = place(spec);
    const asp = grid.ch / grid.cw;
    const game = new spec.make(grid.cols, grid.rows, asp, 7 + index * 31);
    return { spec, index, game, cells: new Cells(grid.cols, grid.rows, asp, grid.ch / dpr < 13 ? 2 : 1), grid };
  };
  const paint = (s: Stage) => {
    s.cells.clear();
    s.game.draw(s.cells);
    const g = s.game;
    gl.put(s.grid, s.cells, s.spec.scene && g.view ? { id: s.spec.id, view: g.view, t: g.t } : undefined);
  };
  const idle: Input = { x: 0, y: 0, hand: false, fire: false, held: false };
  /** let a game run in for a moment, so it is never met at its first frame */
  const runIn = (s: Stage, seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) s.game.step(1 / 60, idle);
    s.game.won = false;
    s.game.shocks.length = 0;
  };

  const measure = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = h.screen.clientWidth;
    const hh = h.screen.clientHeight;
    box = layoutBox(h.field, h.screen);
    y0 = layoutBox(h.reel).y;
    hold = Math.max(1, h.reel.offsetHeight - hh);
    const key = `${w}|${hh}|${dpr}|${box.x}|${box.y}|${box.w}|${box.h}|${quality}`;
    if (key === sized) return;
    sized = key;
    gl.resize(Math.round(w * dpr), Math.round(hh * dpr), dpr * clamp(Math.sqrt((w * hh) / (1440 * 900)), 0.55, 1.8));
    if (now) show(now.index, true);
  };

  const tell = (index: number) => {
    const i = clamp(index, 0, COUNT - 1);
    if (i === shown) return;
    shown = i;
    h.onShow(i);
  };
  /** put a game on; `cut` skips the flight */
  const show = (index: number, cut: boolean) => {
    const next = stage(index);
    if (next.spec.scene && !gl.ready(next.spec.id)) return false;
    runIn(next, h.still || motion.paused ? 4 : 0.7);
    if (!now || cut) {
      now = next;
      morph = 1;
      paint(now);
    } else {
      const old = now.game.hero;
      gl.flip();
      now = next;
      paint(now);
      gl.pair(old, now.game.hero, rnd);
      morph = 0;
    }
    // the river between the sections is not a game: nothing to say about it
    if (index >= 0 && index < COUNT) h.onSize(next.grid.cols, next.grid.rows);
    else h.onSize(0, 0);
    tell(index);
    return true;
  };

  const spot = (i: number) => y0 + ((i + 0.5) / COUNT) * hold;
  /** which game belongs to this scroll position; −1 and COUNT are the river */
  const wanted = (s: number) => {
    if (h.still) return chosen;
    const vh = h.screen.clientHeight;
    if (s < y0 - vh * 0.42) return -1;
    if (s > y0 + hold + vh * 0.16) return COUNT;
    return Math.floor(clamp((s - y0) / hold, 0, 0.9999) * COUNT);
  };

  measure();
  const later = () => {
    off2?.();
    off2 = motion.after(120, () => {
      measure();
      if (h.still) draw();
    });
  };
  let off2: (() => void) | null = null;
  const ro = new ResizeObserver(later);
  ro.observe(document.body);
  ro.observe(h.screen);
  // the character set may have been painted before the face arrived
  if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => {
    sized = '';
    gl.forget();
    measure();
    if (h.still) draw();
  });

  let told = false;
  const up = () => {
    if (told) return gl.up();
    const ok = gl.up();
    if (ok || gl.broken) {
      told = true;
      h.onReady(ok);
    }
    return ok;
  };
  // the engine gets ready in small steps while the reader is still; if they are nearly here, right away
  const soon = () => h.screen.getBoundingClientRect().top < window.innerHeight * 1.4;
  let off3 = () => {};
  const steps = [
    () => up() || gl.broken,
    () => (gl.paintLarge(), true),
    // the first draw is the slow one: do it out of sight
    () => {
      if (!h.still && !now && !gl.broken) {
        show(wanted(window.scrollY), true);
        gl.render(1, 0, 0, 0);
      }
      return true;
    },
  ];
  const prepare = () => {
    if (steps[0]()) steps.shift();
    if (steps.length) off3 = motion.whenQuiet(prepare, soon);
  };
  off3 = motion.whenQuiet(prepare, soon);
  const draw = () => {
    if (!up()) return void (gl.broken || motion.after(120, draw));
    const want = wanted(window.scrollY);
    if (!now || now.index !== want) if (!show(want, true)) return void motion.after(120, draw);
    gl.render(1, 0, 0, 0);
  };

  const off = h.still
    ? () => {}
    : motion.register(
        (f) => {
          if (gl.lost || !up()) return;
          const t = f.now / 1000;
          const dt = last ? Math.min(0.05, t - last) : 1 / 60;
          last = t;
          if (f.quality !== quality) {
            quality = f.quality;
            measure();
          }
          const want = wanted(f.scrollY);
          if (!now) show(want, true);
          else if (want !== now.index && morph >= 1) show(want, f.paused);
          if (!now) return;
          if (hop >= 0) {
            if (want === hop) hop = -1;
            else if (!smoother.moving) smoother.go(spot(hop));
          }
          const hand = t < handUntil;
          const run = !f.paused || hand;
          const { cols, rows } = now.grid;
          if (keys.size) {
            handUntil = t + 3;
            cursor.x = clamp(cursor.x + ((keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0)) * dt * 0.95);
            cursor.y = clamp(cursor.y + ((keys.has('d') ? 1 : 0) - (keys.has('u') ? 1 : 0)) * dt * 1.2);
          }
          if (morph < 1) {
            // a reader already on the way to the next game does not wait for this one
            morph = Math.min(1, morph + (dt / MORPH) * (want !== now.index ? 2.6 : 1));
          } else if (run) {
            now.game.step(dt, { x: cursor.x * cols, y: cursor.y * rows, hand, fire: hand && fire, held });
            fire = false;
            for (const s of now.game.shocks.splice(0)) gl.shock(s);
            if (now.game.won) {
              now.game.won = false;
              if (hand && now.index < COUNT - 1) hop = now.index + 1;
            }
            paint(now);
          }
          lean += (clamp(f.scrollVel / 40, -70, 70) * (run ? 1 : 0) - lean) * (1 - Math.exp(-dt * 9));
          if (Math.abs(lean) < 0.3) lean = 0;
          gl.render(morph, now.game.t + (f.paused ? 0 : t % 100), run ? dt : 0, lean);
        },
        { hz: 120, el: h.screen, margin: 60, onScroll: true, label: 'games' },
      );

  if (import.meta.env.DEV) Object.assign(window, { __reel: () => ({ now, cursor, morph, hand: last < handUntil }) });

  const point = (e: PointerEvent) => {
    const b = h.field.getBoundingClientRect();
    cursor.x = clamp((e.clientX - b.left) / b.width);
    cursor.y = clamp((e.clientY - b.top) / b.height);
  };
  const onMove = (e: PointerEvent) => {
    // the page moving under a resting pointer is not a player
    if (e.pointerType === 'mouse' && !e.movementX && !e.movementY) return;
    point(e);
    handUntil = Math.max(handUntil, motion.frame.now / 1000 + 1.6);
  };
  const onDown = (e: PointerEvent) => {
    if (e.button) return;
    point(e);
    fire = held = true;
    handUntil = motion.frame.now / 1000 + 5;
  };
  const onUp = () => {
    held = false;
  };
  const stay = () => {
    hop = -1;
  };
  window.addEventListener('wheel', stay, { passive: true });
  window.addEventListener('touchmove', stay, { passive: true });
  const NAME: Record<string, string> = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'u', w: 'u', W: 'u', ArrowDown: 'd', s: 'd', S: 'd' };
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') return h.field.blur();
    const k = NAME[e.key];
    if (!k && e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (e.type === 'keyup') {
      if (k) keys.delete(k);
      else held = false;
      return;
    }
    handUntil = motion.frame.now / 1000 + 5;
    if (k) keys.add(k);
    else if (!e.repeat) fire = held = true;
  };
  const onBlur = () => {
    keys.clear();
    held = false;
  };
  if (!h.still) {
    h.field.addEventListener('pointermove', onMove);
    h.field.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    h.field.addEventListener('keydown', onKey);
    h.field.addEventListener('keyup', onKey);
    h.field.addEventListener('blur', onBlur);
  } else draw();

  return {
    go(i) {
      chosen = i;
      if (h.still) draw();
      else smoother.go(spot(i));
    },
    recolour() {
      recolour();
      if (h.still) draw();
    },
    dispose() {
      off();
      off2?.();
      off3();
      ro.disconnect();
      h.field.removeEventListener('pointermove', onMove);
      h.field.removeEventListener('pointerdown', onDown);
      window.removeEventListener('wheel', stay);
      window.removeEventListener('touchmove', stay);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      h.field.removeEventListener('keydown', onKey);
      h.field.removeEventListener('keyup', onKey);
      h.field.removeEventListener('blur', onBlur);
      gl.dispose();
    },
  };
}

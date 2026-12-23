// One requestAnimationFrame loop for the whole page.
//
// Every moving thing registers a task. A task has a target rate (hz), optionally an element whose
// visibility gates it, and a flag saying whether it is ambient (stops under reduced motion or the global
// pause) or scroll/user driven (always allowed to respond). The loop only runs while at least one task
// is eligible, and sleeps otherwise. Scroll, pointer and visibility are read once per frame here and
// handed to every task through `Frame`.

import { prefersReducedMotion } from '../hooks/useReducedMotion';
import { PerformanceMonitor } from './PerformanceMonitor';
import { smoother } from './Smoother';

export interface PointerState {
  /** client px */
  x: number;
  y: number;
  /** smoothed px/s */
  vx: number;
  vy: number;
  inside: boolean;
  touch: boolean;
  /** ms timestamp of the last movement */
  lastMove: number;
}

export interface Frame {
  now: number;
  /** seconds since the engine started */
  t: number;
  /** seconds since the previous frame, clamped */
  dt: number;
  scrollY: number;
  prevScrollY: number;
  scrollDir: -1 | 0 | 1;
  /** smoothed px/s, signed */
  scrollVel: number;
  scrollChanged: boolean;
  vw: number;
  vh: number;
  pointer: PointerState;
  hidden: boolean;
  reduced: boolean;
  paused: boolean;
  quality: number;
  /** frame counter */
  n: number;
}

export interface TaskOpts {
  /** target rate; every frame by default */
  hz?: number;
  /** the task only runs while this element is on (or near) screen */
  el?: Element | null;
  /** IntersectionObserver rootMargin */
  margin?: number;
  /** stops under reduced motion and the global pause. Scroll-driven and user-driven tasks leave this false. */
  ambient?: boolean;
  /** also runs on a frame where scroll moved, even if its own interval has not elapsed */
  onScroll?: boolean;
  /** simulation clock: called once per elapsed 1/hz of real time (catching up, at most 4), not once per frame */
  fixed?: boolean;
  label?: string;
}

interface Task {
  fn: (f: Frame, dt: number) => void;
  hz: number;
  interval: number;
  last: number;
  visible: boolean;
  hasEl: boolean;
  ambient: boolean;
  onScroll: boolean;
  fixed: boolean;
  acc: number;
  label: string;
  io: IntersectionObserver | null;
  runs: number;
  ms: number;
}

interface Timer {
  at: number;
  fn: () => void;
}

const PAUSE_KEY = 'motion-paused';

class Engine {
  readonly perf = new PerformanceMonitor();
  readonly frame: Frame;
  private tasks = new Set<Task>();
  private timers: Timer[] = [];
  private raf = 0;
  private t0 = performance.now();
  private lastNow = 0;
  private listeners = new Set<() => void>();
  private started = false;
  private lastPx = 0;
  private lastPy = 0;
  private lastPt = 0;
  /** the last time anybody did anything; the opening counts as company */
  private touched = performance.now() + 4000;

  constructor() {
    this.frame = {
      now: 0,
      t: 0,
      dt: 1 / 60,
      scrollY: 0,
      prevScrollY: 0,
      scrollDir: 0,
      scrollVel: 0,
      scrollChanged: false,
      vw: 0,
      vh: 0,
      pointer: { x: -1, y: -1, vx: 0, vy: 0, inside: false, touch: false, lastMove: 0 },
      hidden: false,
      reduced: false,
      paused: false,
      quality: 3,
      n: 0,
    };
  }

  private start() {
    if (this.started) return;
    this.started = true;
    const f = this.frame;
    f.scrollY = f.prevScrollY = window.scrollY;
    f.vw = window.innerWidth;
    f.vh = window.innerHeight;
    f.hidden = document.hidden;
    f.reduced = prefersReducedMotion();
    try {
      f.paused = localStorage.getItem(PAUSE_KEY) === '1';
    } catch {
      /* ignore */
    }
    document.documentElement.dataset.motion = f.paused ? 'paused' : 'on';
    smoother.attach(this.wake, () => f.reduced);
    window.addEventListener('scroll', this.touch, { passive: true });
    window.addEventListener('keydown', this.touch, { passive: true });
    window.addEventListener('resize', this.onResize, { passive: true });
    document.addEventListener('visibilitychange', this.onVis);
    window.addEventListener('pointermove', this.onPointer, { passive: true });
    window.addEventListener('pointerdown', this.onPointer, { passive: true });
    document.documentElement.addEventListener('pointerleave', this.onLeave);
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => {
      f.reduced = prefersReducedMotion();
      this.wake();
    });
  }

  private onResize = () => {
    this.frame.vw = window.innerWidth;
    this.frame.vh = window.innerHeight;
    this.wake();
  };
  private onVis = () => {
    this.frame.hidden = document.hidden;
    if (!document.hidden) this.lastNow = 0; // do not count the time away as one long frame
    this.wake();
  };
  private onPointer = (e: PointerEvent) => {
    const p = this.frame.pointer;
    p.x = e.clientX;
    p.y = e.clientY;
    p.inside = true;
    p.touch = e.pointerType === 'touch';
    p.lastMove = performance.now();
    this.touch();
  };
  private onLeave = () => {
    this.frame.pointer.inside = false;
    this.wake();
  };

  /** somebody is here: every frame counts */
  touch = () => {
    this.touched = Math.max(this.touched, performance.now());
    this.wake();
  };

  /** (re)arm the loop */
  wake = () => {
    if (!this.raf && !this.frame.hidden) this.raf = requestAnimationFrame(this.loop);
  };

  private eligible(t: Task, f: Frame) {
    if (f.hidden) return false;
    if (t.hasEl && !t.visible) return false;
    if (t.ambient && (f.reduced || f.paused)) return false;
    return true;
  }

  private loop = (now: number) => {
    this.raf = 0;
    // left alone, a fast display (over about 100 Hz) is served every other frame: what drifts by itself drifts slowly
    if (now - this.touched > 700 && now - this.lastNow < 9.4) {
      this.raf = requestAnimationFrame(this.loop);
      return;
    }
    const f = this.frame;
    const rawDt = this.lastNow ? now - this.lastNow : 16.7;
    this.lastNow = now;
    f.now = now;
    f.t = (now - this.t0) / 1000;
    f.dt = Math.min(0.1, rawDt / 1000);
    f.n++;
    // the glide moves the page first, so every task of this frame draws for the position the frame will show
    const gliding = smoother.step(f.dt);
    f.prevScrollY = f.scrollY;
    f.scrollY = window.scrollY;
    const dy = f.scrollY - f.prevScrollY;
    f.scrollChanged = dy !== 0;
    f.scrollDir = dy > 0 ? 1 : dy < 0 ? -1 : 0;
    const k = 1 - Math.exp(-f.dt * 9);
    f.scrollVel += ((dy / Math.max(f.dt, 1e-3)) - f.scrollVel) * k;
    if (Math.abs(f.scrollVel) < 1) f.scrollVel = 0;
    const p = f.pointer;
    const pdt = Math.max(1e-3, (now - this.lastPt) / 1000);
    if (this.lastPt) {
      p.vx += (((p.x - this.lastPx) / pdt) - p.vx) * k;
      p.vy += (((p.y - this.lastPy) / pdt) - p.vy) * k;
    }
    this.lastPx = p.x;
    this.lastPy = p.y;
    this.lastPt = now;
    f.quality = this.perf.quality;

    const w0 = performance.now();
    // one-shot timers
    if (this.timers.length) {
      const due = this.timers.filter((x) => x.at <= now);
      if (due.length) {
        this.timers = this.timers.filter((x) => x.at > now);
        for (const x of due) x.fn();
      }
    }
    let live = gliding || this.timers.length > 0;
    for (const t of this.tasks) {
      if (!this.eligible(t, f)) continue;
      live = true;
      if (t.fixed) {
        t.acc = Math.min(t.acc + rawDt, t.interval * 4);
        const s0 = performance.now();
        let n = 0;
        while (t.acc >= t.interval && n < 4) {
          t.fn(f, t.interval / 1000);
          t.acc -= t.interval;
          n++;
        }
        if (n) {
          t.ms += performance.now() - s0;
          t.runs += n;
        }
        continue;
      }
      const since = now - t.last;
      if (since >= t.interval - 1.6 || (t.onScroll && f.scrollChanged)) {
        const s = performance.now();
        t.fn(f, since / 1000);
        t.ms += performance.now() - s;
        t.runs++;
        t.last = now;
      }
    }
    this.perf.sample(rawDt, performance.now() - w0, now);
    if (live) this.raf = requestAnimationFrame(this.loop);
  };

  /** Register a task. Returns the unsubscribe function. */
  register(fn: Task['fn'], o: TaskOpts = {}): () => void {
    this.start();
    const hz = o.hz ?? 60;
    const t: Task = {
      fn,
      hz,
      interval: 1000 / hz,
      last: 0,
      visible: !o.el,
      hasEl: !!o.el,
      ambient: !!o.ambient,
      onScroll: !!o.onScroll,
      fixed: !!o.fixed,
      acc: 0,
      label: o.label ?? 'task',
      io: null,
      runs: 0,
      ms: 0,
    };
    if (o.el) {
      const m = o.margin ?? 160;
      t.io = new IntersectionObserver(
        ([e]) => {
          const was = t.visible;
          t.visible = e.isIntersecting;
          if (t.visible && !was) {
            t.last = 0;
            t.acc = 0;
            this.wake();
          }
        },
        { rootMargin: `${m}px 0px ${m}px 0px` },
      );
      t.io.observe(o.el);
    }
    this.tasks.add(t);
    this.wake();
    return () => {
      t.io?.disconnect();
      this.tasks.delete(t);
    };
  }

  /** One-shot, run from the shared loop (no stray timers). */
  after(ms: number, fn: () => void): () => void {
    this.start();
    const x: Timer = { at: performance.now() + ms, fn };
    this.timers.push(x);
    this.wake();
    return () => {
      this.timers = this.timers.filter((y) => y !== x);
    };
  }

  /**
   * Heavy preparation goes where nobody feels it: runs `fn` once the page has not been touched for a moment, or at
   * once when `urgent` says it cannot wait any longer.
   */
  whenQuiet(fn: () => void, urgent: () => boolean = () => false): () => void {
    let off = () => {};
    const look = () => {
      if (performance.now() - this.touched > 260 || urgent()) fn();
      else off = this.after(90, look);
    };
    off = this.after(0, look);
    return () => off();
  }

  get paused() {
    return this.frame.paused;
  }
  setPaused(p: boolean) {
    this.start();
    this.frame.paused = p;
    document.documentElement.dataset.motion = p ? 'paused' : 'on';
    try {
      localStorage.setItem(PAUSE_KEY, p ? '1' : '0');
    } catch {
      /* ignore */
    }
    this.listeners.forEach((l) => l());
    this.wake();
  }
  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };

  stats() {
    return {
      ...this.perf.report(),
      tasks: [...this.tasks].map((t) => ({ label: t.label, hz: t.hz, visible: t.visible, runs: t.runs, msPerRun: t.runs ? +(t.ms / t.runs).toFixed(3) : 0 })),
    };
  }
}

export const motion = new Engine();

if (import.meta.env.DEV || /[?&]perf\b/.test(window.location.search)) {
  (window as unknown as { __motion: Engine }).__motion = motion;
}

// What every picture on the builds stage shares: a canvas that fills its box, the colours of the surface it
// sits on, and square halftone dots in the same cut as the hero print.

import { useCallback, useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { cssVar, useTheme } from '../../hooks/useTheme';

/** props of the three live pictures */
export interface LiveProps {
  /** on screen, in a visible tab */
  active: boolean;
  /** reduced motion or the global pause: show one finished frame, move only when a person asks */
  still: boolean;
  /** what the preview is and is not */
  honesty: string;
}

export interface Ink {
  fg: string;
  fg2: string;
  fg3: string;
  rule: string;
  accent: string;
  lime: string;
  bad: string;
  bg: string;
}
export type Ctx = CanvasRenderingContext2D;
/** `stamp` changes with size, resolution and polarity: the key for anything drawn once and kept */
export type Draw = (g: Ctx, w: number, h: number, ink: Ink, stamp: string) => void;

const readInk = (el: Element): Ink => ({
  fg: cssVar('--fg', el),
  fg2: cssVar('--fg-2', el),
  fg3: cssVar('--fg-3', el),
  rule: cssVar('--rule-strong', el),
  accent: cssVar('--accent', el),
  lime: cssVar('--lime', el),
  bad: cssVar('--bad', el),
  bg: cssVar('--bg-2', el),
});

const dprOf = () => Math.min(window.devicePixelRatio || 1, 2);

/** The canvas is absolutely placed inside `box`, so nothing it does can move the page. */
export function useStageCanvas(draw: Draw): { box: RefObject<HTMLDivElement | null>; cv: RefObject<HTMLCanvasElement | null>; paint: () => void } {
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const ink = useRef<Ink | null>(null);
  const size = useRef({ w: 0, h: 0 });
  const latest = useRef(draw);
  const [theme] = useTheme();

  const paint = useCallback(() => {
    const c = cv.current;
    const { w, h } = size.current;
    if (!c || !w || !h) return;
    ink.current ??= readInk(c);
    const dpr = dprOf();
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, w, h);
    latest.current(g, w, h, ink.current, `${w}x${h}@${dpr}${ink.current.fg}`);
  }, []);

  useEffect(() => {
    latest.current = draw;
  });
  useEffect(() => {
    ink.current = null;
    paint();
  }, [theme, paint]);
  useEffect(() => {
    const el = box.current;
    const c = cv.current;
    if (!el || !c) return;
    const fit = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w === size.current.w && h === size.current.h) return;
      size.current = { w, h };
      c.width = Math.round(w * dprOf());
      c.height = Math.round(h * dprOf());
      paint();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => ro.disconnect();
  }, [paint]);

  return { box, cv, paint };
}

export interface Layer {
  stamp: string;
  el: HTMLCanvasElement | null;
}
/** draws a layer once per size and polarity, then stamps it every frame */
export function stampLayer(g: Ctx, layer: Layer, stamp: string, w: number, h: number, draw: (g: Ctx) => void): void {
  if (!layer.el || layer.stamp !== stamp) {
    const dpr = dprOf();
    layer.el = document.createElement('canvas');
    layer.el.width = Math.round(w * dpr);
    layer.el.height = Math.round(h * dpr);
    const lg = layer.el.getContext('2d')!;
    lg.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(lg);
    layer.stamp = stamp;
  }
  g.drawImage(layer.el, 0, 0, w, h);
}
export const newLayer = (): Layer => ({ stamp: '', el: null });

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** one square dot of the print, on tile (i, j) of pitch `p`: `tone` 0..1 is the share of the tile it covers */
export function dot(g: Ctx, i: number, j: number, p: number, tone: number): void {
  if (tone <= 0.01) return;
  if (tone > 0.78) {
    // the darkest steps close up sideways first, into ruled lines, and only then altogether
    g.fillRect(i * p, j * p, p, tone > 0.94 ? p : p - 1);
    return;
  }
  // sizes are whole pixels; an ordered dither chooses between neighbours so ramps do not band
  const s = Math.min(p - 1, Math.floor(Math.sqrt(tone) * p + (BAYER[(j & 3) * 4 + (i & 3)] + 0.5) / 16));
  if (s > 0) g.fillRect(i * p + ((p - s) >> 1), j * p + ((p - s) >> 1), s, s);
}

/** dots over the rectangle; `tone(x, y)` is asked at the centre of each tile, in css pixels */
export function halftone(g: Ctx, x0: number, y0: number, x1: number, y1: number, p: number, tone: (x: number, y: number) => number): void {
  for (let j = Math.floor(y0 / p); j * p < y1; j++) {
    for (let i = Math.floor(x0 / p); i * p < x1; i++) dot(g, i, j, p, tone((i + 0.5) * p, (j + 0.5) * p));
  }
}

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    useCallback(
      (cb: () => void) => {
        const m = window.matchMedia(query);
        m.addEventListener('change', cb);
        return () => m.removeEventListener('change', cb);
      },
      [query],
    ),
    () => window.matchMedia(query).matches,
    () => false,
  );
}

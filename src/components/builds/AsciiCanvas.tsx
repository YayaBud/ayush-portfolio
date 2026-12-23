import { useEffect, useRef, useState } from 'react';
import { cssVar, useTheme } from '../../hooks/useTheme';

export interface Palette {
  fg: string;
  fg2: string;
  fg3: string;
  rule: string;
  accent: string;
  bad: string;
  good: string;
  review: string;
  bg: string;
}

interface Props {
  cols: number;
  rows: number;
  cellH?: number;
  /** bump to request a redraw */
  version: number;
  label: string;
  draw: (g: CanvasRenderingContext2D, cw: number, ch: number, p: Palette) => void;
  onCell?: (x: number, y: number) => void;
}

const FONT = '"Geist Mono Variable", ui-monospace, Menlo, Consolas, monospace';
export const fontFor = (px: number, weight = 400) => `${weight} ${px}px ${FONT}`;

/** A character grid on a canvas: crisp at any DPR, one draw call per change, no DOM per cell. */
export function AsciiCanvas({ cols, rows, cellH = 18, version, label, draw, onCell }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [w, setW] = useState(0);
  const [theme] = useTheme();

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const c = cv.current;
    const host = wrap.current;
    if (!c || !host || !w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const h = rows * cellH;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const p: Palette = {
      fg: cssVar('--fg', host),
      fg2: cssVar('--fg-2', host),
      fg3: cssVar('--fg-3', host),
      rule: cssVar('--rule', host),
      accent: cssVar('--accent', host),
      bad: cssVar('--bad', host),
      good: cssVar('--good', host),
      review: cssVar('--review-ink', host) || cssVar('--review', host),
      bg: cssVar('--bg', host),
    };
    draw(g, w / cols, cellH, p);
  }, [version, w, theme, cols, rows, cellH, draw]);

  return (
    <div ref={wrap} className="asc" style={{ height: rows * cellH }}>
      <canvas
        ref={cv}
        role="img"
        aria-label={label}
        style={{ width: w, height: rows * cellH, cursor: onCell ? 'pointer' : undefined }}
        onPointerDown={
          onCell
            ? (e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const x = Math.floor(((e.clientX - r.left) / r.width) * cols);
                const y = Math.floor(((e.clientY - r.top) / r.height) * rows);
                if (x >= 0 && y >= 0 && x < cols && y < rows) onCell(x, y);
              }
            : undefined
        }
      />
    </div>
  );
}

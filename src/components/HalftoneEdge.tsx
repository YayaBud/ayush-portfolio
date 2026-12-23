import { useEffect, useRef } from 'react';
import { fbm, hash2, smoothstep } from '../lib/rng';
import { cssVar, useTheme } from '../hooks/useTheme';
import './HalftoneEdge.css';

/**
 * Dithered seam between a paper section and an instrument section.
 * The dark surface grows out of square pixels instead of ending on a ruled line, echoing the hero print.
 * `top`: protrudes upward into the section above. `bottom`: protrudes downward into the section below.
 */
export function HalftoneEdge({ side, seed = 1 }: { side: 'top' | 'bottom'; seed?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [theme] = useTheme();

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const draw = () => {
      const W = c.clientWidth;
      const H = c.clientHeight;
      if (!W || !H) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
      const g = c.getContext('2d')!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      g.fillStyle = cssVar('--instrument');
      const cell = W < 700 ? 3 : 4;
      const cols = Math.ceil(W / cell);
      const rows = Math.ceil(H / cell);
      g.beginPath();
      for (let j = 0; j < rows; j++) {
        // s: 0 at the paper side, 1 at the dark side
        const s = side === 'top' ? (j + 0.5) / rows : 1 - (j + 0.5) / rows;
        for (let i = 0; i < cols; i++) {
          const prof = 0.28 + 0.5 * fbm(i * 0.035 + seed * 9, 4.2, seed, 3);
          const p = smoothstep(prof - 0.3, prof + 0.2, s);
          if (p <= 0) continue;
          if (hash2(i, j, seed) > Math.pow(p, 0.8)) continue;
          const sz = cell * (0.55 + 0.45 * p);
          g.rect(i * cell + (cell - sz) / 2, j * cell + (cell - sz) / 2, sz, sz);
        }
      }
      g.fill();
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(c);
    return () => ro.disconnect();
  }, [side, seed, theme]);

  return <canvas ref={ref} className={`edge edge--${side}`} aria-hidden="true" />;
}

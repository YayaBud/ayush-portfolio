import { useEffect, useRef } from 'react';
import { valueNoise } from '../lib/rng';
import { cssVar, useTheme } from '../hooks/useTheme';

/** A half iris rising from the footer edge: the hero's halftone motif, restrained to one shape. */
export function ClosingMotif() {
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
      g.fillStyle = cssVar('--lime', c);
      const R = Math.min(W * 0.2, H * 1.25);
      const cx = W * 0.865;
      const cy = H + R * 0.1;
      const p = W < 700 ? 4 : 5;
      const h = p / Math.SQRT2;
      g.beginPath();
      for (let i = -Math.ceil(W / h); i <= Math.ceil(W / h); i++) {
        for (let j = 0; j <= Math.ceil((W + H) / h); j++) {
          const X = (i + j) * h;
          const Y = (j - i) * h;
          if (X < 0 || X > W || Y < 0 || Y > H) continue;
          const dx = X - cx;
          const dy = Y - cy;
          const r = Math.hypot(dx, dy) / R;
          if (r > 1.04) continue;
          const th = Math.atan2(dy, dx);
          let d: number;
          if (r < 0.3) d = 1;
          else if (r < 0.93) d = 0.34 + 0.5 * valueNoise(th * 22, r * 6, 5) * (1 - 0.35 * r);
          else d = 0.95;
          // soft limb, then nothing
          d *= 1 - Math.max(0, (r - 0.96) / 0.08);
          // highlight window, upper-left of the pupil
          if (Math.hypot(dx + R * 0.38, dy + R * 0.3) < R * 0.09) d = 0.05;
          if (d < 0.04) continue;
          const rad = p * 0.5 * Math.sqrt(d) * 1.15;
          g.moveTo(X + rad, Y);
          g.arc(X, Y, rad, 0, 6.2832);
        }
      }
      g.globalAlpha = 0.92;
      g.fill();
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(c);
    return () => ro.disconnect();
  }, [theme]);

  return <canvas ref={ref} className="motif" aria-hidden="true" />;
}

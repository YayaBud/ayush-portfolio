// Changing what a stage shows: the old picture comes apart in blocks that shrink and drop, from the row that was
// chosen outwards, and the new one is already there behind it.

import { motion } from './MotionEngine';
import { layoutBox } from './measure';
import { clamp, hash2 } from '../lib/rng';

const MS = 640;

/** photograph the picture inside `host` before it is replaced */
export function grab(host: HTMLElement): HTMLCanvasElement | null {
  const pic = host.querySelector<HTMLElement>('.stage__pic');
  if (!pic || motion.frame.reduced || motion.paused) return null;
  const shot = document.createElement('canvas');
  const at = layoutBox(pic, host);
  shot.width = Math.max(1, at.w);
  shot.height = Math.max(1, at.h);
  const g = shot.getContext('2d')!;
  g.fillStyle = getComputedStyle(pic.closest('.stage')!).backgroundColor;
  g.fillRect(0, 0, shot.width, shot.height);
  for (const c of pic.querySelectorAll('canvas')) {
    if (!c.width || !c.height) continue;
    const b = layoutBox(c, host);
    g.drawImage(c, b.x - at.x, b.y - at.y, b.w, b.h);
  }
  shot.dataset.x = String(at.x);
  shot.dataset.y = String(at.y);
  return shot;
}

/** play the photograph out over the new picture; `from` is where the change came from, 0..1 of the height */
export function scatter(host: HTMLElement, shot: HTMLCanvasElement, from: number): () => void {
  const c = document.createElement('canvas');
  c.className = 'swapc';
  c.width = shot.width;
  c.height = shot.height;
  c.style.cssText = `left:${shot.dataset.x}px;top:${shot.dataset.y}px;width:${shot.width}px;height:${shot.height}px`;
  host.append(c);
  const g = c.getContext('2d')!;
  const S = 20;
  const cols = Math.ceil(c.width / S);
  const rows = Math.ceil(c.height / S);
  let t = 0;
  const paint = () => {
    g.clearRect(0, 0, c.width, c.height);
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const d = Math.hypot(x / cols, (y / rows - from) * 0.7);
        const p = clamp((t - d * 0.52 - hash2(x, y, 4) * 0.16) / 0.3);
        if (p >= 1) continue;
        const k = 1 - p * p;
        const w = S * k;
        g.drawImage(shot, x * S, y * S, S, S, x * S + (S - w) / 2 + p * 14, y * S + (S - w) / 2 + p * p * 46, w + 0.4, w + 0.4);
      }
  };
  paint();
  const off = motion.register(
    (f) => {
      t += (f.dt * 1000) / MS;
      if (t >= 1.05) return stop();
      paint();
    },
    { hz: 120, label: 'pixel-swap' },
  );
  const stop = () => {
    off();
    c.remove();
  };
  return stop;
}

// An eyeball as a cloud of dots, in 3D. Unit: the eyeball's radius. The optical axis is +z (towards what it looks
// at). Every part is its own layer, so the eye can be taken apart along that axis. Pure and seeded.
//
// Point layout (13 floats): x y z layer | nx ny nz tone | seed size slotX slotY | landing
//   tone     0 = lets the ground through, 1 = prints solid
//   slot     where this dot lands in the scan (screen px), and `landing` when (share of the flight); 0 = it does not

import { clamp, fbm, hash2, lerp, mulberry32, smoothstep, type Rng } from '../lib/rng';
import type { Slot } from '../motion/landing';
import { landsAt } from '../motion/landing';
import { COLS } from '../simulations/retinalField';

export const STRIDE = 13;
export const LAYER = { sclera: 0, vessel: 1, iris: 2, cornea: 3, lens: 4, vitreous: 5, retina: 6, stalk: 7, ray: 8 } as const;

/** shared with the shader: plane and radius of the opening behind the iris, and of the iris itself */
export const EYE = { openZ: 0.8, openR: 0.6, irisR: 0.605, pupil: 0.27, lensZ: 0.5, backZ: -0.95, rayZ: 3.3 } as const;

type V = [number, number, number];
const norm = (v: V): V => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

export interface EyeCloud {
  data: Float32Array;
  n: number;
}

export function buildEye(detail: number, slots: Slot[], box: { x: number; y: number; w: number; h: number }, seed = 11): EyeCloud {
  const rnd: Rng = mulberry32(seed * 101);
  const out: number[] = [];
  const put = (p: V, layer: number, n: V, tone: number, size: number, slot: Slot | null = null) => {
    out.push(p[0], p[1], p[2], layer, n[0], n[1], n[2], clamp(tone), rnd(), size, slot ? box.x + slot.fx * box.w : 0, slot ? box.y + slot.fy * box.h : 0, slot ? landsAt(slot) : 0);
  };
  const count = (n: number) => Math.round(n * detail);
  // vessels keep their full length on a small screen; they are drawn with fewer dots instead
  const thin = Math.min(1, 0.42 + 0.58 * detail);

  // ── the white: an even spiral of dots over the sphere, open at the front ──
  const front = Math.sqrt(1 - EYE.openR ** 2);
  const N = count(23000);
  for (let i = 0; i < N; i++) {
    const z = 1 - (2 * (i + 0.5)) / N;
    if (z > front) continue;
    const r = Math.sqrt(1 - z * z);
    const a = i * 2.399963;
    const p: V = [Math.cos(a) * r, Math.sin(a) * r, z];
    const mottle = fbm(p[0] * 2.2 + 7, p[1] * 2.2 + p[2] * 1.7, seed, 3) - 0.5;
    // it darkens towards the rim of the opening, where the iris sits in it
    put(p, LAYER.sclera, p, 0.12 + 0.22 * mottle + 0.5 * smoothstep(front - 0.16, front, z), 1.5);
  }

  // ── vessels on the white: they come from behind and thin out towards the iris ──
  const walk = (p0: V, dir: V, len: number, w: number, depth: number) => {
    let p = p0;
    let d = dir;
    for (let i = 0; i < len; i++) {
      const j: V = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5];
      d = norm([d[0] + j[0] * 0.62, d[1] + j[1] * 0.62, d[2] + j[2] * 0.62 + 0.05]);
      const k = d[0] * p[0] + d[1] * p[1] + d[2] * p[2];
      d = norm([d[0] - k * p[0], d[1] - k * p[1], d[2] - k * p[2]]);
      p = norm([p[0] + d[0] * 0.013, p[1] + d[1] * 0.013, p[2] + d[2] * 0.013]);
      if (p[2] > front - 0.03) break;
      if (rnd() < thin) put([p[0] * 1.004, p[1] * 1.004, p[2] * 1.004], LAYER.vessel, p, 0.95, w);
      if (depth < 3 && rnd() < 0.045) walk(p, norm([d[0] + (rnd() - 0.5) * 1.7, d[1] + (rnd() - 0.5) * 1.7, d[2]]), Math.round(len * 0.55), w * 0.74, depth + 1);
    }
  };
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * 6.283 + rnd() * 0.3;
    const z = -0.35 + rnd() * 0.5;
    const r = Math.sqrt(1 - z * z);
    walk([Math.cos(a) * r, Math.sin(a) * r, z], [-Math.sin(a) * 0.4, Math.cos(a) * 0.4, 1], 80, 1.9, 0);
  }

  // ── iris: fibres, collarette, dark rim ──
  const I = count(11500);
  for (let i = 0; i < I; i++) {
    const a = rnd() * 6.283;
    const u = Math.sqrt(rnd() * 0.94 + 0.06);
    const f = lerp(EYE.pupil, EYE.irisR, (u - 0.24) / 0.76 < 0 ? 0 : (u - 0.24) / 0.76);
    const t = (f - EYE.pupil) / (EYE.irisR - EYE.pupil);
    const wob = a + 0.05 * Math.sin(t * 5 + a * 3);
    const fibre = fbm(wob * 26, t * 1.6, seed + 3, 2);
    const coarse = fbm(wob * 7, t * 2.4, seed + 5, 2);
    let tone = 0.1 + 1.25 * (fibre - 0.32) + 0.55 * (coarse - 0.4);
    tone += 0.75 * smoothstep(0.84, 0.99, t) + 0.5 * (1 - smoothstep(0, 0.09, t)) - 0.35 * Math.exp(-(((t - 0.36) / 0.05) ** 2));
    put([Math.cos(a) * f, Math.sin(a) * f, EYE.openZ], LAYER.iris, [0, 0, 1], tone, 1.55);
  }

  // ── cornea: a clear dome, only its curvature shows ──
  const C = count(1700);
  for (let i = 0; i < C; i++) {
    const c = 1 - ((i + 0.5) / C) * 0.46;
    const s = Math.sqrt(1 - c * c);
    const a = i * 2.399963;
    const n: V = [Math.cos(a) * s, Math.sin(a) * s, c];
    put([n[0] * 0.71, n[1] * 0.71, 0.43 + n[2] * 0.71], LAYER.cornea, n, 0.12 + 0.75 * smoothstep(0.7, 0.54, c), 1.2);
  }

  // ── lens ──
  const L = count(3000);
  for (let i = 0; i < L; i++) {
    const c = 1 - (2 * (i + 0.5)) / L;
    const s = Math.sqrt(1 - c * c);
    const a = i * 2.399963;
    const n: V = [Math.cos(a) * s, Math.sin(a) * s, c];
    put([n[0] * 0.4, n[1] * 0.4, EYE.lensZ + n[2] * 0.17], LAYER.lens, norm([n[0] * 0.5, n[1] * 0.5, n[2]]), 0.2 + 0.5 * (1 - Math.abs(c)), 1.35);
  }

  // ── what floats inside: passes the camera on the way in ──
  for (let i = 0, V = count(1500); i < V; i++) {
    const a = rnd() * 6.283;
    const r = 0.07 + 0.62 * Math.sqrt(rnd());
    put([Math.cos(a) * r, Math.sin(a) * r, lerp(-0.82, 0.62, rnd())], LAYER.vitreous, [0, 0, 1], 0.6, 1 + rnd());
  }

  // ── retina: the vessel tree on the inside of the back, leaving from the optic disc ──
  const retina: { p: V; tone: number; size: number }[] = [];
  const onBack = (x: number, y: number): V => [x, y, -Math.sqrt(Math.max(0.02, 0.9025 - x * x - y * y))];
  const disc: [number, number] = [-0.24, 0.03];
  const grow = (x: number, y: number, ang: number, len: number, w: number, depth: number) => {
    let a = ang;
    for (let i = 0; i < len; i++) {
      // the arcades bend around the middle of the field
      a += (rnd() - 0.5) * 0.17 - 0.006 * Math.sin(a) * Math.sign(x - disc[0] + 0.2);
      x += Math.cos(a) * 0.0075;
      y += Math.sin(a) * 0.0075;
      if (Math.hypot(x, y) > 0.86) return;
      if (rnd() < thin) for (let k = 0; k < (w > 1.6 ? 2 : 1); k++) retina.push({ p: onBack(x + (rnd() - 0.5) * 0.006 * w, y + (rnd() - 0.5) * 0.006 * w), tone: 1, size: 0.7 + w * 0.52 });
      if (depth < 4 && rnd() < 0.027) grow(x, y, a + (rnd() < 0.5 ? -1 : 1) * (0.45 + rnd() * 0.5), Math.round(len * 0.56), w * 0.66, depth + 1);
    }
  };
  for (const a of [0.95, -0.95, 0.42, -0.5, 2.25, -2.3, 2.9]) grow(disc[0], disc[1], a, 130, 2.3, 0);
  for (let i = 0, R = count(6500); i < R; i++) {
    const a = i * 2.399963;
    const r = 0.88 * Math.sqrt((i + 0.5) / R);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    const d = Math.hypot(x - disc[0], y - disc[1]);
    const v = fbm(x * 5 + 3, y * 5, seed + 9, 3);
    retina.push({ p: onBack(x, y), tone: d < 0.075 ? 1 : 0.25 + 0.5 * v, size: d < 0.075 ? 1.9 : 0.55 + 0.75 * v });
  }
  // each slot of the scan takes a dot from the same relative column, so the streams fan out and do not cross
  const taken = new Map<number, Slot>();
  if (slots.length) {
    const bins: number[][] = Array.from({ length: COLS }, () => []);
    const order = retina.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    for (const i of order) bins[clamp(Math.floor(((retina[i].p[0] + 0.88) / 1.76) * COLS), 0, COLS - 1)].push(i);
    for (const s of slots)
      for (let d = 0; d < COLS; d++) {
        const b = bins[s.col - d]?.length ? bins[s.col - d] : bins[s.col + d];
        if (b?.length) {
          taken.set(b.pop()!, s);
          break;
        }
      }
  }
  retina.forEach((r, i) => put(r.p, LAYER.retina, norm([-r.p[0], -r.p[1], -r.p[2]]), r.tone, r.size, taken.get(i) ?? null));

  // ── the nerve, and the four straight muscles that turn the eye ──
  for (let i = 0, S = count(2300); i < S; i++) {
    const v = rnd();
    const a = rnd() * 6.283;
    const r = 0.15 + 0.03 * Math.sin(v * 9);
    const n: V = [Math.cos(a), Math.sin(a), 0];
    put([-0.24 + n[0] * r - v * 0.16, 0.03 + n[1] * r - v * v * 0.1, -0.93 - v * 1.7], LAYER.stalk, n, 0.25 + 0.6 * hash2(Math.floor(a * 9), 3, seed), 1.35);
  }
  for (let m = 0; m < 4; m++) {
    const phi = m * 1.5708 + 0.12;
    const [cx, sx] = [Math.cos(phi), Math.sin(phi)];
    for (let i = 0, S = count(1150); i < S; i++) {
      const v = Math.sqrt(rnd());
      const u = rnd() - 0.5;
      const strand = hash2(Math.floor((u + 0.5) * 17), m, seed + 2);
      const w = lerp(0.62, 0.2, v) * u;
      const th = lerp(0.98, 2.0, Math.min(1, v / 0.52));
      const far = Math.max(0, (v - 0.52) / 0.48);
      const rad = 1.035 * Math.sin(th) * (1 - far) + 0.13 * far;
      const z = lerp(1.035 * Math.cos(th), -2.45, far);
      const p: V = [cx * rad - sx * w, sx * rad + cx * w, z];
      put(p, LAYER.stalk, norm([cx, sx, Math.cos(th) * (1 - far)]), 0.12 + 0.85 * strand, 1.4);
    }
  }

  // ── light: parallel rays that the lens gathers on the retina. (seed, radius, angle, speed) ──
  const lanes = 19;
  const per = Math.max(60, count(150));
  for (let lane = 0; lane < lanes; lane++) {
    const a = lane * 2.399963;
    const r = EYE.pupil * 0.88 * Math.sqrt((lane + 0.5) / lanes);
    const at = rnd();
    // evenly spaced, so a ray reads as a line; here and there a heavier dot shows that it moves
    for (let i = 0; i < per; i++) put([(at + i / per) % 1, r, a], LAYER.ray, [0, 0, 1], i % 11 === 0 ? 0.1 : 0.9, i % 11 === 0 ? 1.5 : 0.62);
  }
  return { data: Float32Array.from(out), n: out.length / STRIDE };
}

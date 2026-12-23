// Somebody made of characters: a small jointed figure, drawn stroke by stroke at any size, so the gladiators,
// the wanderer and his Sentinel, the townsfolk and the heroine are the same few lines in different clothes.

import { INK, type Cells } from './cells';
import { clamp, lerp, smoothstep } from '../lib/rng';

export interface Pose {
  /** gait phase, radians, and how much of a stride (0 stands still) */
  walk?: number;
  stride?: number;
  /** 0..1 through a blow; undefined at rest */
  swing?: number;
  /** how the arm travels in a blow */
  blow?: 'cut' | 'slam';
  lean?: number;
  crouch?: number;
  guard?: number;
  /** 0 up, 1 on the ground */
  fall?: number;
  lift?: number;
}
export interface Look {
  body: number;
  legs: number;
  skin?: number;
  head: string;
  headInk: number;
  weapon?: 'sword' | 'hammer' | 'long';
  weaponInk?: number;
  shield?: number;
  cape?: number;
  plume?: number;
  /** a skirt or coat below the hip */
  skirt?: number;
  bulk?: number;
  b?: number;
}

const FULL = '%#&#%@#';

/** one tapered stroke between two points in cells; `r` in rows */
export function limb(c: Cells, x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, ink: number, b = 1) {
  const asp = c.asp;
  const dx = (x1 - x0) / asp;
  const dy = y1 - y0;
  const len2 = dx * dx + dy * dy || 1e-6;
  const rm = Math.max(r0, r1);
  if (rm < 0.62) return c.line(x0, y0, x1, y1, ink, b);
  const lean = c.lean(x1 - x0, y1 - y0);
  for (let j = Math.floor(Math.min(y0, y1) - rm); j <= Math.max(y0, y1) + rm; j++)
    for (let i = Math.floor(Math.min(x0, x1) - rm * asp); i <= Math.max(x0, x1) + rm * asp; i++) {
      const px = (i + 0.5 - x0) / asp;
      const py = j + 0.5 - y0;
      const t = clamp((px * dx + py * dy) / len2);
      const ox = px - dx * t;
      const oy = py - dy * t;
      const d = Math.hypot(ox, oy) / lerp(r0, r1, t);
      if (d > 1) continue;
      // lit from the upper left
      const lit = clamp(0.72 - (ox + oy) / (rm * 2.6), 0.35, 1);
      c.ch(i, j, d > 0.72 && rm > 1.1 ? lean : FULL[(i * 3 + j * 5) % FULL.length], ink, b * lit);
    }
}

export interface Joints {
  head: { x: number; y: number };
  hand: { x: number; y: number };
  tip: { x: number; y: number };
}

/** `h` is the height in rows, (x, y) the ground between the feet, `f` 1 facing right, -1 left */
export function figure(c: Cells, x: number, y: number, h: number, f: number, p: Pose, l: Look): Joints {
  const asp = c.asp;
  const fall = p.fall ?? 0;
  const lift = p.lift ?? 0;
  const tilt = fall * 1.45 + (p.lean ?? 0) * 0.35;
  const [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
  // body units (1 = whole height) to cells; the whole figure tips backwards when it falls
  const at = (u: number, v: number) => ({ x: x + f * (u * ct - v * st * (fall ? 1 : -1)) * h * asp, y: y - (v * ct + u * st * (fall ? 1 : -0.4)) * h - lift * h });
  const b = l.b ?? 1;
  const k = l.bulk ?? 1;
  const s = p.stride ?? 0;
  const w = p.walk ?? 0;
  const cr = (p.crouch ?? 0) * 0.16 + Math.abs(Math.sin(w)) * 0.02 * s;
  const hip: [number, number] = [0, 0.5 - cr];
  const chest: [number, number] = [0.03 + (p.lean ?? 0) * 0.06, 0.78 - cr];
  const head: [number, number] = [0.05 + (p.lean ?? 0) * 0.09, 0.92 - cr];
  const R = (r: number) => r * h * k;
  const bone = (a: [number, number], d: [number, number], r0: number, r1: number, ink: number, bb = 1) => {
    const A = at(...a);
    const D = at(...d);
    limb(c, A.x, A.y, D.x, D.y, R(r0), R(r1), ink, b * bb);
  };
  const leg = (ph: number, bb: number) => {
    const foot: [number, number] = s > 0.02 ? [Math.sin(ph) * 0.2 * s, Math.max(0, Math.cos(ph)) * 0.13 * s] : [ph > 1 ? 0.1 : -0.1, 0];
    const mid: [number, number] = [(hip[0] + foot[0]) / 2 + 0.06 + cr * 0.6, (hip[1] + foot[1]) / 2 + 0.01];
    bone(hip, mid, 0.055, 0.045, l.legs, bb);
    bone(mid, foot, 0.045, 0.032, l.legs, bb);
    bone(foot, [foot[0] + 0.07, foot[1]], 0.03, 0.025, l.legs, bb);
  };
  // where the weapon arm is: held, wound up, thrown through
  const sw = p.swing;
  const wind = sw === undefined ? 0 : smoothstep(0, 0.32, sw) * (1 - smoothstep(0.32, 0.5, sw));
  const thru = sw === undefined ? 0 : smoothstep(0.34, 0.52, sw) * (1 - smoothstep(0.78, 1, sw));
  const slam = p.blow === 'slam';
  const rest = l.weapon === 'hammer' ? 2.1 : 0.95;
  const ang = rest + wind * (slam ? 1.1 : 1.5) - thru * (slam ? 2.9 : 2.1);
  const reach = 0.27 + thru * 0.1;
  const hand: [number, number] = [chest[0] + Math.cos(ang) * reach * 0.9, chest[1] - 0.02 + Math.sin(ang) * reach * 0.8 - (1 - wind - thru) * 0.1];
  const wa = ang + (l.weapon === 'hammer' ? 0.15 : 0.25) - thru * 0.5;
  const long = l.weapon === 'long' ? 0.72 : l.weapon === 'hammer' ? 0.52 : 0.46;
  const tip: [number, number] = [hand[0] + Math.cos(wa) * long, hand[1] + Math.sin(wa) * long];

  if (l.cape !== undefined) {
    const wave = Math.sin(w * 0.5 + 1) * 0.03 * (s + 0.3);
    bone([chest[0] - 0.05, chest[1] + 0.03], [-0.17 - s * 0.12 + wave, 0.42 - cr], 0.06, 0.1, l.cape, 0.8);
    bone([-0.17 - s * 0.12 + wave, 0.42 - cr], [-0.24 - s * 0.2 - wave, 0.16], 0.1, 0.12, l.cape, 0.65);
  }
  leg(w + 3.1416, 0.62);
  leg(w, 1);
  if (l.skirt !== undefined) {
    bone([hip[0], hip[1] + 0.04], [-0.03, 0.2], 0.075, 0.13, l.skirt, 0.9);
  }
  bone(hip, chest, 0.085, 0.105, l.body);
  // the other arm: a shield, or a fist
  const off: [number, number] = [chest[0] + 0.14 + (p.guard ?? 0) * 0.08, chest[1] - 0.16 + (p.guard ?? 0) * 0.1];
  if (l.shield !== undefined) {
    bone(chest, off, 0.035, 0.03, l.skin ?? l.body);
    const o = at(off[0] + 0.03, off[1]);
    limb(c, o.x, o.y - R(0.05), o.x, o.y + R(0.05), R(0.1), R(0.1), l.shield, b);
    c.ch(o.x, o.y, '●', INK.hot, b);
  }
  bone([chest[0], chest[1]], hand, 0.04, 0.032, l.skin ?? l.body);
  const H = at(...hand);
  const T = at(...tip);
  if (l.weapon) {
    const wi = l.weaponInk ?? INK.pale;
    c.line(H.x, H.y, T.x, T.y, l.weapon === 'hammer' ? INK.sand : wi, b);
    if (l.weapon === 'hammer') limb(c, T.x - f * R(0.05) * asp, T.y, T.x + f * R(0.05) * asp, T.y, Math.max(0.9, R(0.085)), Math.max(0.9, R(0.085)), wi, b);
  }
  // the head: a ring of the body's ink around one character, which is the one that matters
  const A = at(...head);
  const r = Math.max(0.5, R(0.075));
  if (r > 0.9) limb(c, A.x, A.y, A.x, A.y, r, r, l.skin ?? l.body, b * 0.85);
  if (l.plume !== undefined) {
    const P = at(head[0] - 0.02, head[1] + 0.08);
    const Q = at(head[0] - 0.14, head[1] + 0.13);
    limb(c, P.x, P.y, Q.x, Q.y, Math.max(0.6, R(0.035)), Math.max(0.6, R(0.05)), l.plume, b);
  }
  c.ch(A.x, A.y, l.head, l.headInk, 1);
  return { head: A, hand: H, tip: T };
}

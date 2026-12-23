import { mulberry32, type Rng } from '../lib/rng';
import type { Cells } from './cells';

export interface Input {
  /** where the player points, in cells */
  x: number;
  y: number;
  /** somebody is playing; otherwise the game plays itself */
  hand: boolean;
  /** pressed since the last step */
  fire: boolean;
  held: boolean;
}

/** a push that throws the characters around it: cells, strength in character heights */
export interface Shock {
  x: number;
  y: number;
  a: number;
}

/** what a 3D game hands to its scene shader */
export interface View {
  cam: Camera;
  /** six vec4, free for the scene */
  p: Float32Array;
  /** where the people are, so the scene steps back behind them: x, y, half width, half height in cells, twice */
  focus: Float32Array;
  /** an optional map the scene reads, 96 × 96 bytes; `dirty` asks for an upload */
  map?: { data: Uint8Array; dirty: boolean };
}

export interface Hero {
  x: number;
  y: number;
}

export abstract class Game {
  t = 0;
  won = false;
  shocks: Shock[] = [];
  /** the cell the @ stands in: it is what hops to the next game */
  hero: Hero = { x: 0, y: 0 };
  view?: View;
  protected rng: Rng;
  constructor(
    protected cols: number,
    protected rows: number,
    protected asp: number,
    seed: number,
  ) {
    this.rng = mulberry32(seed);
  }
  step(dt: number, input: Input) {
    this.t += dt;
    this.run(dt, input);
  }
  protected abstract run(dt: number, input: Input): void;
  abstract draw(c: Cells): void;
  protected shock(x: number, y: number, a: number) {
    if (this.shocks.length < 8) this.shocks.push({ x, y, a });
  }
}

type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** One camera for the ray-marched scene and for the figures drawn over it, so they agree. y is up. */
export class Camera {
  pos: V3 = [0, 0, 0];
  right: V3 = [1, 0, 0];
  up: V3 = [0, 1, 0];
  fwd: V3 = [0, 0, 1];
  /** 1 / tan(half the vertical field of view) */
  foc = 1.6;
  /** share of the screen height the horizon is moved down */
  shift = 0;
  look(yaw: number, pitch: number, roll = 0) {
    const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
    this.fwd = [sy * cp, sp, cy * cp];
    const r: V3 = [cy, 0, -sy];
    const u: V3 = [-sy * sp, cp, -cy * sp];
    this.right = [r[0] * cr + u[0] * sr, r[1] * cr + u[1] * sr, r[2] * cr + u[2] * sr];
    this.up = [u[0] * cr - r[0] * sr, u[1] * cr - r[1] * sr, u[2] * cr - r[2] * sr];
  }
  /** where the ground lies under a cell, or null above the horizon */
  ground(x: number, y: number, cols: number, rows: number, asp: number): { x: number; z: number } | null {
    const qx = (x - cols / 2) / asp / (rows / 2);
    const qy = -(y - rows / 2 - this.shift * rows) / (rows / 2);
    const d = [0, 1, 2].map((i) => qx * this.right[i] + qy * this.up[i] + this.foc * this.fwd[i]);
    if (d[1] > -0.02) return null;
    const t = -this.pos[1] / d[1];
    return { x: this.pos[0] + d[0] * t, z: this.pos[2] + d[2] * t };
  }
  /** a point of the world in cells; `k` is how many rows one unit is tall there; z the depth */
  to(p: V3, cols: number, rows: number, asp: number) {
    const d: V3 = [p[0] - this.pos[0], p[1] - this.pos[1], p[2] - this.pos[2]];
    const z = dot(d, this.fwd);
    const k = (this.foc * rows) / 2 / Math.max(0.05, z);
    return { x: cols / 2 + dot(d, this.right) * k * asp, y: rows / 2 - dot(d, this.up) * k + this.shift * rows, k, z };
  }
}

/** loose characters: sparks, splinters, leaves */
export interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  c: string;
  ink: number;
  life: number;
  max: number;
  g: number;
}
export class Bits {
  list: Bit[] = [];
  add(b: Omit<Bit, 'max' | 'g'> & { g?: number }) {
    if (this.list.length < 420) this.list.push({ g: 0, ...b, max: b.life });
  }
  burst(rng: Rng, x: number, y: number, n: number, speed: number, chars: string, inks: readonly number[], asp: number, g = 0, life = 0.7) {
    for (let i = 0; i < n; i++) {
      const a = rng() * 6.283;
      const v = speed * (0.25 + rng());
      this.add({ x, y, vx: Math.cos(a) * v * asp, vy: Math.sin(a) * v, c: chars[(rng() * chars.length) | 0], ink: inks[(rng() * inks.length) | 0], life: life * (0.5 + rng()), g });
    }
  }
  step(dt: number) {
    for (const b of this.list) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += b.g * dt;
      b.vx *= 1 - dt * 1.2;
      b.life -= dt;
    }
    this.list = this.list.filter((b) => b.life > 0);
  }
  draw(c: Cells) {
    for (const b of this.list) c.ch(b.x, b.y, b.c, b.ink, Math.min(1, 0.25 + (b.life / b.max) * 1.1));
  }
}

// Simulated RC-car on a bounded ASCII track. Commands reach the rover after a simulated link delay,
// speed ramps rather than jumps, and walls stop the car and count a collision.
// Nothing here talks to hardware.

import { mulberry32, type Rng } from '../lib/rng';

export const TCOLS = 30;
export const TROWS = 14;
export type Heading = 0 | 1 | 2 | 3; // N E S W
export const GLYPH = ['▲', '►', '▼', '◄'] as const;
export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;
export const TICK_MS = 100;

export interface Cmd {
  due: number;
  throttle: -1 | 0 | 1;
  steer: -1 | 0 | 1;
}

export interface Rover {
  walls: Uint8Array;
  x: number;
  y: number;
  heading: Heading;
  speed: number;
  moveAcc: number;
  throttle: -1 | 0 | 1;
  steer: -1 | 0 | 1;
  turnCooldown: number;
  collisions: number;
  tick: number;
  queue: Cmd[];
  latencyMs: number;
  flash: number;
  rng: Rng;
  trail: number[];
}

export function createRover(seed = 11): Rover {
  const walls = new Uint8Array(TCOLS * TROWS);
  for (let x = 0; x < TCOLS; x++) {
    walls[x] = 1;
    walls[(TROWS - 1) * TCOLS + x] = 1;
  }
  for (let y = 0; y < TROWS; y++) {
    walls[y * TCOLS] = 1;
    walls[y * TCOLS + TCOLS - 1] = 1;
  }
  for (let y = 4; y <= 9; y++) for (let x = 9; x <= 20; x++) walls[y * TCOLS + x] = 1; // the island
  for (const [px, py] of [[5, 8], [5, 9], [24, 4], [25, 4], [26, 11]]) walls[py * TCOLS + px] = 1;
  return {
    walls,
    x: 3,
    y: 2,
    heading: 1,
    speed: 0,
    moveAcc: 0,
    throttle: 0,
    steer: 0,
    turnCooldown: 0,
    collisions: 0,
    tick: 0,
    queue: [],
    latencyMs: 0,
    flash: 0,
    rng: mulberry32(seed),
    trail: [],
  };
}

/** Operator input. It is applied `latency` later, like a real link. */
export function sendCommand(r: Rover, throttle: -1 | 0 | 1, steer: -1 | 0 | 1): void {
  const last = r.queue[r.queue.length - 1];
  if (last && last.throttle === throttle && last.steer === steer && last.due >= r.tick) return;
  const ms = 90 + Math.round(r.rng() * 100);
  r.latencyMs = ms;
  r.queue.push({ due: r.tick + Math.max(1, Math.round(ms / TICK_MS)), throttle, steer });
}

export function stepRover(r: Rover): void {
  r.tick++;
  while (r.queue.length && r.queue[0].due <= r.tick) {
    const c = r.queue.shift()!;
    r.throttle = c.throttle;
    r.steer = c.steer;
  }
  const target = r.throttle > 0 ? 3 : r.throttle < 0 ? -1 : 0;
  if (r.tick % 2 === 0 && r.speed !== target) r.speed += Math.sign(target - r.speed);

  if (r.turnCooldown > 0) r.turnCooldown--;
  if (r.steer !== 0 && r.turnCooldown === 0) {
    r.heading = ((r.heading + r.steer + 4) % 4) as Heading;
    r.turnCooldown = 4;
  }
  if (r.flash > 0) r.flash--;

  r.moveAcc += Math.abs(r.speed) * 0.34;
  while (r.moveAcc >= 1) {
    const dir = r.speed >= 0 ? r.heading : (((r.heading + 2) % 4) as Heading);
    const nx = r.x + DX[dir];
    const ny = r.y + DY[dir];
    if (nx < 0 || ny < 0 || nx >= TCOLS || ny >= TROWS || r.walls[ny * TCOLS + nx]) {
      r.collisions++;
      r.speed = 0;
      r.moveAcc = 0;
      r.flash = 4;
      break;
    }
    r.trail.push(r.y * TCOLS + r.x);
    if (r.trail.length > 14) r.trail.shift();
    r.x = nx;
    r.y = ny;
    r.moveAcc -= 1;
  }
}

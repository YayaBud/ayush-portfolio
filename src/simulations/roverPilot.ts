// Autopilot for the simulated rover: follows a closed route around the island, turns at the corners,
// brakes before them, and stops short of any wall its look-ahead sees. It drives through the same
// command queue as a person does (including the link delay), so handing over to manual control is just
// "the pilot stops sending".

import { DX, DY, TCOLS, TROWS, sendCommand, type Heading, type Rover } from './roverEngine';

/** corners of a rectangular loop that clears the island (x 9–20, y 4–9) and the loose obstacles; legs are axis-aligned */
export const ROUTE: readonly [number, number][] = [[22, 2], [22, 11], [3, 11], [3, 2]];

export interface Pilot {
  wp: number;
  laps: number;
  /** last command issued, for the readout */
  thr: -1 | 0 | 1;
  str: -1 | 0 | 1;
}

export const createPilot = (): Pilot => ({ wp: 0, laps: 0, thr: 0, str: 0 });

const wall = (r: Rover, x: number, y: number) => x < 0 || y < 0 || x >= TCOLS || y >= TROWS || r.walls[y * TCOLS + x] === 1;
const ahead = (r: Rover, h: Heading, k: number) => wall(r, r.x + DX[h] * k, r.y + DY[h] * k);

/** heading and remaining distance of the leg that ends at waypoint `wp` */
function leg(wp: number, r: Rover): { h: Heading; remaining: number } {
  const [px, py] = ROUTE[(wp + ROUTE.length - 1) % ROUTE.length];
  const [tx, ty] = ROUTE[wp];
  if (tx !== px) return { h: tx > px ? 1 : 3, remaining: (tx - r.x) * Math.sign(tx - px) };
  return { h: ty > py ? 2 : 0, remaining: (ty - r.y) * Math.sign(ty - py) };
}

/** after manual driving: resume at the corner the rover is nearest to */
export function resumeAt(r: Rover, p: Pilot): void {
  let best = 0;
  let bd = Infinity;
  ROUTE.forEach(([x, y], i) => {
    const d = Math.abs(x - r.x) + Math.abs(y - r.y);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  p.wp = best;
}

/** call once per rover tick */
export function pilotStep(r: Rover, p: Pilot): void {
  const { h, remaining } = leg(p.wp, r);
  if (remaining <= 0) {
    // corner reached: the next leg starts here
    p.wp = (p.wp + 1) % ROUTE.length;
    if (p.wp === 0) p.laps++;
    return;
  }
  let thr: -1 | 0 | 1 = 0;
  let str: -1 | 0 | 1 = 0;
  if (r.heading !== h) {
    str = (h - r.heading + 4) % 4 === 3 ? -1 : 1;
  } else if (ahead(r, r.heading, 1) || ahead(r, r.heading, 2)) {
    // the look-ahead sees a wall: stop and turn away from it
    str = ahead(r, ((r.heading + 1) % 4) as Heading, 1) ? -1 : 1;
  } else if (remaining > 8) thr = 1;
  else thr = r.speed >= 1 ? 0 : 1; // coast, then creep onto the corner
  if (thr !== p.thr || str !== p.str) {
    p.thr = thr;
    p.str = str;
    sendCommand(r, thr, str);
  }
}

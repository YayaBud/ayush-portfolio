// Small autonomous grid world: tick loop, collision test, breadth-first pathfinding,
// reachable-target generation, and world re-planning when the walls change.

import { mulberry32, type Rng } from '../lib/rng';

export const GCOLS = 30;
export const GROWS = 14;
export interface Pos {
  x: number;
  y: number;
}
const gi = (x: number, y: number) => y * GCOLS + x;
const N4: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export interface World {
  seed: number;
  walls: Uint8Array;
  player: Pos;
  target: Pos;
  path: Pos[];
  tick: number;
  collected: number;
  status: 'moving' | 'collected' | 'no-path';
  rng: Rng;
}

export const blocked = (w: Pick<World, 'walls'>, x: number, y: number) =>
  x < 0 || y < 0 || x >= GCOLS || y >= GROWS || w.walls[gi(x, y)] === 1;

/** Breadth-first search on the 4-connected grid. Returns the cells to walk (start excluded), or null. */
export function bfs(walls: Uint8Array, from: Pos, to: Pos): Pos[] | null {
  if (from.x === to.x && from.y === to.y) return [];
  const prev = new Int32Array(GCOLS * GROWS).fill(-1);
  const q: number[] = [gi(from.x, from.y)];
  prev[q[0]] = q[0];
  for (let h = 0; h < q.length; h++) {
    const cur = q[h];
    const cx = cur % GCOLS;
    const cy = (cur / GCOLS) | 0;
    for (const [dx, dy] of N4) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= GCOLS || ny >= GROWS) continue;
      const ni = gi(nx, ny);
      if (walls[ni] || prev[ni] !== -1) continue;
      prev[ni] = cur;
      if (nx === to.x && ny === to.y) {
        const path: Pos[] = [];
        for (let c = ni; c !== q[0]; c = prev[c]) path.push({ x: c % GCOLS, y: (c / GCOLS) | 0 });
        return path.reverse();
      }
      q.push(ni);
    }
  }
  return null;
}

/** distance from `from` to every reachable cell (-1 = unreachable) */
export function distances(walls: Uint8Array, from: Pos): Int32Array {
  const d = new Int32Array(GCOLS * GROWS).fill(-1);
  const q = [gi(from.x, from.y)];
  d[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const cur = q[h];
    const cx = cur % GCOLS;
    const cy = (cur / GCOLS) | 0;
    for (const [dx, dy] of N4) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= GCOLS || ny >= GROWS) continue;
      const ni = gi(nx, ny);
      if (walls[ni] || d[ni] !== -1) continue;
      d[ni] = d[cur] + 1;
      q.push(ni);
    }
  }
  return d;
}

function pickTarget(w: World): Pos | null {
  const d = distances(w.walls, w.player);
  const far: Pos[] = [];
  const mid: Pos[] = [];
  for (let i = 0; i < d.length; i++) {
    if (d[i] >= 9) far.push({ x: i % GCOLS, y: (i / GCOLS) | 0 });
    else if (d[i] >= 4) mid.push({ x: i % GCOLS, y: (i / GCOLS) | 0 });
  }
  const pool = far.length ? far : mid;
  if (!pool.length) return null;
  return pool[Math.floor(w.rng() * pool.length)];
}

function replan(w: World) {
  const p = bfs(w.walls, w.player, w.target);
  if (p) {
    w.path = p;
    w.status = 'moving';
  } else {
    const t = pickTarget(w);
    if (t) {
      w.target = t;
      w.path = bfs(w.walls, w.player, t) ?? [];
      w.status = w.path.length ? 'moving' : 'no-path';
    } else {
      w.path = [];
      w.status = 'no-path';
    }
  }
}

export function newWorld(seed: number): World {
  const rng = mulberry32(seed * 131 + 7);
  const walls = new Uint8Array(GCOLS * GROWS);
  for (let i = 0; i < walls.length; i++) walls[i] = rng() < 0.2 ? 1 : 0;
  const player = { x: 1 + Math.floor(rng() * 4), y: 1 + Math.floor(rng() * (GROWS - 2)) };
  walls[gi(player.x, player.y)] = 0;
  const w: World = { seed, walls, player, target: { x: player.x, y: player.y }, path: [], tick: 0, collected: 0, status: 'moving', rng };
  const t = pickTarget(w);
  if (t) w.target = t;
  replan(w);
  return w;
}

/** Click-to-edit: toggles a wall and re-plans. Never walls in the player or the objective. */
export function toggleWall(w: World, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= GCOLS || y >= GROWS) return false;
  if ((x === w.player.x && y === w.player.y) || (x === w.target.x && y === w.target.y)) return false;
  w.walls[gi(x, y)] ^= 1;
  replan(w);
  return true;
}

export function stepWorld(w: World): void {
  w.tick++;
  if (w.status === 'collected') {
    const t = pickTarget(w);
    if (t) w.target = t;
    replan(w);
    return;
  }
  if (!w.path.length) {
    replan(w);
    return;
  }
  const next = w.path[0];
  if (blocked(w, next.x, next.y)) {
    replan(w); // collision test failed: the world changed under the plan
    return;
  }
  w.player = next;
  w.path.shift();
  if (w.player.x === w.target.x && w.player.y === w.target.y) {
    w.collected++;
    w.status = 'collected';
    w.path = [];
  }
}

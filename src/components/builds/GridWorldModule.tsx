import { useEffect, useRef, useState } from 'react';
import { GCOLS, GROWS, distances, newWorld, stepWorld, toggleWall, type World } from '../../simulations/gridWorld';
import { motion } from '../../motion/MotionEngine';
import { useSimulationClock } from '../../hooks/useSimulationClock';
import { useMedia, useStageCanvas, type Ctx, type Ink, type LiveProps } from './pixels';

const HZ = 7;
const WAVE = 34; // search levels drawn per second
const SEED = 8;

const at = (x: number, y: number) => y * GCOLS + x;

function frame(w: number, h: number) {
  const c = Math.min(w / GCOLS, h / GROWS);
  return { c, x0: (w - GCOLS * c) / 2, y0: (h - GROWS * c) / 2 };
}

interface Search {
  d: Int32Array;
  level: number;
  max: number;
  /** 1 while the frontier travels, then fades to 0 */
  a: number;
}

function drawWorld(g: Ctx, w: number, h: number, ink: Ink, o: World, me: { x: number; y: number }, search: Search | null, cursor: number) {
  const { c, x0, y0 } = frame(w, h);
  const X = (x: number) => Math.round(x0 + x * c);
  const Y = (y: number) => Math.round(y0 + y * c);
  const chip = (x: number, y: number, s: number) => {
    const z = Math.max(2, Math.round(s * c));
    g.fillRect(Math.round(x0 + (x + 0.5) * c - z / 2), Math.round(y0 + (y + 0.5) * c - z / 2), z, z);
  };

  for (let y = 0; y < GROWS; y++) {
    for (let x = 0; x < GCOLS; x++) {
      const i = at(x, y);
      if (o.walls[i]) {
        // a block seen from slightly above: solid roof, hatched face where nothing stands in front of it
        const open = y === GROWS - 1 || !o.walls[i + GCOLS];
        const x1 = X(x + 1);
        const y1 = Y(y + 1);
        const face = open ? Math.round(c * 0.42) : 0;
        g.fillStyle = ink.fg;
        g.fillRect(X(x), Y(y), x1 - X(x), y1 - Y(y) - face);
        for (let k = y1 - face + 2; k < y1; k += 3) g.fillRect(X(x), k, x1 - X(x), 1);
        continue;
      }
      const d = search ? search.d[i] : -1;
      if (search && d >= 0 && d <= search.level) {
        const edge = Math.max(0, 1 - (search.level - d) / 5);
        g.fillStyle = ink.accent;
        g.globalAlpha = search.a * (0.35 + edge * 0.65);
        chip(x, y, 0.2 + edge * 0.5);
        g.globalAlpha = 1;
      } else {
        g.fillStyle = ink.rule;
        chip(x, y, 0.08);
      }
    }
  }
  if (cursor >= 0) {
    g.strokeStyle = ink.accent;
    g.lineWidth = 2;
    g.strokeRect(X(cursor % GCOLS) + 1, Y(Math.floor(cursor / GCOLS)) + 1, Math.round(c) - 2, Math.round(c) - 2);
  }
  // the plan, dotted, two dots to a cell
  if (!search || search.a < 1) {
    g.fillStyle = ink.accent;
    let px = o.player.x;
    let py = o.player.y;
    for (const n of o.path) {
      chip((px + n.x) / 2, (py + n.y) / 2, 0.16);
      if (n !== o.path[o.path.length - 1]) chip(n.x, n.y, 0.24);
      px = n.x;
      py = n.y;
    }
  }
  const mark = (x: number, y: number, r: number, line: number, fill: string, diamond: boolean) => {
    const cx = x0 + (x + 0.5) * c;
    const cy = y0 + (y + 0.5) * c;
    g.beginPath();
    if (diamond) {
      g.moveTo(cx, cy - r * c);
      g.lineTo(cx + r * c, cy);
      g.lineTo(cx, cy + r * c);
      g.lineTo(cx - r * c, cy);
      g.closePath();
    } else g.roundRect(cx - r * c, cy - r * c, 2 * r * c, 2 * r * c, r * c * 0.35);
    g.fillStyle = fill;
    g.fill();
    if (!line) return;
    g.strokeStyle = ink.fg;
    g.lineWidth = line;
    g.stroke();
  };
  mark(o.target.x, o.target.y, 0.56, 2, ink.lime, true);
  mark(me.x, me.y, 0.5, 0, ink.bg, false);
  mark(me.x, me.y, 0.42, 0, ink.accent, false);
  mark(me.x, me.y, 0.15, 0, ink.bg, false);
}

export function GridWorldModule({ active, still, honesty }: LiveProps) {
  const world = useRef<World>(null as unknown as World);
  world.current ??= newWorld(SEED);
  const seed = useRef(SEED);
  const me = useRef({ ...world.current.player });
  const search = useRef<Search | null>(null);
  const goal = useRef(at(world.current.target.x, world.current.target.y));
  const cursor = useRef(-1);
  const [stuck, setStuck] = useState(false);
  const touch = useMedia('(pointer: coarse)');

  const { box, cv, paint } = useStageCanvas((g, w, h, ink) => drawWorld(g, w, h, ink, world.current, me.current, search.current, cursor.current));

  /** the breadth-first search, shown as it spreads from the player until it touches the goal */
  const plan = () => {
    const o = world.current;
    const d = distances(o.walls, o.player);
    const max = d[at(o.target.x, o.target.y)];
    goal.current = at(o.target.x, o.target.y);
    search.current = max > 0 && !still ? { d, level: 0, max, a: 1 } : null;
    setStuck(o.status === 'no-path');
    paint();
  };

  const running = active && !still;
  useSimulationClock(
    () => {
      const o = world.current;
      if (search.current?.a === 1) return; // still thinking
      stepWorld(o);
      if (at(o.target.x, o.target.y) !== goal.current) plan();
    },
    HZ,
    running,
  );
  useEffect(() => {
    if (!running) return;
    return motion.register(
      (_f, dt) => {
        const d = Math.min(dt, 0.1);
        const s = search.current;
        if (s) {
          if (s.level < s.max) s.level = Math.min(s.max, s.level + WAVE * d);
          else if ((s.a -= d * 3) <= 0) search.current = null;
        }
        const p = me.current;
        const t = world.current.player;
        const gap = Math.hypot(t.x - p.x, t.y - p.y);
        const go = Math.min(gap, d * HZ * Math.max(1.05, gap));
        if (gap > 0) {
          p.x += ((t.x - p.x) / gap) * go;
          p.y += ((t.y - p.y) / gap) * go;
        }
        paint();
      },
      { label: 'grid-draw' },
    );
  }, [running, paint]);

  const cellOf = (e: React.PointerEvent | React.MouseEvent) => {
    const r = cv.current!.getBoundingClientRect();
    const { c, x0, y0 } = frame(r.width, r.height);
    const x = Math.floor((e.clientX - r.left - x0) / c);
    const y = Math.floor((e.clientY - r.top - y0) / c);
    return x >= 0 && y >= 0 && x < GCOLS && y < GROWS ? at(x, y) : -1;
  };
  const point = (i: number) => {
    if (i === cursor.current) return;
    cursor.current = i;
    paint();
  };
  const build = (i: number) => {
    if (i >= 0 && toggleWall(world.current, i % GCOLS, Math.floor(i / GCOLS))) plan();
  };
  const onKey = (e: React.KeyboardEvent) => {
    const i = Math.max(0, cursor.current);
    const x = i % GCOLS;
    const y = Math.floor(i / GCOLS);
    const to: Record<string, number> = {
      ArrowLeft: at(Math.max(0, x - 1), y),
      ArrowRight: at(Math.min(GCOLS - 1, x + 1), y),
      ArrowUp: at(x, Math.max(0, y - 1)),
      ArrowDown: at(x, Math.min(GROWS - 1, y + 1)),
    };
    if (e.key in to) point(to[e.key]);
    else if (e.key === 'Enter' || e.key === ' ') build(cursor.current);
    else return;
    e.preventDefault();
  };
  const fresh = () => {
    world.current = newWorld(++seed.current);
    me.current = { ...world.current.player };
    plan();
  };

  return (
    <>
      <div
        className="world world--edit"
        ref={box}
        tabIndex={0}
        role="application"
        aria-label="Map seen from above: an agent plans a route to the goal and walks it. Arrow keys move the cursor, Enter adds or removes a wall."
        onKeyDown={onKey}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && point(at(Math.floor(GCOLS / 2), Math.floor(GROWS / 2)))}
        onBlur={() => point(-1)}
        onPointerMove={(e) => e.pointerType === 'mouse' && point(cellOf(e))}
        onPointerLeave={() => point(-1)}
        onClick={(e) => build(cellOf(e))}
      >
        <canvas ref={cv} aria-hidden="true" />
      </div>
      <div className="strip">
        <button type="button" className="sbtn" onClick={fresh}>New map</button>
        <p className="strip__hint" role="status">{stuck ? 'No way through.' : `${touch ? 'Tap' : 'Click'} a cell to add a wall.`}</p>
        <p className="strip__honest">{honesty}</p>
      </div>
    </>
  );
}

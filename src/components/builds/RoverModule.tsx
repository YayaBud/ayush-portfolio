import { useEffect, useRef, useState } from 'react';
import { DX, DY, TCOLS, TROWS, createRover, sendCommand, stepRover, type Rover } from '../../simulations/roverEngine';
import { ROUTE, createPilot, pilotStep, resumeAt, type Pilot } from '../../simulations/roverPilot';
import { fbm } from '../../lib/rng';
import { motion } from '../../motion/MotionEngine';
import { useSimulationClock } from '../../hooks/useSimulationClock';
import { halftone, newLayer, stampLayer, useMedia, useStageCanvas, type Ctx, type Ink, type LiveProps } from './pixels';

type Key = 'up' | 'left' | 'down' | 'right';
const KEYMAP: Record<string, Key> = {
  w: 'up', arrowup: 'up', s: 'down', arrowdown: 'down', a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right',
};
const CAPS = [
  ['up', 'W', '▲', 'Forward'],
  ['left', 'A', '◄', 'Steer left'],
  ['down', 'S', '▼', 'Brake and reverse'],
  ['right', 'D', '►', 'Steer right'],
] as const;
const HZ = 10;
const HAND_BACK = 50; // ticks without a touch before the pilot takes over again
const TRAIL = 34;

/** the island the road runs around, in cells (see createRover) */
const ISLAND = { x0: 9, y0: 4, x1: 21, y1: 10 } as const;

function frame(w: number, h: number) {
  const c = Math.min(w / TCOLS, h / TROWS);
  return { c, x0: (w - TCOLS * c) / 2, y0: (h - TROWS * c) / 2 };
}

/** grass, kerbs, barriers, centre line: the part of the track that never changes */
function drawTrack(g: Ctx, w: number, h: number, ink: Ink, walls: Uint8Array) {
  const { c, x0, y0 } = frame(w, h);
  const p = w < 480 ? 4 : 5;
  const X = (x: number) => Math.round(x0 + x * c);
  const Y = (y: number) => Math.round(y0 + y * c);
  const box = (x: number, y: number, bw: number, bh: number) => g.fillRect(X(x), Y(y), X(x + bw) - X(x), Y(y + bh) - Y(y));

  g.fillStyle = ink.fg;
  halftone(g, 0, 0, w, h, p, (x, y) => {
    const cx = (x - x0) / c;
    const cy = (y - y0) / c;
    const inside = cx > ISLAND.x0 && cx < ISLAND.x1 && cy > ISLAND.y0 && cy < ISLAND.y1;
    if (!inside && cx > 1 && cy > 1 && cx < TCOLS - 1 && cy < TROWS - 1) return 0;
    return 0.2 + (fbm(cx * 0.42, cy * 0.42, 17, 3) - 0.5) * 0.42;
  });

  // kerbs: blocks along every edge of the road, dark and light by turns
  const k = 0.34;
  const run = (n: number, at: (i: number) => [number, number, number, number]) => {
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? ink.bg : ink.fg;
      box(...at(i));
    }
  };
  run(TCOLS - 2, (i) => [1 + i, 1 - k, 1, k]);
  run(TCOLS - 2, (i) => [1 + i, TROWS - 1, 1, k]);
  run(TROWS - 2, (i) => [1 - k, 1 + i, k, 1]);
  run(TROWS - 2, (i) => [TCOLS - 1, 1 + i, k, 1]);
  const iw = ISLAND.x1 - ISLAND.x0;
  const ih = ISLAND.y1 - ISLAND.y0;
  run(iw, (i) => [ISLAND.x0 + i, ISLAND.y0, 1, k]);
  run(iw, (i) => [ISLAND.x0 + i, ISLAND.y1 - k, 1, k]);
  run(ih, (i) => [ISLAND.x0, ISLAND.y0 + i, k, 1]);
  run(ih, (i) => [ISLAND.x1 - k, ISLAND.y0 + i, k, 1]);

  // one fine line closes the light blocks
  g.strokeStyle = ink.fg;
  g.lineWidth = 1;
  g.strokeRect(X(1) - 0.5, Y(1) - 0.5, X(TCOLS - 1) - X(1) + 1, Y(TROWS - 1) - Y(1) + 1);
  g.strokeRect(X(ISLAND.x0) + 0.5, Y(ISLAND.y0) + 0.5, X(ISLAND.x1) - X(ISLAND.x0) - 1, Y(ISLAND.y1) - Y(ISLAND.y0) - 1);

  // start line
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 2; j++) {
      g.fillStyle = (i + j) % 2 ? ink.bg : ink.fg;
      box(12 + j * 0.5, 1 + i * 0.5, 0.5, 0.5);
    }
  }
  // the line the pilot follows
  const [a, , b] = ROUTE; // opposite corners
  g.strokeStyle = ink.fg3;
  g.lineWidth = 2;
  g.setLineDash([c * 0.42, c * 0.42]);
  g.beginPath();
  g.roundRect(X(b[0] + 0.5), Y(a[1] + 0.5), X(a[0] + 0.5) - X(b[0] + 0.5), Y(b[1] + 0.5) - Y(a[1] + 0.5), c * 0.9);
  g.stroke();
  g.setLineDash([]);
  // loose barriers on the road
  for (let y = 1; y < TROWS - 1; y++) {
    for (let x = 1; x < TCOLS - 1; x++) {
      if (!walls[y * TCOLS + x] || (x >= ISLAND.x0 && x < ISLAND.x1 && y >= ISLAND.y0 && y < ISLAND.y1)) continue;
      g.fillStyle = ink.fg;
      box(x + 0.06, y + 0.06, 0.88, 0.88);
      g.fillStyle = ink.bg;
      box(x + 0.36, y + 0.36, 0.28, 0.28);
    }
  }
}

function drawCar(g: Ctx, c: number, ink: Ink, hit: boolean) {
  const r = (x: number, y: number, w: number, h: number, rad = 0) => {
    g.beginPath();
    g.roundRect(x * c, y * c, w * c, h * c, rad * c);
    g.fill();
  };
  // pointing right
  g.fillStyle = ink.bg;
  r(-1.08, -0.72, 2.2, 1.44, 0.3);
  g.fillStyle = ink.fg;
  for (const x of [-0.72, 0.34]) for (const y of [-0.62, 0.38]) r(x, y, 0.44, 0.24, 0.06);
  g.fillStyle = hit ? ink.bad : ink.accent;
  r(-0.94, -0.46, 1.9, 0.92, 0.2);
  g.fillStyle = ink.bg;
  r(0.02, -0.32, 0.34, 0.64, 0.08);
  g.fillStyle = ink.lime;
  r(0.74, -0.38, 0.18, 0.24, 0.04);
  r(0.74, 0.14, 0.18, 0.24, 0.04);
}

export function RoverModule({ active, still, honesty }: LiveProps) {
  const [sim] = useState<{ r: Rover; p: Pilot }>(() => {
    const s = { r: createRover(11), p: createPilot() };
    for (let i = 0; i < 26; i++) {
      pilotStep(s.r, s.p);
      stepRover(s.r);
    }
    return s;
  });
  const surface = useRef<HTMLDivElement>(null);
  const caps = useRef<HTMLDivElement>(null);
  const keys = useRef<Record<Key, boolean>>({ up: false, down: false, left: false, right: false });
  const auto = useRef(!still);
  const idle = useRef(0);
  const [manual, setManual] = useState(false);
  const [busy, setBusy] = useState(false);
  const touch = useMedia('(pointer: coarse)');
  const track = useRef(newLayer());
  // what is drawn: a pose that follows the model's, so ten steps a second read as one movement
  const pose = useRef({ x: sim.r.x as number, y: sim.r.y as number, a: (sim.r.heading - 1) * 90 });
  const trail = useRef<[number, number][]>(Array.from({ length: TRAIL }, (_, i) => [Math.max(3, sim.r.x - (TRAIL - i) * 0.36), sim.r.y]));

  const { box, cv, paint } = useStageCanvas((g, w, h, ink, stamp) => {
    const { c, x0, y0 } = frame(w, h);
    stampLayer(g, track.current, stamp, w, h, (l) => drawTrack(l, w, h, ink, sim.r.walls));
    const at = (x: number, y: number) => [x0 + (x + 0.5) * c, y0 + (y + 0.5) * c] as const;
    g.fillStyle = ink.accent;
    trail.current.forEach(([x, y], i) => {
      const s = Math.max(1, Math.round(c * 0.34 * ((i + 1) / trail.current.length)));
      const [px, py] = at(x, y);
      g.fillRect(Math.round(px - s / 2), Math.round(py - s / 2), s, s);
    });
    const p = pose.current;
    g.save();
    g.translate(...at(p.x, p.y));
    g.rotate((p.a * Math.PI) / 180);
    drawCar(g, c, ink, sim.r.flash > 0);
    g.restore();
  });

  /** the four caps show what the link is carrying, whoever is driving */
  const light = () => {
    const r = sim.r;
    const on = { up: r.throttle > 0, down: r.throttle < 0, left: r.steer < 0, right: r.steer > 0 };
    caps.current?.querySelectorAll<HTMLElement>('[data-k]').forEach((el) => el.toggleAttribute('data-on', on[el.dataset.k as Key]));
  };

  const running = active && (!still || busy);
  useSimulationClock(
    () => {
      const { r, p } = sim;
      if (auto.current) pilotStep(r, p);
      stepRover(r);
      light();
      const quiet = r.speed === 0 && r.queue.length === 0 && r.throttle === 0 && r.steer === 0 && r.flash === 0;
      idle.current = quiet ? idle.current + 1 : 0;
      if (!auto.current && touch && !still && idle.current > HAND_BACK) takeOver(false);
      if (still && idle.current > 8) setBusy(false);
    },
    HZ,
    running,
  );
  useEffect(() => {
    if (!running) return;
    return motion.register(
      (_f, dt) => {
        const { r } = sim;
        const p = pose.current;
        const dir = r.speed < 0 ? -1 : 1;
        const k = 1 - Math.exp(-Math.min(dt, 0.1) * 9);
        const tx = r.x + DX[r.heading] * r.moveAcc * dir;
        const ty = r.y + DY[r.heading] * r.moveAcc * dir;
        p.x += (tx - p.x) * k;
        p.y += (ty - p.y) * k;
        const turn = ((((r.heading - 1) * 90 - p.a) % 360) + 540) % 360 - 180;
        p.a += turn * k;
        const last = trail.current[trail.current.length - 1];
        if (!last || Math.hypot(last[0] - p.x, last[1] - p.y) > 0.36) {
          trail.current.push([p.x, p.y]);
          if (trail.current.length > TRAIL) trail.current.shift();
        }
        paint();
      },
      { label: 'car-draw' },
    );
  }, [running, paint, sim]);

  function takeOver(person: boolean) {
    if (auto.current === !person) return;
    auto.current = !person;
    setManual(person);
    idle.current = 0;
    sim.r.queue.length = 0;
    if (person) sendCommand(sim.r, 0, 0);
    else {
      resumeAt(sim.r, sim.p);
      sim.p.thr = 0;
      sim.p.str = 0;
    }
  }
  const set = (key: Key, down: boolean) => {
    if (keys.current[key] === down) return;
    if (down) {
      takeOver(true);
      setBusy(true);
      idle.current = 0;
    }
    keys.current[key] = down;
    const k = keys.current;
    if (!auto.current) sendCommand(sim.r, k.up ? 1 : k.down ? -1 : 0, k.left ? -1 : k.right ? 1 : 0);
  };
  const release = () => (Object.keys(keys.current) as Key[]).forEach((k) => set(k, false));

  // keys belong to the track only while it has focus, so the page still scrolls everywhere else
  const onKey = (down: boolean) => (e: React.KeyboardEvent) => {
    const k = KEYMAP[e.key.toLowerCase()];
    if (!k || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    set(k, down);
  };

  return (
    <>
      <div
        className="world world--drive"
        ref={(el) => {
          box.current = el;
          surface.current = el;
        }}
        tabIndex={0}
        role="application"
        aria-label="Simulated track, seen from above. The car drives itself. Press W A S D or the arrow keys to drive it."
        onKeyDown={onKey(true)}
        onKeyUp={onKey(false)}
        onBlur={() => {
          release();
          if (!still) takeOver(false);
        }}
      >
        <canvas ref={cv} aria-hidden="true" />
      </div>
      <div className={'strip' + (touch ? ' strip--pad' : '')}>
        {!touch && (
          <button
            type="button"
            className="sbtn"
            aria-pressed={manual}
            // keep focus on the track while the button is pressed: losing it hands the car back
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              if (manual) surface.current?.blur();
              else {
                surface.current?.focus({ preventScroll: true });
                takeOver(true);
                setBusy(true);
              }
            }}
          >
            Drive
          </button>
        )}
        <div className="caps" ref={caps} role={touch ? 'group' : undefined} aria-label={touch ? 'Drive the car' : undefined} aria-hidden={touch ? undefined : true}>
          {CAPS.map(([k, letter, arrow, label]) =>
            touch ? (
              <button
                key={k}
                type="button"
                className={'cap cap--' + k}
                data-k={k}
                aria-label={label}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  set(k, true);
                }}
                onPointerUp={() => set(k, false)}
                onPointerCancel={() => set(k, false)}
                onContextMenu={(e) => e.preventDefault()}
              >
                {arrow}
              </button>
            ) : (
              <span key={k} className="cap" data-k={k}>{letter}</span>
            ),
          )}
        </div>
        <p className="strip__honest">{honesty}</p>
      </div>
    </>
  );
}

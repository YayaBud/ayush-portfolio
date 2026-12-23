import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { builds, modules, type Build } from '../data/projects';
import { useMotionPaused } from '../hooks/useMotionPaused';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useViewportActivity } from '../hooks/useViewportActivity';
import { motion } from '../motion/MotionEngine';
import { grab, scatter } from '../motion/PixelSwap';
import { SectionIndex } from './SectionIndex';
import { Words } from './Words';
import { FloodModule } from './builds/FloodModule';
import { GridWorldModule } from './builds/GridWorldModule';
import { RoverModule } from './builds/RoverModule';
import { StatStill } from './builds/StatStill';
import { useMedia, type LiveProps } from './builds/pixels';
import './ProjectCatalogue.css';

const LIVE: Partial<Record<string, (p: LiveProps) => ReactNode>> = {
  floodsight: FloodModule,
  'rc-car': RoverModule,
  emberglass: GridWorldModule,
};
const liveCount = builds.filter((b) => b.id in LIVE).length;
const honestyOf = (b: Build) => modules.find((m) => m.project === b.title)?.honesty ?? '';
/** how long the pointer rests on a row before the stage follows it */
const INTENT_MS = 120;
/** until somebody takes over, the stage walks down the list by itself */
const WALK_MS = 7000;

/** One build, large. Mounted for the selected build only, so nothing else can run. */
function Stage({ b }: { b: Build }) {
  const ref = useRef<HTMLDivElement>(null);
  const active = useViewportActivity(ref, '0px');
  const reduced = useReducedMotion();
  const paused = useMotionPaused();
  const still = reduced || paused;
  const Live = LIVE[b.id];
  return (
    <div className="stage" ref={ref}>
      <div className="stage__bar label">
        <span className="stage__name">{b.title}<span className="stage__k"> · {b.kicker}</span></span>
        <span className="stage__tag">{Live ? 'Simulated' : b.stat?.n ? 'Reported' : 'Illustrative'}</span>
      </div>
      <div className="stage__pic">
        {Live ? <Live active={active} still={still} honesty={honestyOf(b)} /> : <StatStill build={b} active={active} still={still} />}
      </div>
      <div className="stage__text">
        <p className="stage__blurb">{b.blurb}</p>
        <p className="stage__fact mono">
          {b.fact.split(' · ').map((s, i) => (
            <Fragment key={s}>
              {i > 0 && ' · '}
              <span>{s}</span>
            </Fragment>
          ))}
        </p>
        <p className="stage__link">
          {b.repo ? (
            <a className="tlink" href={b.repo} target="_blank" rel="noopener noreferrer">{b.repoLabel ?? 'Repository'} ↗</a>
          ) : (
            <span className="label dim">{b.repoLabel ?? 'Private repository'}</span>
          )}
        </p>
      </div>
    </div>
  );
}

const Row = ({ b, i }: { b: Build; i: number }) => (
  <>
    <span className="row__n mono">{String(i + 1).padStart(2, '0')}</span>
    <span className="row__t">{b.title}</span>
    <span className="row__k label">{b.kicker}</span>
  </>
);

/** Wide screens: a vertical tab list beside one stage. Resting the pointer, a click, focus or an arrow key selects. */
function Bench({ sel, select: choose }: { sel: string; select: (id: string) => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const shot = useRef<HTMLCanvasElement | null>(null);
  const [walking, setWalking] = useState(true);
  const seen = useViewportActivity(stage, '-30%');
  const reduced = useReducedMotion();
  const paused = useMotionPaused();
  const auto = walking && seen && !reduced && !paused;
  const go = (id: string) => {
    if (id === sel) return;
    if (stage.current) shot.current = grab(stage.current);
    choose(id);
  };
  const select = (id: string) => {
    setWalking(false);
    go(id);
  };
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const intent = useRef<{ id: string; off: () => void } | null>(null);
  const drop = () => {
    intent.current?.off();
    intent.current = null;
  };
  useEffect(() => drop, []);
  const at = builds.findIndex((b) => b.id === sel);
  useLayoutEffect(() => {
    const s = shot.current;
    shot.current = null;
    if (s && stage.current) return scatter(stage.current, s, (at + 0.5) / builds.length);
  }, [sel, at]);
  const next = useRef(() => {});
  next.current = () => go(builds[(at + 1) % builds.length].id);
  useEffect(() => (auto ? motion.after(WALK_MS, () => next.current()) : undefined), [auto, sel]);

  const onKeyDown = (e: KeyboardEvent) => {
    const to = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at - 1, ArrowLeft: at - 1, Home: 0, End: builds.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    tabs.current[(to + builds.length) % builds.length]?.focus();
  };

  return (
    <div className="bench" data-auto={auto}>
      <div className="bench__list" role="tablist" aria-orientation="vertical" aria-label="Builds" onKeyDown={onKeyDown} onPointerLeave={drop}>
        {builds.map((b, i) => (
          <button
            key={b.id}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`tab-${b.id}`}
            className="row"
            aria-selected={b.id === sel}
            aria-controls="build-stage"
            tabIndex={b.id === sel ? 0 : -1}
            onClick={() => select(b.id)}
            onFocus={() => select(b.id)}
            // a real movement, not the page scrolling under a resting pointer
            onPointerMove={(e) => {
              if (e.pointerType !== 'mouse' || !(e.movementX || e.movementY) || intent.current?.id === b.id) return;
              drop();
              if (b.id !== sel) intent.current = { id: b.id, off: motion.after(INTENT_MS, () => select(b.id)) };
            }}
          >
            <Row b={b} i={i} />
          </button>
        ))}
      </div>
      <div className="bench__stage" ref={stage} onPointerDown={() => setWalking(false)} role="tabpanel" id="build-stage" aria-labelledby={`tab-${sel}`}>
        <Stage key={sel} b={builds[at]} />
      </div>
    </div>
  );
}

/** Phones and tablets: the same list, opening in place. The row under the finger stays where it is. */
function Fold({ sel, select }: { sel: string | null; select: (id: string | null) => void }) {
  const held = useRef<{ el: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    const h = held.current;
    held.current = null;
    if (h) window.scrollBy({ top: h.el.getBoundingClientRect().top - h.top, behavior: 'instant' });
  }, [sel]);
  return (
    <ul className="fold" role="list">
      {builds.map((b, i) => {
        const open = b.id === sel;
        return (
          <li key={b.id}>
            <h3>
              <button
                type="button"
                className="row"
                id={`row-${b.id}`}
                aria-expanded={open}
                aria-controls={`fold-${b.id}`}
                onClick={(e) => {
                  held.current = { el: e.currentTarget, top: e.currentTarget.getBoundingClientRect().top };
                  select(open ? null : b.id);
                }}
              >
                <Row b={b} i={i} />
                <span className="row__x" aria-hidden="true" />
              </button>
            </h3>
            <div id={`fold-${b.id}`} role="region" aria-labelledby={`row-${b.id}`} hidden={!open}>
              {open && <Stage b={b} />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function ProjectCatalogue() {
  const [sel, select] = useState<string | null>(builds[0].id);
  const wide = useMedia('(min-width: 1000px)');
  return (
    <section className="cat tone-instrument section sheet" id="builds" data-tone="instrument" aria-labelledby="cat-h">
      <div className="wrap">
        <SectionIndex n="03" name="Builds" meta={`${builds.length} BUILT`} />
        <div className="sh">
          <h2 className="h2" id="cat-h">
            <Words lines={['Between papers,', 'I built all of this.']} />
          </h2>
          <p>
            <strong>Pick a row.</strong> The first {['zero', 'one', 'two', 'three', 'four'][liveCount]} run live on this page.
          </p>
        </div>
        {wide ? <Bench sel={sel ?? builds[0].id} select={select} /> : <Fold sel={sel} select={select} />}
      </div>
    </section>
  );
}
